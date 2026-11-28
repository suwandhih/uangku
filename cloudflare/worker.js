/* ============================================================
   UANGKU — Cloudflare Worker (perantara aman ke Layerbase)
   ------------------------------------------------------------
   • Browser (HP / PC) memanggil Worker ini, bukan Layerbase langsung.
   • Kunci Layerbase & PIN disimpan sebagai SECRET di Cloudflare.
   • Setiap permintaan WAJIB membawa PIN yang benar.
   • Perintah tetap saja — TIDAK ada SQL dari luar.
   • Setiap tulis WAJIB tercatat di audit_log (aturan C6 rollback).

   BACA  : bulan · dashboard · fund · tag · snapshot · transaksi · saldo
           · ringkasan · riwayat · hutang (belum lunas untuk Reimburse) · rutin · rutinSiapkan · rutinDariTransaksi
   TULIS : catat (1 atau banyak jurnal) · ubah · batalkan · pulihkan
           · bukaBulan (siapkan saldo awal bulan baru) · rutinSimpan · rutinNonaktif · rutinBayar
   ============================================================ */

import { bacaTanggalRutin, jarakValid, jatuhTempoPertama, jadwalBerikutnya, jadwalDariTransaksi, MIN_PEMBELIAN,
  normalisasiNama, perkiraanWMA, SLOT_BELAJAR, statusAlarm, tambahHari, tanggalDalamTautan,
  terapkanBayarTetap, terapkanPembelian } from '../server/core/rutin.ts';
import { selisihHari } from '../server/core/periode.ts';

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

/* 5 tag yang DIKECUALIKAN dari ringkasan bulanan (agents.md Bagian 9).
   Pajak & Bunga TIDAK dikecualikan. */
const TAG_KECUALI = ["Transfer", "Koreksi", "Pinjam", "Hutang", "Reimburse"];

/* 🔴 4 tag DUA ARAH — arahnya BEBAS dipilih Bapak (boleh Debit, boleh Kredit).
   Semua tag lain DIKUNCI ke arahnya: keluar = Kredit, masuk = Debit.
   Bukti data nyata `keuangan.db` (1.926 tx) — lihat catatan di siapkanBaris(). */
const TAG_BEBAS = ["Transfer", "Pinjam", "Koreksi", "Reimburse"];

const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
  "Agustus", "September", "Oktober", "November", "Desember"];

/* Ikon fund & tag — sama seperti tools/siapkan-data.cjs (bukan data keuangan) */
const IKON_FUND = {
  Superbank: "🏦", SeaBank: "🌊", Celengan: "🐷", "Dana Sopir": "🧑‍✈️",
  "Dana swn": "👥", Tunai: "💵", "Sopir pinjam uang": "🤝", "BCA tabungan": "🏧",
  "BCA Saham": "📈", Deposito: "🔒", "Tabungan A": "🅰️", "Tabungan B": "🅱️",
  ShopeePay: "🛒", OVO: "🟣", GoPay: "🟢", "Tabungan C": "🇨", "Tabungan D": "🇩",
  "Tabungan E": "🇪"
};

function balas(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS }
  });
}

/* ------------------------------------------------------------------
   PENGAMAN NILAI — API Layerbase tidak mendukung parameter ($1),
   jadi SEMUA nilai WAJIB lewat sini. Jangan pernah menyisipkan
   nilai mentah dari pengguna ke dalam SQL.
   ------------------------------------------------------------------ */

function teks(v) {
  if (v === null || v === undefined) return "NULL";
  return "'" + String(v).replace(/'/g, "''") + "'";
}

function angka(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error("Angka tidak sah");
  return String(n);
}

function bulat(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error("Angka bulat tidak sah");
  return String(Math.trunc(n));
}

/** Waktu lokal WIB (UTC+7) — sama seperti datetime('now','localtime') di SQLite. */
function waktuSekarang() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 19).replace("T", " ");
}

/** Bulatkan 2 desimal — menghapus debu pembulatan SQLite vs PostgreSQL. */
function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

/** Status satu induk hutang. Pembayaran dibatalkan tidak ikut dihitung. */
function statusHutang(jumlah, dibayar, lunasManual) {
  if (Number(lunasManual) === 1) return "lunas";
  const total = r2(dibayar);
  if (total <= 0) return "belum_diganti";
  return total + 0.000001 >= Number(jumlah) ? "lunas" : "dicicil";
}

/** Satu sumber status, sisa, dan total pembayaran untuk seluruh induk Hutang. */
function hitungHutang(transactions) {
  const induk = new Map();
  for (const t of transactions) {
    if (t.tag === "Hutang" && t.arah === "K") induk.set(Number(t.id), t);
  }
  const dibayar = new Map();
  for (const t of transactions) {
    const id = Number(t.loan_id);
    if (t.tag !== "Reimburse" || t.arah !== "D" || !induk.has(id)) continue;
    dibayar.set(id, r2((dibayar.get(id) || 0) + Number(t.amount)));
  }
  const hasil = new Map();
  for (const [id, t] of induk) {
    const total = dibayar.get(id) || 0;
    const status = statusHutang(t.amount, total, t.loan_lunas);
    hasil.set(id, {
      id, tanggal: t.date, ket: t.description, jumlah: r2(t.amount),
      dibayar: r2(total), sisa: status === "lunas" ? 0 : r2(Math.max(0, Number(t.amount) - total)),
      status
    });
  }
  return hasil;
}

/* ------------------------------------------------------------------
   JALUR KE LAYERBASE
   ------------------------------------------------------------------ */

class GalatSQL extends Error {
  constructor(message, status, code) {
    super(message);
    this.code = code;
    this.ditolak = /^(22[0-9A-Z]{3}|23[0-9A-Z]{3}|42[0-9A-Z]{3}|40001|40P01)$/.test(code ?? '') ||
      (status === 400 && /recurring_events|payment_state|recurring_match_key_aktif/i.test(message));
  }
}

async function jalankanSQL(env, sql) {
  const url = env.LB_API_HOST + "/v1/databases/" + env.LB_DB_ID + "/query";
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.LB_API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query: sql })
  });
  const isi = await r.json().catch(() => ({}));
  if (!r.ok) throw new GalatSQL(isi.error || ('Layerbase ' + r.status), r.status, isi.code);
  return isi.rows || [];
}

/** Jalankan beberapa perintah sebagai SATU kesatuan (atomik). */
async function jalankanSekaligus(env, daftar) {
  const sql = "BEGIN;\n" + daftar.join(";\n") + ";\nCOMMIT;";
  return jalankanSQL(env, sql);
}

/* ------------------------------------------------------------------
   VALIDASI
   ------------------------------------------------------------------ */

function bulanValid(v) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(v || ""));
  if (!m) return null;
  const y = Number(m[1]), b = Number(m[2]);
  if (b < 1 || b > 12) return null;
  const akhir = new Date(Date.UTC(y, b, 0)).getUTCDate();
  return { y, b, akhirHari: akhir, kunci: m[0], awal: `${m[1]}-${m[2]}-01`, akhir: `${m[1]}-${m[2]}-${String(akhir).padStart(2, "0")}` };
}

function tanggalValid(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
  if (!m) return null;
  const y = Number(m[1]), b = Number(m[2]), h = Number(m[3]);
  if (b < 1 || b > 12 || h < 1) return null;
  if (h > new Date(Date.UTC(y, b, 0)).getUTCDate()) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function skemaValid(env) {
  return /^[a-z0-9_]+$/.test(env.SKEMA || "") ? env.SKEMA : null;
}

/* ------------------------------------------------------------------
   BANTUAN DATA
   ------------------------------------------------------------------ */

async function ambilTag(env, skema, nama) {
  const r = await jalankanSQL(env,
    `SELECT id, name, journal_type, has_tax, is_system FROM ${skema}.tags ` +
    `WHERE name = ${teks(nama)} AND deleted_at IS NULL LIMIT 1`);
  return r[0] || null;
}

async function ambilJurnal(env, skema, fundId, arah) {
  const r = await jalankanSQL(env,
    `SELECT id FROM ${skema}.journals ` +
    `WHERE source_fund_id = ${bulat(fundId)} AND type = ${teks(arah)} AND deleted_at IS NULL ` +
    `ORDER BY is_system DESC, id LIMIT 1`);
  return r[0] ? Number(r[0].id) : null;
}

async function fundAda(env, skema, fundId) {
  const r = await jalankanSQL(env,
    `SELECT 1 AS ada FROM ${skema}.source_funds WHERE id = ${bulat(fundId)} AND deleted_at IS NULL LIMIT 1`);
  return r.length > 0;
}

async function ambilTransaksi(env, skema, id) {
  const r = await jalankanSQL(env,
    `SELECT t.id, t.date, t.description, t.amount, t.source_fund_id, t.journal_id, ` +
    `t.transfer_pair_id, t.tag, t.has_tax, t.deleted_at, t.created_at, t.updated_at, t.notes, ` +
    `t.loan_id, t.loan_lunas, j.type AS arah, f.name AS fund ` +
    `FROM ${skema}.transactions t ` +
    `JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `JOIN ${skema}.source_funds f ON f.id = t.source_fund_id ` +
    `WHERE t.id = ${bulat(id)} LIMIT 1`);
  return r[0] || null;
}

function targetAudit(skema) {
  return `INSERT INTO ${skema}.audit_log (username, action, table_name, record_id, old_data, new_data, timestamp)`;
}

function catatRiwayat(skema, aksi, id, lama, baru) {
  return `${targetAudit(skema)} ` +
    `VALUES ('hp', ${teks(aksi)}, 'transactions', ${bulat(id)}, ` +
    `${lama === null ? "NULL" : teks(JSON.stringify(lama))}, ` +
    `${baru === null ? "NULL" : teks(JSON.stringify(baru))}, ${teks(waktuSekarang())})`;
}

function arahJurnal(tag, pilihan) {
  const tetap = tag.journal_type === 'D' || tag.journal_type === 'K';
  if ((TAG_BEBAS.includes(tag.name) || !tetap) && (pilihan === 'D' || pilihan === 'K')) return pilihan;
  return tag.journal_type === 'D' ? 'D' : 'K';
}

/** Terjemahkan satu baris jurnal dari pengguna → siap tulis. */
async function siapkanBaris(env, skema, b) {
  const jumlah = Number(b.jumlah);
  if (!Number.isFinite(jumlah) || jumlah <= 0) throw new GalatRutin("Jumlah harus lebih dari 0");
  if (jumlah > 1000000000) throw new GalatRutin("Jumlah lebih dari 1 miliar — periksa lagi");

  const fundId = Number(b.fundId);
  if (!Number.isInteger(fundId)) throw new GalatRutin("Fund tidak sah");
  if (!(await fundAda(env, skema, fundId))) throw new GalatRutin("Fund tidak ditemukan");

  const tag = await ambilTag(env, skema, b.tag);
  if (!tag) throw new GalatRutin(`Tag "${b.tag}" tidak dikenal`);

  /* 🔴 ARAH — DIPELAJARI DARI SISTEM LAMA `c:\data\keuangan` (19 Okt 2026).
     Aturan Bapak: *"keluar > kredit dan masuk > debit .. sudah pasti"*.
     Bukti data nyata `keuangan.db` (1.926 tx) — arah yang BENAR-BENAR dipakai:
       Rumah/Pribadi/Pet/Mobil  D=0   K=280/296/83/2  → SATU arah (keluar)
       Bunga/Bonus/Pendapatan   D=210/140/39  K=0     → SATU arah (masuk)
       Pajak/Hilang/biaya/Hutang D=0  K=46/2/10/3     → SATU arah (keluar)
       ─────────────────────────────────────────────────────────────
       Transfer  D=369 K=324 · Pinjam D=4 K=5
       Koreksi   D=6   K=2   · Reimburse D=3 K=1      → DUA arah (bebas)
     → HANYA 4 tag itu yang BEBAS. Semua tag lain DIKUNCI ke arahnya. */
  /* BEBAS kalau: ① termasuk 4 tag bawaan bebas, ATAU ② tag itu sendiri tidak
     punya arah tetap (`journal_type` kosong) — mis. tag BARU yang dibuat
     dengan pilihan "— Bebas —". Tanpa ②, tag baru langsung terkunci Kredit. */
  const arah = arahJurnal(tag, b.arah);

  const journalId = await ambilJurnal(env, skema, fundId, arah);
  if (!journalId) throw new GalatRutin(`Jurnal ${arah} untuk fund itu tidak ada`);

  return { fundId, journalId, jumlah, arah, tag };
}

/* ------------------------------------------------------------------
   HUTANG & REIMBURSE — satu sumber aturan untuk baca dan tulis
   ------------------------------------------------------------------ */

/** Daftar hutang aktif; dipakai baik untuk pilihan maupun validasi pembayaran. */
async function daftarHutang(env, skema) {
  const tx = await jalankanSQL(env,
    `SELECT t.id, t.date, t.description, t.amount, t.tag, t.loan_id, t.loan_lunas, ` +
    `t.source_fund_id, j.type AS arah, f.name AS fund ` +
    `FROM ${skema}.transactions t JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `JOIN ${skema}.source_funds f ON f.id = t.source_fund_id ` +
    `WHERE t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0 ` +
    `AND ((t.tag = 'Hutang' AND j.type = 'K') OR (t.tag = 'Reimburse' AND j.type = 'D')) ` +
    `ORDER BY t.date DESC, t.id DESC`);
  const status = hitungHutang(tx);
  return tx.filter((t) => status.has(Number(t.id))).map((t) => {
    const h = status.get(Number(t.id));
    return { ...h, fund: t.fund, fundId: Number(t.source_fund_id) };
  }).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id);
}

/** Reimburse Debit harus menunjuk hutang nyata dan tidak melebihi sisanya. */
async function validasiReimburse(env, skema, b, arah, jumlah, idSendiri) {
  if (b.tag !== "Reimburse") return 0;
  if (arah !== "D") {
    if (b.loanId) throw new GalatRutin("Reimburse Kredit tidak dapat dihubungkan ke pembayaran hutang");
    return 0;
  }
  const loanId = Number(b.loanId);
  if (!Number.isInteger(loanId) || loanId <= 0) {
    throw new GalatRutin("Pilih hutang yang akan dibayar dengan Reimburse");
  }
  const daftar = await daftarHutang(env, skema);
  const hutang = daftar.filter((h) => h.id === loanId)[0];
  if (!hutang) throw new GalatRutin("Hutang tidak ditemukan — muat ulang daftar hutang");
  /* Saat mengedit pelunasan, pengecualian baris sendiri terjadi di bawah.
     Jangan tolak sebelum menghitung sisa tanpa transaksi yang sedang diedit. */
  if (Number(hutang.loan_lunas) === 1 || (hutang.status === "lunas" && !idSendiri)) {
    throw new GalatRutin("Hutang itu sudah lunas — pilih hutang lain");
  }
  const sudah = await jalankanSQL(env,
    `SELECT COALESCE(SUM(t.amount), 0) AS total FROM ${skema}.transactions t ` +
    `JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `WHERE t.loan_id = ${bulat(loanId)} AND t.tag = 'Reimburse' AND j.type = 'D' ` +
    `AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0 ` +
    (idSendiri ? `AND t.id <> ${bulat(idSendiri)}` : ""));
  const sisa = r2(Number(hutang.jumlah) - Number(sudah[0].total));
  if (jumlah > sisa + 0.000001) {
    throw new GalatRutin(`Pembayaran ${r2(jumlah)} melebihi sisa hutang ${sisa}`);
  }
  return loanId;
}

/** Periksa satu per satu sebelum ada transaksi baru yang ditulis. */
async function validasiDaftarReimburse(env, skema, daftar, terpakai) {
  const kelompok = new Map();
  for (let i = 0; i < daftar.length; i++) {
    const loanId = await validasiReimburse(env, skema, daftar[i], terpakai[i].arah, terpakai[i].jumlah, 0);
    if (!loanId) continue;
    kelompok.set(loanId, r2((kelompok.get(loanId) || 0) + terpakai[i].jumlah));
  }
  for (const [loanId, jumlah] of kelompok) {
    const hutang = (await daftarHutang(env, skema)).filter((h) => h.id === loanId)[0];
    if (!hutang || jumlah > hutang.sisa + 0.000001) {
      throw new GalatRutin(`Total pembayaran melebihi sisa hutang #${loanId}`);
    }
  }
}

/** Ubah tautan pembayaran satu per satu agar batas sisa tetap benar. */
async function validasiUbahReimburse(env, skema, b, t, id) {
  const loanId = await validasiReimburse(env, skema, b, t.arah, t.jumlah, id);
  const lama = await ambilTransaksi(env, skema, id);
  if (!lama) return loanId;

  /* Memindahkan/menghapus pembayaran lama tidak boleh membuat hutang lama
     tampak lunas; itu menyembunyikannya dari daftar hutang yang harus dibayar. */
  if (Number(lama.loan_id) > 0 && Number(lama.loan_id) !== loanId && lama.tag === "Reimburse" && lama.arah === "D") {
    const induk = (await daftarHutang(env, skema)).filter((h) => h.id === Number(lama.loan_id))[0];
    if (induk) {
      const bayarLain = await jalankanSQL(env,
        `SELECT COALESCE(SUM(t.amount), 0) AS total FROM ${skema}.transactions t ` +
        `JOIN ${skema}.journals j ON j.id = t.journal_id ` +
        `WHERE t.loan_id = ${bulat(induk.id)} AND t.tag = 'Reimburse' AND j.type = 'D' ` +
        `AND t.deleted_at IS NULL AND t.id <> ${bulat(id)} AND COALESCE(t.is_historical, 0) = 0`);
      if (Number(bayarLain[0].total) + 0.000001 >= induk.jumlah) {
        throw new Error("Perubahan membuat hutang lama menjadi lunas — batalkan lalu catat pembayaran baru");
      }
    }
  }

  /* Induk yang sudah dibayar tidak boleh diperkecil melewati pembayarannya
     atau dipindah menjadi transaksi lain. Perbesar nilai tetap boleh. */
  if (lama.tag === "Hutang" && lama.arah === "K") {
    const bayar = await jalankanSQL(env,
      `SELECT COALESCE(SUM(t.amount), 0) AS total FROM ${skema}.transactions t ` +
      `JOIN ${skema}.journals j ON j.id = t.journal_id ` +
      `WHERE t.loan_id = ${bulat(id)} AND t.tag = 'Reimburse' AND j.type = 'D' ` +
      `AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0`);
    const total = Number(bayar[0].total);
    if (total > 0 && (t.tag.name !== "Hutang" || t.arah !== "K")) {
      throw new Error("Hutang yang sudah punya pembayaran tidak dapat diubah jenisnya");
    }
    if (t.jumlah + 0.000001 < total) {
      throw new Error(`Jumlah hutang tidak boleh kurang dari pembayaran ${r2(total)}`);
    }
  }
  return loanId;
}

/* ------------------------------------------------------------------
   TULIS
   ------------------------------------------------------------------ */

/**
 * catat — buat 1 ATAU BANYAK jurnal sekaligus.
 * Satu tindakan Bapak bisa berisi beberapa catatan bank (multi-jurnal).
 * Semua baris dalam satu tindakan diberi tanda grup di kolom `notes`
 * supaya bisa dibatalkan bersama-sama.
 */
async function aksiCatat(env, skema, isi, pembayaran = null) {
  const tanggal = tanggalValid(isi.tanggal);
  if (!tanggal) return balas({ ok: false, error: "Tanggal harus YYYY-MM-DD dan sah" }, 400);

  const keterangan = String(isi.keterangan || "").trim();
  if (!keterangan) return balas({ ok: false, error: "Keterangan wajib diisi" }, 400);
  if (keterangan.length > 300) return balas({ ok: false, error: "Keterangan terlalu panjang" }, 400);

  /* Dukung dua bentuk: {fundId, tag, jumlah} atau {baris:[...]} */
  const daftar = Array.isArray(isi.baris) && isi.baris.length
    ? isi.baris
    : [{ fundId: isi.fundId, tag: isi.tag, arah: isi.arah, jumlah: isi.jumlah, loanId: isi.loanId }];

  if (daftar.length > 12) return balas({ ok: false, error: "Terlalu banyak jurnal (maks 12)" }, 400);

  const terpakai = await Promise.all(daftar.map((b) => siapkanBaris(env, skema, b)));
  await validasiDaftarReimburse(env, skema, daftar, terpakai);

  const sekarang = waktuSekarang();
  const grup = pembayaran ? `${AWAL_GRUP_RUTIN}${crypto.randomUUID()}` :
    typeof isi.grup === 'string' && isi.grup && !isi.grup.startsWith(AWAL_GRUP_RUTIN)
      ? isi.grup.slice(0, 60) : `grup:${crypto.randomUUID()}`;
  if (!pembayaran && grup.startsWith(AWAL_GRUP_RUTIN)) {
    return balas({ ok: false, error: 'Grup ini khusus pembayaran rutin.' }, 400);
  }
  const kolom =
    "date, description, amount, source_fund_id, journal_id, qty, tag, has_tax, " +
    "is_historical, is_belanja, loan_id, loan_lunas, notes, created_at, created_by";

  const rutinDiminta = Number.isSafeInteger(isi.dariRutin) && isi.dariRutin > 0 ? isi.dariRutin : null;
  const qtyCatat = rutinDiminta && Number.isSafeInteger(isi.qty) && isi.qty > 0 ? isi.qty : 1;
  const barisAudit = terpakai.map((t, i) => ({ fund: t.fundId, tag: t.tag.name, arah: t.arah, jumlah: t.jumlah,
    loanId: t.arah === 'D' && t.tag.name === 'Reimburse' ? Number(daftar[i].loanId) : 0 }));
  const nilai = terpakai.map((t, i) => {
    const { loanId } = barisAudit[i];
    return `(${teks(tanggal)}, ${teks(keterangan)}, ${angka(t.jumlah)}, ${bulat(t.fundId)}, ` +
      `${bulat(t.journalId)}, ${bulat(i === 0 ? (pembayaran?.qty ?? qtyCatat) : 1)}, ${teks(t.tag.name)}, ` +
      `${bulat(t.tag.has_tax)}, 0, 0, ${loanId ? bulat(loanId) : 'NULL'}::bigint, 0, ${teks(grup)}, ${teks(sekarang)}, 'hp')`;
  });
  const transaksi = `INSERT INTO ${skema}.transactions (${kolom})`;
  const audit = { grup, tanggal, keterangan, baris: barisAudit };
  if (pembayaran) {
    const id = await simpanBayarRutin(env, skema, pembayaran, transaksi, kolom, nilai, audit, sekarang);
    return balas({ ok: true, grup, id, jumlahBaris: id.length, baris: barisAudit.map((b, i) => ({ ...b, id: id[i] })),
      tanggalBerikutnya: pembayaran.hitung.hasil ? pembayaran.hitung.hasil.tanggalBerikutnya : pembayaran.hitung.berikutnya,
      perkiraan: pembayaran.hitung.hasil });
  }
  let rencana = { alasan: null };
  try {
    rencana = await rencanaBayarNama(env, skema, keterangan, tanggal, rutinDiminta);
  } catch {
    console.warn({ aksi: 'catat', pesan: 'Pencocokan rutin tidak tersedia' });
    rencana.alasan = 'rutin-tidak-tersedia';
  }
  const p = rencana.pembayaran;
  const cteRutin = p ? `,
    perubahan AS (${mutasiJadwalBayar(skema, p.rutin, p.dasar, p.hitung,
      `NOT EXISTS (SELECT 1 FROM ${skema}.recurring_events WHERE journal_group_id = ${teks(grup)})`)}),
    pembelian AS (${sisipPembelian(skema, p, audit, sekarang)}),
    audit_beli AS (${auditPembelian(skema, 'CREATE', null, sekarang)}),
    audit_rutin AS (${auditPerubahanRutin(skema, p.rutin, sekarang)})` : '';
  const simpan = (pakaiRutin) => jalankanSQL(env, `WITH jurnal AS (${transaksi} VALUES ${nilai.join(', ')} RETURNING id), audit_jurnal AS (
    ${targetAudit(skema)} SELECT 'hp', 'CREATE', 'transactions', MIN(id), NULL,
      ${teks(JSON.stringify(audit))}, ${teks(sekarang)} FROM jurnal
  )${pakaiRutin ? cteRutin : ''} SELECT id${pakaiRutin ? ', EXISTS (SELECT 1 FROM pembelian) AS terhubung' : ''} FROM jurnal ORDER BY id`);
  let barisBaru;
  try { barisBaru = await simpan(Boolean(p)); }
  catch (e) {
    // Hanya ulang jika basis data mengonfirmasi statement ditolak, bukan ketika respons jaringan hilang.
    if (!p || !(e instanceof GalatSQL) || !e.ditolak) throw e;
    barisBaru = await simpan(false);
    rencana.alasan = 'rutin-tidak-tersedia';
  }
  const idBaru = barisBaru.map(x => Number(x.id));
  const rutin = p && barisBaru[0]?.terhubung ? ringkasBayarNama(p) : null;
  return balas({ ok: true, grup, id: idBaru, jumlahBaris: idBaru.length,
    baris: barisAudit.map((b, i) => ({ ...b, id: idBaru[i] })), rutin,
    alasanRutin: rutin ? null : rencana.alasan ?? (p ? 'bentrok' : null) });
}

async function aksiUbah(env, skema, isi) {
  const id = Number(isi.id);
  if (!Number.isInteger(id)) return balas({ ok: false, error: "Id tidak sah" }, 400);

  const lama = await ambilTransaksi(env, skema, id);
  if (!lama) return balas({ ok: false, error: "Transaksi tidak ditemukan" }, 404);
  if (lama.deleted_at) return balas({ ok: false, error: "Transaksi sudah dibatalkan — pulihkan dulu" }, 400);

  if (lama.notes?.startsWith(AWAL_GRUP_RUTIN)) {
    return balas({ ok: false, error: 'Untuk mengoreksi pembayaran rutin, batalkan lalu catat kembali dari Rutin.' }, 400);
  }
  const tanggal = tanggalValid(isi.tanggal);
  if (!tanggal) return balas({ ok: false, error: "Tanggal harus YYYY-MM-DD dan sah" }, 400);

  const keterangan = String(isi.keterangan || "").trim();
  if (!keterangan) return balas({ ok: false, error: "Keterangan wajib diisi" }, 400);

  const t = await siapkanBaris(env, skema, isi);
  const loanId = await validasiUbahReimburse(env, skema, isi, t, id);
  const sekarang = waktuSekarang();

  const ubahJurnal = `UPDATE ${skema}.transactions SET ` +
    `date = ${teks(tanggal)}, description = ${teks(keterangan)}, amount = ${angka(t.jumlah)}, ` +
    `source_fund_id = ${bulat(t.fundId)}, journal_id = ${bulat(t.journalId)}, tag = ${teks(t.tag.name)}, ` +
    `has_tax = ${bulat(t.tag.has_tax)}, loan_id = ${loanId ? bulat(loanId) : "NULL"}, ` +
    `updated_at = ${teks(sekarang)}, updated_by = 'hp' ` +
    `WHERE id = ${bulat(id)} AND deleted_at IS NULL AND notes IS NOT DISTINCT FROM ${teks(lama.notes)}`;
  if (lama.notes && (normalisasiNama(lama.description) !== normalisasiNama(keterangan) || tanggal !== lama.date)) {
    const sumber = await ambilAcaraRutin(env, skema, lama.notes);
    if (sumber) {
      const hasil = await cocokUlangPembayaran(env, skema, sumber, lama, tanggal, keterangan, ubahJurnal, sekarang);
      return balas({ ok: true, id, arah: t.arah, tag: t.tag.name, loanId, ...hasil });
    }
  }
  const baru = { date: tanggal, description: keterangan, amount: t.jumlah,
    source_fund_id: t.fundId, tag: t.tag.name, arah: t.arah, loanId };
  const [diubah] = await jalankanSQL(env, `WITH jurnal AS (${ubahJurnal} RETURNING id), audit AS (
    ${targetAudit(skema)} SELECT 'hp', 'UPDATE', 'transactions', id,
      ${teks(JSON.stringify(lama))}, ${teks(JSON.stringify(baru))}, ${teks(sekarang)} FROM jurnal
  ) SELECT id FROM jurnal`);
  if (!diubah) throw transaksiRutinBerubah('ubah');

  return balas({ ok: true, id, arah: t.arah, tag: t.tag.name, loanId });
}

/** batalkan — soft delete per id ATAU per grup (multi-jurnal sekaligus). */
async function aksiBatalkan(env, skema, isi) {
  const hasilRutin = await ubahPembayaranJikaRutin(env, skema, isi, false);
  if (hasilRutin) return hasilRutin;
  const grup = isi.grup ? String(isi.grup) : null;
  const sekarang = waktuSekarang();

  const batalJurnal = `UPDATE ${skema}.transactions SET deleted_at = ${teks(sekarang)}, deleted_by = 'hp'`;
  if (grup) {
    if (grup.startsWith(AWAL_GRUP_RUTIN)) throw transaksiRutinBerubah('batalkan');
    const baris = await jalankanSQL(env, `WITH terkunci AS MATERIALIZED (
      SELECT id FROM ${skema}.transactions WHERE notes = ${teks(grup)} AND deleted_at IS NULL ORDER BY id FOR UPDATE
    ), jurnal AS (${batalJurnal} WHERE notes = ${teks(grup)} AND id IN (SELECT id FROM terkunci) RETURNING id),
    audit AS (${targetAudit(skema)} SELECT 'hp', 'DELETE', 'transactions', MIN(id),
      JSON_BUILD_OBJECT('grup', ${teks(grup)}::text, 'id', JSON_AGG(id ORDER BY id))::text, NULL, ${teks(sekarang)}
      FROM jurnal HAVING COUNT(*) > 0)
    SELECT id FROM jurnal ORDER BY id`);
    if (!baris.length) return balas({ ok: false, error: "Tidak ada transaksi aktif di grup itu. Muat ulang." }, 400);
    return balas({ ok: true, grup, dibatalkan: baris.length, id: baris.map((b) => Number(b.id)) });
  }

  const id = Number(isi.id);
  if (!Number.isInteger(id)) return balas({ ok: false, error: "Id tidak sah" }, 400);

  const lama = await ambilTransaksi(env, skema, id);
  if (!lama) return balas({ ok: false, error: "Transaksi tidak ditemukan" }, 404);
  if (lama.deleted_at) return balas({ ok: false, error: "Transaksi sudah dibatalkan" }, 400);

  if (lama.notes?.startsWith(AWAL_GRUP_RUTIN)) throw transaksiRutinBerubah('batalkan');
  const [dibatalkan] = await jalankanSQL(env, `WITH jurnal AS (${batalJurnal}
    WHERE id = ${bulat(id)} AND deleted_at IS NULL AND notes IS NOT DISTINCT FROM ${teks(lama.notes)} RETURNING id),
    audit AS (${targetAudit(skema)} SELECT 'hp', 'DELETE', 'transactions', id,
      ${teks(JSON.stringify(lama))}, NULL, ${teks(sekarang)} FROM jurnal)
    SELECT id FROM jurnal`);
  if (!dibatalkan) throw transaksiRutinBerubah('batalkan');

  return balas({ ok: true, id, dibatalkan: true });
}

/** pulihkan — kembalikan transaksi yang dibatalkan (inti rollback). */
async function aksiPulihkan(env, skema, isi) {
  const hasilRutin = await ubahPembayaranJikaRutin(env, skema, isi, true);
  if (hasilRutin) return hasilRutin;
  const grup = isi.grup ? String(isi.grup) : null;
  const sekarang = waktuSekarang();

  if (grup) {
    const baris = await jalankanSQL(env,
      `SELECT id FROM ${skema}.transactions WHERE notes = ${teks(grup)} AND deleted_at IS NOT NULL ORDER BY id`);
    if (!baris.length) return balas({ ok: false, error: "Tidak ada transaksi terbatalkan di grup itu" }, 400);

    const perintah = baris.map((b) =>
      `UPDATE ${skema}.transactions SET deleted_at = NULL, deleted_by = NULL WHERE id = ${bulat(b.id)}`);
    perintah.push(catatRiwayat(skema, "RESTORE", Number(baris[0].id),
      null, { grup, id: baris.map((b) => Number(b.id)) }));

    await jalankanSekaligus(env, perintah);
    return balas({ ok: true, grup, dipulihkan: baris.length, id: baris.map((b) => Number(b.id)) });
  }

  const id = Number(isi.id);
  if (!Number.isInteger(id)) return balas({ ok: false, error: "Id tidak sah" }, 400);

  const lama = await ambilTransaksi(env, skema, id);
  if (!lama) return balas({ ok: false, error: "Transaksi tidak ditemukan" }, 404);
  if (!lama.deleted_at) return balas({ ok: false, error: "Transaksi tidak dalam keadaan dibatalkan" }, 400);

  await jalankanSekaligus(env, [
    `UPDATE ${skema}.transactions SET deleted_at = NULL, deleted_by = NULL ` +
    `WHERE id = ${bulat(id)} AND deleted_at IS NOT NULL`,
    catatRiwayat(skema, "RESTORE", id, lama, null)
  ]);

  return balas({ ok: true, id, dipulihkan: true });
}

/* ------------------------------------------------------------------
   BACA
   ------------------------------------------------------------------ */

/**
 * bulan — daftar bulan yang punya SNAPSHOT, terbaru dulu.
 *
 * 🔴 WAJIB dari monthly_snapshots saja — persis tools/siapkan-data.cjs.
 *    Bulan tanpa snapshot tidak punya saldo awal, jadi angkanya tidak berarti.
 *    Kalau memakai tanggal transaksi, bulan bertanggal salah ikut terbawa
 *    (data Bapak punya 1 tx di 2027-09 dan 1 di 2026-12 → bug lama, lihat
 *    agents.md Bagian 8) dan halaman membuka bulan yang salah.
 */
async function aksiBulan(env, skema, isi) {
  const batas = Math.min(Math.max(Number(isi.batas) || 6, 1), 36);
  const r = await jalankanSQL(env, `
    SELECT year::text || '-' || lpad(month::text, 2, '0') AS kunci
    FROM ${skema}.monthly_snapshots
    GROUP BY year, month
    ORDER BY year DESC, month DESC
    LIMIT ${bulat(batas)}`);
  return balas({ ok: true, data: r.map((x) => x.kunci) });
}

/**
 * bukaBulan — siapkan bulan baru supaya bisa dicatat.
 *
 * 🔴 KENAPA PERLU: saldo awal tiap bulan disimpan di `monthly_snapshots`.
 *    Kalau bulan baru belum punya snapshot, halaman tidak bisa membukanya
 *    (daftar bulan diambil dari snapshot) → Bapak TIDAK BISA mencatat.
 *
 * Cara kerja (sama seperti "Proses Akhir Bulan" di sistem lama):
 *   1. ambil bulan terakhir yang punya snapshot
 *   2. hitung saldo akhir bulan itu per fund (rumus core/saldo.ts)
 *   3. tulis sebagai saldo_awal bulan baru
 *   4. kunci bulan lama (is_locked = 1)
 *
 * Aman dipanggil berulang: kalau bulan tujuan sudah ada, tidak diapa-apakan.
 */
async function aksiBukaBulan(env, skema, isi) {
  const tujuan = bulanValid(isi.bulan);
  if (!tujuan) return balas({ ok: false, error: "Format bulan harus YYYY-MM" }, 400);

  /* bulan terakhir yang sudah punya snapshot */
  const terakhir = await jalankanSQL(env, `
    SELECT year, month FROM ${skema}.monthly_snapshots
    GROUP BY year, month ORDER BY year DESC, month DESC LIMIT 1`);
  if (!terakhir.length) return balas({ ok: false, error: "Belum ada snapshot sama sekali" }, 400);

  const dari = { tahun: Number(terakhir[0].year), bulan: Number(terakhir[0].month) };
  const kunciDari = `${dari.tahun}-${String(dari.bulan).padStart(2, "0")}`;

  if (kunciDari === tujuan.kunci) {
    return balas({ ok: true, sudahAda: true, bulan: tujuan.kunci, pesan: "Bulan itu sudah siap" });
  }
  if (kunciDari > tujuan.kunci) {
    return balas({ ok: false, error: `Bulan ${tujuan.kunci} lebih lama dari ${kunciDari} — tidak bisa dibuka` }, 400);
  }

  /* bulan tujuan sudah ada? → tidak perlu apa-apa */
  const sudah = await jalankanSQL(env, `
    SELECT COUNT(*)::int AS n FROM ${skema}.monthly_snapshots
    WHERE year = ${bulat(tujuan.y)} AND month = ${bulat(tujuan.b)}`);
  if (Number(sudah[0].n) > 0) {
    return balas({ ok: true, sudahAda: true, bulan: tujuan.kunci, pesan: "Bulan itu sudah siap" });
  }

  /* saldo akhir bulan terakhir = saldo awal bulan baru */
  const akhir = new Date(Date.UTC(dari.tahun, dari.bulan, 0)).getUTCDate();
  const tanggalDari = `${kunciDari}-01`;
  const tanggalSampai = `${kunciDari}-${String(akhir).padStart(2, "0")}`;

  const saldo = await jalankanSQL(env, `
    SELECT f.id,
      COALESCE(s.saldo_awal, 0)
      + COALESCE(SUM(CASE WHEN j.type = 'D' THEN t.amount ELSE 0 END), 0)
      - COALESCE(SUM(CASE WHEN j.type = 'K' THEN t.amount ELSE 0 END), 0) AS saldo
    FROM ${skema}.source_funds f
    LEFT JOIN ${skema}.monthly_snapshots s
      ON s.source_fund_id = f.id AND s.year = ${bulat(dari.tahun)} AND s.month = ${bulat(dari.bulan)}
    LEFT JOIN ${skema}.transactions t
      ON t.source_fund_id = f.id
      AND t.date >= ${teks(tanggalDari)} AND t.date <= ${teks(tanggalSampai)}
      AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0
    LEFT JOIN ${skema}.journals j ON j.id = t.journal_id
    WHERE f.deleted_at IS NULL
    GROUP BY f.id, s.saldo_awal
    ORDER BY f.id`);

  if (!saldo.length) return balas({ ok: false, error: "Tidak ada fund aktif" }, 400);

  const sekarang = waktuSekarang();
  const perintah = saldo.map((s) =>
    `INSERT INTO ${skema}.monthly_snapshots ` +
    `(source_fund_id, year, month, saldo_awal, saldo_akhir, is_locked) VALUES (` +
    `${bulat(s.id)}, ${bulat(tujuan.y)}, ${bulat(tujuan.b)}, ` +
    `${angka(r2(s.saldo))}, 0, 0)`);

  /* kunci bulan lama — supaya tidak bisa diubah lagi (aturan: bulan terkunci) */
  perintah.push(
    `UPDATE ${skema}.monthly_snapshots SET is_locked = 1, locked_at = ${teks(sekarang)}, locked_by = 'hp' ` +
    `WHERE year = ${bulat(dari.tahun)} AND month = ${bulat(dari.bulan)}`);

  perintah.push(catatRiwayat(skema, "CREATE", 0, null,
    { aksi: "bukaBulan", dari: kunciDari, ke: tujuan.kunci, fund: saldo.length }));

  await jalankanSekaligus(env, perintah);

  return balas({
    ok: true, sudahAda: false, bulan: tujuan.kunci, dari: kunciDari,
    fund: saldo.length,
    total: r2(saldo.reduce((s, x) => s + Number(x.saldo), 0)),
  });
}

/**
 * dashboard — SELURUH data satu bulan (atau beberapa bulan sekaligus).
 * Bentuk hasilnya SAMA dengan yang dipakai halaman UangKu
 * (lihat tools/siapkan-data.cjs) supaya tampilan tidak perlu diubah.
 */
async function aksiDashboard(env, skema, isi) {
  const daftarKunci = Array.isArray(isi.bulan) ? isi.bulan : [isi.bulan];
  const bulan = [];
  for (const k of daftarKunci) {
    const b = bulanValid(k);
    if (!b) return balas({ ok: false, error: `Format bulan harus YYYY-MM (dapat: ${k})` }, 400);
    bulan.push(b);
  }
  if (bulan.length > 12) return balas({ ok: false, error: "Terlalu banyak bulan" }, 400);

  bulan.sort((a, b) => b.kunci.localeCompare(a.kunci));

  /* --- 1. fund & tag (sekali saja) --- */
  const fund = await jalankanSQL(env,
    `SELECT id, name, sort_order, is_blocked, is_titipan, minimum_saldo FROM ${skema}.source_funds ` +
    `WHERE deleted_at IS NULL ORDER BY sort_order, id`);
  const tag = await jalankanSQL(env,
    `SELECT id, name, icon, sort_order, journal_type, has_tax, is_system, show_in_shopping ` +
    `FROM ${skema}.tags WHERE deleted_at IS NULL ORDER BY sort_order, id`);
  const snap = await jalankanSQL(env,
    `SELECT source_fund_id, year, month, saldo_awal, is_locked FROM ${skema}.monthly_snapshots`);

  /* --- 1b. rate pajak bunga (tax_config) ---
     Dipakai halaman untuk MENGHITUNG PAJAK OTOMATIS saat Bapak memilih tag
     "Bunga" di layar Catat (permintaan Bapak 15 Okt 2026).
     Rumusnya tetap satu tempat: core/bunga.ts — halaman hanya memakai rate ini. */
  const pajakCfg = await jalankanSQL(env,
    `SELECT name, rate, minimum_amount FROM ${skema}.tax_config ORDER BY id LIMIT 1`);
  const ratePajak = pajakCfg.length ? Number(pajakCfg[0].rate) : 20;
  const minPajak = pajakCfg.length ? Number(pajakCfg[0].minimum_amount || 0) : 0;

  /* --- 2. transaksi seluruh rentang (dipakai untuk semua bulan) --- */
  const palingAwal = bulan[bulan.length - 1].awal;
  const palingAkhir = bulan[0].akhir;
  const tx = await jalankanSQL(env,
    `SELECT t.id, t.date, t.description, t.amount, t.tag, t.has_tax, t.transfer_pair_id, ` +
    `t.notes, t.source_fund_id, t.loan_id, t.loan_lunas, j.type AS arah ` +
    `FROM ${skema}.transactions t JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `WHERE t.date >= ${teks(palingAwal)} AND t.date <= ${teks(palingAkhir)} ` +
    `AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0 ` +
    `ORDER BY t.date DESC, t.id DESC`);

  /* --- 2b. status hutang berasal dari seluruh riwayat, bukan hanya 6 bulan tampilan --- */
  const txHutang = await jalankanSQL(env,
    `SELECT t.id, t.date, t.description, t.amount, t.tag, t.loan_id, t.loan_lunas, j.type AS arah ` +
    `FROM ${skema}.transactions t JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `WHERE t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0 ` +
    `AND ((t.tag = 'Hutang' AND j.type = 'K') OR (t.tag = 'Reimburse' AND j.type = 'D'))`);
  const status = hitungHutang(txHutang);

  /* --- 3. susun per bulan (perhitungan di JS — tidak ada query per fund) --- */
  const petaSnap = new Map(snap.map((s) => [`${s.source_fund_id}|${s.year}-${String(s.month).padStart(2, "0")}`, s]));
  const petaFund = new Map(fund.map((f) => [Number(f.id), f.name]));

  const hasil = bulan.map((b) => {
    const txBulan = tx.filter((t) => t.date >= b.awal && t.date <= b.akhir);

    /* aliran per fund */
    const alir = new Map();
    const perTag = new Map();
    let masukRing = 0, keluarRing = 0, bunga = 0, nBunga = 0, pajak = 0, nPajak = 0;

    for (const t of txBulan) {
      const jumlah = Number(t.amount) || 0;
      const fid = Number(t.source_fund_id);
      const a = alir.get(fid) || { d: 0, k: 0, n: 0 };
      a.n += 1;
      if (t.arah === "D") a.d += jumlah; else a.k += jumlah;
      alir.set(fid, a);

      const pt = perTag.get(t.tag) || { masuk: 0, keluar: 0, n: 0 };
      pt.n += 1;
      if (t.arah === "D") pt.masuk += jumlah; else pt.keluar += jumlah;
      perTag.set(t.tag, pt);

      /* ringkasan: 5 tag dikecualikan — tag kosong TETAP dihitung (sama core/saldo.ts) */
      if (t.tag === null || TAG_KECUALI.indexOf(t.tag) === -1) {
        if (t.arah === "D") masukRing += jumlah; else keluarRing += jumlah;
      }
      if (t.tag === "Bunga" && t.arah === "D") { bunga += jumlah; nBunga++; }
      if (t.tag === "Pajak" && t.arah === "K") { pajak += jumlah; nPajak++; }
    }

    const daftarFund = fund.map((f) => {
      const s = petaSnap.get(`${f.id}|${b.kunci}`);
      const a = alir.get(Number(f.id)) || { d: 0, k: 0, n: 0 };
      const saldoAwal = s ? Number(s.saldo_awal) : 0;
      return {
        id: Number(f.id), nama: f.name, ikon: IKON_FUND[f.name] || "💰",
        urut: Number(f.sort_order),
        diblokir: Number(f.is_blocked) === 1, titipan: Number(f.is_titipan) === 1,
        minSaldo: f.minimum_saldo === null ? null : Number(f.minimum_saldo),
        saldoAwal: r2(saldoAwal), masuk: r2(a.d), keluar: r2(a.k),
        saldo: r2(saldoAwal + a.d - a.k), n: a.n, adaSnap: !!s
      };
    });

    const totSaldo = daftarFund.reduce((s, f) => s + f.saldo, 0);
    const totAwal = daftarFund.reduce((s, f) => s + f.saldoAwal, 0);

    return {
      kunci: b.kunci,
      label: `${NAMA_BULAN[b.b - 1]} ${b.y}`,
      labelSingkat: `${NAMA_BULAN[b.b - 1].slice(0, 3)} ${b.y}`,
      awal: b.awal, akhir: b.akhir,
      terkunci: daftarFund.every((f) => {
        const s = petaSnap.get(`${f.id}|${b.kunci}`);
        return !!s && Number(s.is_locked) === 1;
      }),
      fund: daftarFund,
      tag: tag.map((g) => {
        const pt = perTag.get(g.name);
        return {
          id: Number(g.id), nama: g.name, ikon: g.icon || "🏷️", urut: Number(g.sort_order),
          arah: g.journal_type || "bebas",
          pajak: Number(g.has_tax) === 1, sistem: Number(g.is_system) === 1,
          belanja: Number(g.show_in_shopping) === 1,
          dikecualikan: TAG_KECUALI.indexOf(g.name) !== -1,
          masuk: pt ? r2(pt.masuk) : 0, keluar: pt ? r2(pt.keluar) : 0, n: pt ? pt.n : 0
        };
      }),
      tx: txBulan.map((t) => ({
        id: Number(t.id), tanggal: t.date, ket: t.description,
        jumlah: r2(t.amount), arah: t.arah,
        tag: t.tag || "(kosong)", fund: petaFund.get(Number(t.source_fund_id)) || "?",
        fid: Number(t.source_fund_id),
        pasangan: t.transfer_pair_id ? Number(t.transfer_pair_id) : 0,
        pajak: Number(t.has_tax) === 1,
        catatan: t.notes || "",
        loanId: t.loan_id ? Number(t.loan_id) : 0,
        hutang: t.tag === "Hutang" && t.arah === "K" ? status.get(Number(t.id)) || null : null
      })),
      ringkas: {
        total: r2(totSaldo), totalAwal: r2(totAwal),
        tersedia: r2(daftarFund.filter((f) => !f.diblokir && !f.titipan).reduce((s, f) => s + f.saldo, 0)),
        diblokir: r2(daftarFund.filter((f) => f.diblokir && !f.titipan).reduce((s, f) => s + f.saldo, 0)),
        titipan: r2(daftarFund.filter((f) => f.titipan).reduce((s, f) => s + f.saldo, 0)),
        masuk: r2(masukRing), keluar: r2(keluarRing), selisih: r2(masukRing - keluarRing),
        bunga: r2(bunga), nBunga, pajak: r2(pajak), nPajak, bungaNeto: r2(bunga - pajak)
      },
      /* rate pajak bunga — dipakai layar Catat untuk hitung pajak otomatis */
      pajak: { rate: ratePajak, minimum: minPajak }
    };
  });

  return balas({ ok: true, data: hasil });
}

/** fund & tag — daftar ringkas (dipakai halaman pengaturan / pilihan). */
async function aksiFund(env, skema) {
  return balas({ ok: true, data: await jalankanSQL(env,
    `SELECT id, name, sort_order, is_blocked, is_titipan, minimum_saldo FROM ${skema}.source_funds ` +
    `WHERE deleted_at IS NULL ORDER BY sort_order, id`) });
}

async function aksiTag(env, skema) {
  return balas({ ok: true, data: await jalankanSQL(env,
    `SELECT id, name, icon, sort_order, journal_type, has_tax, is_system, show_in_shopping ` +
    `FROM ${skema}.tags WHERE deleted_at IS NULL ORDER BY sort_order, id`) });
}

/* ------------------------------------------------------------------
   TAG — TULIS (tambah · ubah · hapus)
   Aturan Bapak 19 Okt 2026: *"di pengaturan > tag harus ada penambahan
   tag baru .. ada yg default dari sistem"*.
   🔴 Setiap tulis WAJIB masuk audit_log (aturan C6 rollback).
   🔴 Hapus tag DICEGAH kalau masih dipakai transaksi (aturan 9.7).
   ------------------------------------------------------------------ */

/** Nama tag: 1–30 huruf, boleh spasi. Tidak boleh sama dengan tag lain. */
function namaTagValid(v) {
  const n = String(v || "").trim().replace(/\s+/g, " ");
  if (n.length < 1 || n.length > 30) return null;
  return n;
}

/** Arah jurnal dari isian: 'D' / 'K' / null (bebas). */
function arahTagValid(v) {
  if (v === "D" || v === "K") return v;
  return null;
}

async function tagAda(env, skema, nama, kecualiId) {
  const r = await jalankanSQL(env,
    `SELECT id FROM ${skema}.tags WHERE LOWER(name) = LOWER(${teks(nama)}) ` +
    `AND deleted_at IS NULL` + (kecualiId ? ` AND id <> ${bulat(kecualiId)}` : "") + ` LIMIT 1`);
  return r.length > 0;
}

async function aksiTambahTag(env, skema, isi) {
  const nama = namaTagValid(isi.nama);
  if (!nama) return balas({ ok: false, error: "Nama tag harus 1–30 huruf" }, 400);
  if (await tagAda(env, skema, nama, 0)) return balas({ ok: false, error: `Tag "${nama}" sudah ada` }, 400);

  const ikon = String(isi.ikon || "🏷️").slice(0, 8);
  const arah = arahTagValid(isi.arah);
  const pajak = isi.pajak ? 1 : 0;
  const belanja = isi.belanja ? 1 : 0;

  const urut = await jalankanSQL(env,
    `SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM ${skema}.tags`);
  const sortOrder = Number(urut[0] ? urut[0].n : 1) || 1;
  const sekarang = waktuSekarang();

  const baru = { name: nama, icon: ikon, journal_type: arah, has_tax: pajak, show_in_shopping: belanja, sort_order: sortOrder };
  await jalankanSekaligus(env, [
    `INSERT INTO ${skema}.tags (name, icon, sort_order, created_at, journal_type, has_tax, is_system, show_in_shopping) ` +
    `VALUES (${teks(nama)}, ${teks(ikon)}, ${bulat(sortOrder)}, ${teks(sekarang)}, ` +
    `${arah === null ? "NULL" : teks(arah)}, ${bulat(pajak)}, 0, ${bulat(belanja)})`,
    `INSERT INTO ${skema}.audit_log (username, action, table_name, record_id, old_data, new_data, timestamp) ` +
    `VALUES ('hp', 'INSERT', 'tags', 0, NULL, ${teks(JSON.stringify(baru))}, ${teks(sekarang)})`
  ]);

  return balas({ ok: true, nama, arah, pajak: !!pajak, belanja: !!belanja });
}

async function aksiUbahTag(env, skema, isi) {
  const id = Number(isi.id);
  if (!Number.isInteger(id)) return balas({ ok: false, error: "Id tidak sah" }, 400);

  const lamaR = await jalankanSQL(env,
    `SELECT id, name, icon, journal_type, has_tax, is_system, show_in_shopping, sort_order ` +
    `FROM ${skema}.tags WHERE id = ${bulat(id)} AND deleted_at IS NULL LIMIT 1`);
  if (!lamaR.length) return balas({ ok: false, error: "Tag tidak ditemukan" }, 404);
  const lama = lamaR[0];

  const nama = namaTagValid(isi.nama);
  if (!nama) return balas({ ok: false, error: "Nama tag harus 1–30 huruf" }, 400);
  if (await tagAda(env, skema, nama, id)) return balas({ ok: false, error: `Tag "${nama}" sudah ada` }, 400);

  const ikon = String(isi.ikon || lama.icon || "🏷️").slice(0, 8);
  const arah = arahTagValid(isi.arah);
  const pajak = isi.pajak ? 1 : 0;
  const belanja = isi.belanja ? 1 : 0;
  const sekarang = waktuSekarang();
  const namaLama = String(lama.name);

  const perintah = [
    `UPDATE ${skema}.tags SET name = ${teks(nama)}, icon = ${teks(ikon)}, ` +
    `journal_type = ${arah === null ? "NULL" : teks(arah)}, has_tax = ${bulat(pajak)}, ` +
    `show_in_shopping = ${bulat(belanja)} WHERE id = ${bulat(id)}`
  ];

  /* 🔴 Ganti nama tag → SELURUH catatan yang memakai nama lama ikut diganti.
     Kalau tidak, transaksi lama kehilangan tag (bug nyata sistem lama, 9 Jul). */
  if (nama !== namaLama) {
    for (const tb of ["transactions", "wishlist", "shopping_list", "recurring"]) {
      perintah.push(`UPDATE ${skema}.${tb} SET tag = ${teks(nama)} WHERE tag = ${teks(namaLama)}`);
    }
  }

  perintah.push(
    `INSERT INTO ${skema}.audit_log (username, action, table_name, record_id, old_data, new_data, timestamp) ` +
    `VALUES ('hp', 'UPDATE', 'tags', ${bulat(id)}, ${teks(JSON.stringify(lama))}, ` +
    `${teks(JSON.stringify({ name: nama, icon: ikon, journal_type: arah, has_tax: pajak, show_in_shopping: belanja }))}, ` +
    `${teks(sekarang)})`
  );

  await jalankanSekaligus(env, perintah);
  return balas({ ok: true, id, nama, arah, gantiNama: nama !== namaLama });
}

async function aksiHapusTag(env, skema, isi) {
  const id = Number(isi.id);
  if (!Number.isInteger(id)) return balas({ ok: false, error: "Id tidak sah" }, 400);

  const lamaR = await jalankanSQL(env,
    `SELECT id, name, icon, journal_type, has_tax, is_system, show_in_shopping, sort_order ` +
    `FROM ${skema}.tags WHERE id = ${bulat(id)} AND deleted_at IS NULL LIMIT 1`);
  if (!lamaR.length) return balas({ ok: false, error: "Tag tidak ditemukan" }, 404);
  const lama = lamaR[0];

  if (Number(lama.is_system) === 1) {
    return balas({ ok: false, error: `Tag "${lama.name}" adalah tag SISTEM — tidak boleh dihapus` }, 400);
  }

  /* 🔴 Aturan 9.7: hapus tag DICEGAH kalau masih dipakai transaksi. */
  const pakai = await jalankanSQL(env,
    `SELECT COUNT(*) AS n FROM ${skema}.transactions ` +
    `WHERE tag = ${teks(lama.name)} AND deleted_at IS NULL`);
  const n = Number(pakai[0] ? pakai[0].n : 0);
  if (n > 0) {
    return balas({ ok: false, error: `Tag "${lama.name}" masih dipakai ${n} transaksi — tidak bisa dihapus` }, 400);
  }

  const sekarang = waktuSekarang();
  await jalankanSekaligus(env, [
    `UPDATE ${skema}.tags SET deleted_at = ${teks(sekarang)} WHERE id = ${bulat(id)} AND deleted_at IS NULL`,
    `INSERT INTO ${skema}.audit_log (username, action, table_name, record_id, old_data, new_data, timestamp) ` +
    `VALUES ('hp', 'DELETE', 'tags', ${bulat(id)}, ${teks(JSON.stringify(lama))}, NULL, ${teks(sekarang)})`
  ]);

  return balas({ ok: true, id, dihapus: true });
}

async function aksiSnapshot(env, skema, isi) {
  const b = bulanValid(isi.bulan);
  if (!b) return balas({ ok: false, error: "Format bulan harus YYYY-MM" }, 400);
  return balas({ ok: true, data: await jalankanSQL(env,
    `SELECT source_fund_id, year, month, saldo_awal, saldo_akhir, is_locked FROM ${skema}.monthly_snapshots ` +
    `WHERE year = ${bulat(b.y)} AND month = ${bulat(b.b)}`) });
}

async function aksiTransaksi(env, skema, isi) {
  const b = bulanValid(isi.bulan);
  if (!b) return balas({ ok: false, error: "Format bulan harus YYYY-MM" }, 400);
  return balas({ ok: true, data: await jalankanSQL(env,
    `SELECT t.id, t.date, t.description, t.amount, t.tag, t.source_fund_id, t.transfer_pair_id, ` +
    `t.notes, j.type AS arah, f.name AS fund ` +
    `FROM ${skema}.transactions t ` +
    `JOIN ${skema}.journals j ON j.id = t.journal_id ` +
    `JOIN ${skema}.source_funds f ON f.id = t.source_fund_id ` +
    `WHERE t.date >= ${teks(b.awal)} AND t.date <= ${teks(b.akhir)} ` +
    `AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0 ` +
    `ORDER BY t.date DESC, t.id DESC`) });
}

async function aksiSaldo(env, skema, isi) {
  const b = bulanValid(isi.bulan);
  if (!b) return balas({ ok: false, error: "Format bulan harus YYYY-MM" }, 400);

  const r = await jalankanSQL(env, `
    SELECT f.id AS "fundId", f.name AS nama, f.sort_order AS "sortOrder",
           f.is_blocked AS "isBlocked", f.is_titipan AS "isTitipan",
           f.minimum_saldo AS "minimumSaldo",
           COALESCE(s.saldo_awal, 0) AS "saldoAwal",
           COALESCE(SUM(CASE WHEN j.type = 'D' THEN t.amount ELSE 0 END), 0) AS debit,
           COALESCE(SUM(CASE WHEN j.type = 'K' THEN t.amount ELSE 0 END), 0) AS kredit,
           COUNT(t.id) AS "jumlahTransaksi"
    FROM ${skema}.source_funds f
    LEFT JOIN ${skema}.monthly_snapshots s
           ON s.source_fund_id = f.id AND s.year = ${bulat(b.y)} AND s.month = ${bulat(b.b)}
    LEFT JOIN ${skema}.transactions t
           ON t.source_fund_id = f.id
          AND t.date >= ${teks(b.awal)} AND t.date <= ${teks(b.akhir)}
          AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0
    LEFT JOIN ${skema}.journals j ON j.id = t.journal_id
    WHERE f.deleted_at IS NULL
    GROUP BY f.id, f.name, f.sort_order, f.is_blocked, f.is_titipan, f.minimum_saldo, s.saldo_awal
    ORDER BY f.sort_order, f.id`);

  const data = r.map((x) => {
    const saldoAwal = Number(x.saldoAwal), debit = Number(x.debit), kredit = Number(x.kredit);
    return {
      fundId: Number(x.fundId), nama: x.nama, sortOrder: Number(x.sortOrder),
      isBlocked: Number(x.isBlocked) === 1, isTitipan: Number(x.isTitipan) === 1,
      minimumSaldo: x.minimumSaldo === null ? null : Number(x.minimumSaldo),
      saldoAwal: r2(saldoAwal), debit: r2(debit), kredit: r2(kredit),
      saldo: r2(saldoAwal + debit - kredit),   /* rumus sama core/saldo.ts */
      jumlahTransaksi: Number(x.jumlahTransaksi)
    };
  });

  return balas({ ok: true, bulan: isi.bulan, data });
}

async function aksiRingkasan(env, skema, isi) {
  const b = bulanValid(isi.bulan);
  if (!b) return balas({ ok: false, error: "Format bulan harus YYYY-MM" }, 400);

  const daftar = TAG_KECUALI.map((n) => teks(n)).join(",");
  const r = await jalankanSQL(env, `
    SELECT
      COALESCE(SUM(CASE WHEN j.type = 'D' THEN t.amount ELSE 0 END), 0) AS masuk,
      COALESCE(SUM(CASE WHEN j.type = 'K' THEN t.amount ELSE 0 END), 0) AS keluar,
      COUNT(t.id) AS jumlah
    FROM ${skema}.transactions t
    JOIN ${skema}.journals j ON j.id = t.journal_id
    WHERE t.date >= ${teks(b.awal)} AND t.date <= ${teks(b.akhir)}
      AND t.deleted_at IS NULL AND COALESCE(t.is_historical, 0) = 0
      AND (t.tag IS NULL OR t.tag NOT IN (${daftar}))`);

  const x = r[0] || { masuk: 0, keluar: 0, jumlah: 0 };
  const masuk = r2(x.masuk), keluar = r2(x.keluar);
  return balas({ ok: true, bulan: isi.bulan, data: { masuk, keluar, selisih: r2(masuk - keluar), jumlah: Number(x.jumlah) } });
}

async function aksiRiwayat(env, skema, isi) {
  const batas = Math.min(Math.max(Number(isi.batas) || 30, 1), 200);
  const r = await jalankanSQL(env,
    `SELECT id, action, record_id, old_data, new_data, timestamp FROM ${skema}.audit_log ` +
    `WHERE table_name = 'transactions' ORDER BY id DESC LIMIT ${bulat(batas)}`);
  return balas({ ok: true, data: r });
}

/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "POST") return balas({ ok: false, error: "Gunakan POST" }, 405);

    const teksIsi = await request.text();
    if (teksIsi.length > 20000) return balas({ ok: false, error: "Permintaan terlalu besar" }, 413);

    let isi;
    try { isi = JSON.parse(teksIsi); } catch (e) { return balas({ ok: false, error: "Bukan JSON" }, 400); }

    if (!env.PIN || isi?.pin !== env.PIN) return balas({ ok: false, error: "PIN salah" }, 401);

    const skema = skemaValid(env);
    if (!skema) return balas({ ok: false, error: "Konfigurasi skema salah" }, 500);

    try {
      switch (isi.aksi) {
        case "bulan":      return await aksiBulan(env, skema, isi);
        case "bukaBulan":  return await aksiBukaBulan(env, skema, isi);
        case "dashboard":  return await aksiDashboard(env, skema, isi);
        case "fund":       return await aksiFund(env, skema);
        case "tag":        return await aksiTag(env, skema);
    case "tambahTag":  return await aksiTambahTag(env, skema, isi);
    case "ubahTag":    return await aksiUbahTag(env, skema, isi);
    case "hapusTag":   return await aksiHapusTag(env, skema, isi);
        case "snapshot":   return await aksiSnapshot(env, skema, isi);
        case "transaksi":  return await aksiTransaksi(env, skema, isi);
        case "saldo":      return await aksiSaldo(env, skema, isi);
        case "ringkasan":  return await aksiRingkasan(env, skema, isi);
        case "riwayat":    return await aksiRiwayat(env, skema, isi);
        case "rutin":      return await aksiRutin(env, skema, isi);
        case "rutinSiapkan": return await aksiTulisRutin(env, skema, isi, aksiRutinSiapkan);
        case "rutinDariTransaksi": return await aksiTulisRutin(env, skema, isi, aksiRutinDariTransaksi);
        case "rutinNamaTransaksi": return await aksiTulisRutin(env, skema, isi, aksiRutinNamaTransaksi);
        case "hutang":     return balas({ ok: true, data: (await daftarHutang(env, skema)).filter((h) => h.status !== "lunas") });

        case "catat":      return await aksiCatat(env, skema, isi);
        case "ubah":       return await aksiUbah(env, skema, isi);
        case "batalkan":   return await aksiBatalkan(env, skema, isi);
        case "pulihkan":   return await aksiPulihkan(env, skema, isi);
        case "rutinSimpan":    return await aksiTulisRutin(env, skema, isi, aksiRutinSimpan);
        case "rutinBayar":     return await aksiTulisRutin(env, skema, isi, aksiRutinBayar);
        case "rutinNonaktif":  return await aksiTulisRutin(env, skema, isi, aksiRutinNonaktif);

        default:
          return balas({ ok: false, error: "Perintah tidak dikenal" }, 400);
      }
    } catch (e) {
      if (e instanceof GalatRutin) return balas({ ok: false, error: e.message }, e.status);
      return balas({ ok: false, error: "Gagal: " + e.message }, 502);
    }
  }
};

const AWAL_GRUP_RUTIN = 'grup:rutin:';

/* ------------------------------------------------------------------
   RUTIN — TULIS
   ------------------------------------------------------------------ */

class GalatRutin extends Error {
  constructor(pesan, status = 400) {
    super(pesan);
    this.status = status;
  }
}

async function aksiTulisRutin(env, skema, isi, jalankan) {
  try {
    return await jalankan(env, skema, isi);
  } catch (e) {
    if (e instanceof GalatRutin) return balas({ ok: false, error: e.message }, e.status);
    if (String(e.message).includes('recurring_match_key_aktif')) {
      return balas({ ok: false, error: 'Keterangan ini sudah dipakai rutin aktif lain.' }, 409);
    }
    if (isi.aksi === 'rutinNamaTransaksi') {
      return balas({ ok: false, error: 'Daftar Keterangan tidak dapat dimuat. Coba lagi.' }, 502);
    }
    if (isi.aksi === 'rutinDariTransaksi') {
      console.error({ aksi: isi.aksi, pesan: 'Penyiapan rutin dari transaksi gagal' });
      return balas({ ok: false, error: 'Isian rutin dari transaksi tidak dapat dimuat. Coba lagi.' }, 502);
    }
    const baca = isi.aksi === 'rutinSiapkan';
    console.error({ aksi: isi.aksi, pesan: baca ? 'Penyiapan jurnal rutin gagal' : 'Penyimpanan rutin gagal' });
    return balas({ ok: false, error: baca ? 'Jurnal rutin tidak dapat disiapkan. Coba lagi.' : 'Rutin tidak dapat disimpan. Coba lagi.' }, 502);
  }
}

function idRutinValid(id, label) {
  if (!Number.isSafeInteger(id) || id < 1) throw new GalatRutin(`${label} harus bilangan bulat positif.`);
  return id;
}

function teksRutinValid(nilai, label, panjang) {
  if (typeof nilai !== 'string' || !nilai.trim() || nilai.trim().length > panjang || nilai.includes('\0')) {
    throw new GalatRutin(`${label} wajib diisi, maksimal ${panjang} karakter.`);
  }
  return nilai.trim();
}

async function ambilRutin(env, skema, id) {
  const [hasil] = await jalankanSQL(env, `SELECT ROW_TO_JSON(r)::text AS lama, j.type AS arah
    FROM ${skema}.recurring r LEFT JOIN ${skema}.journals j ON j.id = r.journal_id
    WHERE r.id = ${bulat(id)}`);
  if (!hasil) throw new GalatRutin('Rutin tidak ditemukan.', 404);
  return { ...hasil, data: JSON.parse(hasil.lama) };
}

/** Mutasi dan audit dalam satu statement: gagal audit berarti perubahan juga gagal. */
async function tulisRutinDenganAudit(env, skema, aksi, nilai, lama) {
  const tabel = `${skema}.recurring`;
  const mutasi = lama
    ? `UPDATE ${tabel} AS r SET ${Object.entries(nilai).map(([k, v]) => `${k} = ${v}`).join(', ')}
       WHERE r.id = ${bulat(lama.data.id)} AND TO_JSONB(r) = ${teks(lama.lama)}::jsonb RETURNING r.*`
    : `INSERT INTO ${tabel} (${Object.keys(nilai).join(', ')}) VALUES (${Object.values(nilai).join(', ')}) RETURNING *`;
  const [hasil] = await jalankanSQL(env, `WITH perubahan AS (${mutasi}), audit AS (
    ${targetAudit(skema)}
    SELECT 'hp', ${teks(aksi)}, 'recurring', id, ${teks(lama?.lama)}, ROW_TO_JSON(perubahan)::text, ${teks(waktuSekarang())}
    FROM perubahan RETURNING record_id
  ) SELECT ROW_TO_JSON(perubahan)::text AS rutin FROM perubahan JOIN audit ON record_id = id`);
  if (!hasil) throw new GalatRutin('Rutin baru saja berubah. Muat ulang lalu coba lagi.', 409);
  const rutin = JSON.parse(hasil.rutin);
  return balas({ ok: true, id: rutin.id, rutin });
}

function tanggalSimpanRutinValid(tanggal) {
  return typeof tanggal === 'string' && /^[1-9]\d{3}-/.test(tanggal) && !!bacaTanggalRutin(tanggal);
}

/** Setelah pembayaran pertama, next_due_date rutin tetap dikelola oleh jadwal. */
function siapkanJadwalRutin(isi, lama, tanggalTransaksi = null) {
  const prediction_mode = isi.prediction_mode === undefined ? (lama?.prediction_mode ?? 'fixed') : isi.prediction_mode;
  if (!['fixed', 'auto'].includes(prediction_mode)) throw new GalatRutin('Jenis rutin harus tetap atau tidak menentu.');
  const frequency = isi.frequency === undefined ? (lama?.frequency ?? (prediction_mode === 'auto' ? 'daily' : null)) : isi.frequency;
  const batasInterval = { daily: 3652058, weekly: 521722, monthly: 119999, yearly: 9999 };
  if (typeof frequency !== 'string' || !Object.hasOwn(batasInterval, frequency)) throw new GalatRutin('Pilih frekuensi harian, mingguan, bulanan, atau tahunan.');
  const interval = isi.interval === undefined ? Number(lama?.interval ?? 1) : isi.interval;
  if (!Number.isSafeInteger(interval) || interval < 1 || interval > batasInterval[frequency]) {
    throw new GalatRutin('Interval rutin harus bilangan bulat positif dalam rentang kalender.');
  }
  const targetLama = lama?.target_day == null ? null : Number(lama.target_day);
  const target_day = isi.target_day !== undefined ? isi.target_day : (lama?.frequency === frequency ? targetLama : null);
  if (frequency === 'weekly') {
    if (!(Number.isInteger(target_day) && target_day >= 1 && target_day <= 7) &&
        !(target_day === null && (prediction_mode === 'auto' || (lama?.frequency === 'weekly' && isi.frequency === undefined)))) {
      throw new GalatRutin('Pilih hari mingguan Senin–Minggu (1–7).');
    }
  } else if (target_day !== null && (!['monthly', 'yearly'].includes(frequency) || !Number.isInteger(target_day) ||
      (target_day !== -1 && (target_day < 1 || target_day > 31)))) {
    throw new GalatRutin('Tanggal target bulanan atau tahunan harus 1–31, -1 (akhir bulan), atau kosong.');
  }
  const jadwal = { frequency, interval, target_day };
  const tanggalPertama = isi.next_due_date;
  if (tanggalPertama !== undefined && !tanggalSimpanRutinValid(tanggalPertama)) {
    throw new GalatRutin('Tanggal jatuh tempo pertama harus tanggal yang sah (YYYY-MM-DD).');
  }
  let next_due_date = tanggalPertama ?? lama?.next_due_date ??
    (prediction_mode === 'auto' ? waktuSekarang().slice(0, 10)
      : tanggalTransaksi ? jadwalBerikutnya(tanggalTransaksi, jadwal) : undefined);
  const berubah = lama && (lama.prediction_mode !== prediction_mode || lama.frequency !== frequency ||
    Number(lama.interval) !== interval || targetLama !== target_day);
  if (lama && prediction_mode === 'fixed') {
    if (berubah && lama.last_paid_date) {
      const dasar = lama.next_due_date;
      if (!tanggalSimpanRutinValid(dasar)) throw new GalatRutin('Tanggal jatuh tempo sebelumnya tidak sah.');
      next_due_date = jatuhTempoPertama(dasar, jadwal);
    } else if (lama.last_paid_date) {
      next_due_date = lama.next_due_date;
    }
  }
  if (!tanggalSimpanRutinValid(next_due_date)) throw new GalatRutin('Isi tanggal jatuh tempo pertama yang sah. Periksa juga interval jadwal.');
  if (prediction_mode === 'fixed' && (!lama || berubah || (tanggalPertama !== undefined && !lama.last_paid_date))) {
    next_due_date = jatuhTempoPertama(next_due_date, jadwal);
    if (!tanggalSimpanRutinValid(next_due_date) || !tanggalSimpanRutinValid(jadwalBerikutnya(next_due_date, jadwal))) {
      throw new GalatRutin('Interval menghasilkan tanggal di luar rentang kalender.');
    }
  }
  return { prediction_mode, ...jadwal, next_due_date };
}

/** Pola tersimpan: jurnal utama, lawan transfer opsional, dan penanda pajak dari tag. */
async function siapkanPolaRutin(env, skema, isi, lama) {
  const data = lama?.data;
  const source = idRutinValid(isi.source_fund_id === undefined ? Number(data?.source_fund_id) : isi.source_fund_id, 'Fund sumber');
  const namaTag = teksRutinValid(isi.tag === undefined ? data?.tag : isi.tag, 'Tag', 80);
  if (isi.arah !== undefined && !['D', 'K'].includes(isi.arah)) throw new GalatRutin('Arah jurnal harus Debit (D) atau Kredit (K).');
  const [ada, tag] = await Promise.all([fundAda(env, skema, source), ambilTag(env, skema, namaTag)]);
  if (!ada) throw new GalatRutin('Fund sumber tidak ditemukan.');
  if (!tag) throw new GalatRutin('Tag jurnal tidak ditemukan.');
  const arah = arahJurnal(tag, isi.arah ?? (namaTag === data?.tag ? lama.arah : undefined));
  const jurnal = await ambilJurnal(env, skema, source, arah);
  if (!jurnal) throw new GalatRutin(`Jurnal ${arah} untuk fund sumber tidak ditemukan.`);

  const fundLama = data?.transfer_target_fund_id;
  const tujuan = isi.transfer_target_fund_id === undefined ? (fundLama == null ? null : Number(fundLama)) : isi.transfer_target_fund_id;
  const tagTujuan = isi.transfer_target_tag === undefined ? (tujuan === null ? null : (data?.transfer_target_tag ?? null)) : isi.transfer_target_tag;
  let namaTujuan = null;
  if (tujuan !== null) {
    idRutinValid(tujuan, 'Fund tujuan');
    if (source === tujuan) throw new GalatRutin('Fund tujuan harus berbeda dari fund sumber.');
    if (!(await fundAda(env, skema, tujuan))) throw new GalatRutin('Fund tujuan tidak ditemukan.');
    const arahLawan = arah === 'D' ? 'K' : 'D';
    namaTujuan = tagTujuan === null ? 'Transfer' : teksRutinValid(tagTujuan, 'Tag tujuan', 80);
    const [jurnalTujuan, dataTagTujuan] = await Promise.all([ambilJurnal(env, skema, tujuan, arahLawan), ambilTag(env, skema, namaTujuan)]);
    if (!dataTagTujuan) throw new GalatRutin('Tag tujuan tidak ditemukan.');
    if (arahJurnal(dataTagTujuan, arahLawan) !== arahLawan) throw new GalatRutin('Arah tag tujuan harus berlawanan dengan jurnal sumber.');
    if (!jurnalTujuan) throw new GalatRutin(`Jurnal ${arahLawan} untuk fund tujuan tidak ditemukan.`);
  } else if (tagTujuan !== null) {
    throw new GalatRutin('Pilih fund tujuan untuk memakai tag tujuan.');
  }
  return {
    source_fund_id: bulat(source), journal_id: bulat(jurnal), tag: teks(tag.name),
    has_tax: Number(tag.has_tax) === 1 ? '1' : '0',
    transfer_target_fund_id: tujuan === null ? 'NULL' : bulat(tujuan), transfer_target_tag: teks(namaTujuan),
  };
}

function transaksiRutinBerubah(aksi = 'rutinSimpan') {
  console.warn({ aksi, kode: 'SUMBER_TRANSAKSI_BERUBAH' });
  return new GalatRutin('Transaksi ini sudah berubah atau sudah menjadi rutin. Muat ulang.', 409);
}

// Notes kosong tidak mengelompokkan transaksi lama yang kebetulan sama-sama kosong.
function syaratGrupTransaksi(tabel, notes, id) {
  return notes ? `${tabel}.notes = ${notes}` : `${tabel}.id = ${bulat(id)}`;
}

async function ambilSumberRutin(env, skema, id, simpan = false) {
  const baris = await jalankanSQL(env, `WITH pilihan AS (
      SELECT id, NULLIF(notes, '') AS notes FROM ${skema}.transactions WHERE id = ${bulat(id)}
    ), jurnal AS MATERIALIZED (
      SELECT t.*, ROW_TO_JSON(t)::text AS lama, j.type AS arah
      FROM pilihan p JOIN ${skema}.transactions t ON
        t.notes = p.notes OR (p.notes IS NULL AND t.id = p.id)
      LEFT JOIN ${skema}.journals j ON j.id = t.journal_id
      ORDER BY t.id LIMIT 13
    ) SELECT j.id, j.notes, j.date::text AS tanggal, j.description, j.amount, j.qty, j.source_fund_id,
      j.tag, j.arah, j.deleted_at, j.is_historical, j.lama, EXISTS (
        SELECT 1 FROM ${skema}.recurring_events e
        WHERE e.voided_at IS NULL AND (e.journal_group_id = NULLIF(j.notes, '') OR e.transaction_id = j.id)
      ) AS tertaut FROM jurnal j ORDER BY j.id`);
  if (!baris.length) throw new GalatRutin('Transaksi tidak ditemukan.');
  if (baris.some(b => b.tertaut || b.notes?.startsWith(AWAL_GRUP_RUTIN))) {
    throw simpan ? transaksiRutinBerubah() : new GalatRutin('Transaksi ini sudah menjadi pembayaran rutin.');
  }
  if (baris.some(b => b.deleted_at != null)) throw new GalatRutin('Transaksi atau jurnal dalam grupnya sudah dibatalkan.');
  if (baris.some(b => Number(b.is_historical ?? 0) !== 0)) throw new GalatRutin('Transaksi historis tidak bisa dijadikan rutin.');
  const utamaDanLawan = baris.filter(b => b.tag !== 'Pajak');
  if (utamaDanLawan.length > 2 || baris.length > 12) {
    throw new GalatRutin('Grup transaksi berisi terlalu banyak baris jurnal untuk dijadikan rutin.');
  }
  const [utama = baris[0], lawan] = utamaDanLawan;
  if (!tanggalSimpanRutinValid(utama.tanggal)) throw new GalatRutin('Tanggal transaksi tidak sah.');
  if (lawan && (lawan.arah === utama.arah || Number(lawan.source_fund_id) === Number(utama.source_fund_id))) {
    throw new GalatRutin('Dua jurnal bukan pasangan dengan arah berlawanan dan fund berbeda.');
  }
  return { id, baris, utama, lawan, tanggal: utama.tanggal };
}

function isianDariTransaksi(sumber) {
  const { id, utama, lawan, tanggal } = sumber;
  const jadwal = jadwalDariTransaksi(tanggal);
  if (!tanggalSimpanRutinValid(jadwal.next_due_date)) throw new GalatRutin('Tanggal jatuh tempo di luar rentang kalender.');
  return {
    name: utama.description, amount: Number(utama.amount), qty: Number(utama.qty ?? 1), price_mode: 'total',
    source_fund_id: Number(utama.source_fund_id), tag: utama.tag, arah: utama.arah,
    transfer_target_fund_id: lawan ? Number(lawan.source_fund_id) : null, transfer_target_tag: lawan?.tag ?? null,
    prediction_mode: 'fixed', ...jadwal, remind_before_days: 2, sourceTransactionId: id, tanggalTransaksi: tanggal,
  };
}

async function aksiRutinDariTransaksi(env, skema, isi) {
  const sumber = await ambilSumberRutin(env, skema, idRutinValid(isi.id, 'ID transaksi'));
  return balas({ ok: true, data: isianDariTransaksi(sumber) });
}

/** Kolom yang tidak dikirim saat mengubah rutin mempertahankan nilai yang ada. */
async function aksiRutinSimpan(env, skema, isi) {
  let sumber = null;
  if (Object.hasOwn(isi, 'source_transaction_id')) {
    if (isi.id !== undefined) throw new GalatRutin('Transaksi hanya bisa ditautkan saat membuat rutin baru.');
    sumber = await ambilSumberRutin(env, skema, idRutinValid(isi.source_transaction_id, 'ID transaksi'), true);
    const awal = isianDariTransaksi(sumber);
    // Jika pengguna mengubah jadwal tanpa mengirim tanggal, hitung dari tanggal transaksi.
    if (isi.frequency !== undefined || isi.interval !== undefined || isi.target_day !== undefined || isi.prediction_mode !== undefined) {
      delete awal.next_due_date;
    }
    isi = { ...awal, ...isi };
  }
  const lama = isi.id === undefined ? null : await ambilRutin(env, skema, idRutinValid(isi.id, 'ID rutin'));
  const data = lama?.data;
  if (data && (Number(data.is_active) !== 1 || data.deleted_at !== null)) {
    throw new GalatRutin('Aktifkan kembali rutin sebelum mengubahnya.');
  }
  const name = teksRutinValid(isi.name === undefined ? data?.name : isi.name, 'Nama rutin', 300);
  const amount = isi.amount === undefined ? Number(data?.amount) : isi.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
    throw new GalatRutin('Jumlah harus lebih dari 0 dan paling banyak 1 miliar.');
  }
  const qty = isi.qty === undefined ? Number(data?.qty ?? 1) : isi.qty;
  idRutinValid(qty, 'Kuantitas');
  const pengingatLama = data?.remind_before_days ?? null;
  const pengingat = isi.remind_before_days === undefined ? (lama ? pengingatLama : 0) : isi.remind_before_days;
  if (!(Number.isInteger(pengingat) && pengingat >= 0 && pengingat <= 3) && !(lama && pengingat === pengingatLama)) {
    throw new GalatRutin('Pengingat harus 0 (tanpa pengingat), 1, 2, atau 3 hari.');
  }
  const price_mode = isi.price_mode === undefined ? (data?.price_mode ?? 'per_unit') : isi.price_mode;
  if (!['per_unit', 'total'].includes(price_mode)) throw new GalatRutin('Pilih jumlah per unit atau jumlah total.');
  if ((price_mode === 'total' ? amount : amount * qty) > 1000000000) throw new GalatRutin('Jumlah total paling banyak 1 miliar.');
  const jadwal = siapkanJadwalRutin(isi, data, sumber?.tanggal);
  const tautan = await siapkanNamaRutin(env, skema, isi.match_key, data);
  const ubahPola = !lama || ['source_fund_id', 'tag', 'arah', 'transfer_target_fund_id', 'transfer_target_tag'].some(k => Object.hasOwn(isi, k));
  const nilai = {
    name: teks(name), amount: angka(amount), qty: bulat(qty), price_mode: teks(price_mode), ...tautan,
    ...(ubahPola ? await siapkanPolaRutin(env, skema, isi, lama) : {}),
    prediction_mode: teks(jadwal.prediction_mode), frequency: teks(jadwal.frequency), interval: bulat(jadwal.interval),
    target_day: jadwal.target_day === null ? 'NULL' : bulat(jadwal.target_day), next_due_date: teks(jadwal.next_due_date),
    remind_before_days: pengingat === null ? 'NULL' : bulat(pengingat),
  };
  if (sumber) return simpanRutinDariTransaksi(env, skema, sumber, nilai, jadwal);
  if (!lama) nilai.created_at = teks(waktuSekarang());
  if (data?.payment_state && (data.prediction_mode !== jadwal.prediction_mode || data.frequency !== jadwal.frequency ||
      Number(data.interval) !== jadwal.interval || (data.target_day == null ? null : Number(data.target_day)) !== jadwal.target_day ||
      data.next_due_date !== jadwal.next_due_date)) {
    const dasar = data.payment_state;
    if (jadwal.prediction_mode !== 'auto' || data.prediction_mode !== 'auto') {
      nilai.payment_state = teks(JSON.stringify({ epoch: crypto.randomUUID(), dasarJatuhTempo: jadwal.next_due_date,
        dasarTerakhir: dasar.dasarTerakhir, bayarTerakhir: dasar.bayarTerakhir ?? null, perkiraan: null })) + '::jsonb';
      nilai.next_order_date = 'NULL';
    }
  }
  return tulisRutinDenganAudit(env, skema, lama ? 'UPDATE' : 'CREATE', nilai, lama);
}

/** Nonaktif secara default; aktif: true memulihkan baris yang sama. */
async function aksiRutinNonaktif(env, skema, isi) {
  const id = idRutinValid(isi.id, 'ID rutin');
  const aktif = isi.aktif === undefined ? false : isi.aktif;
  if (typeof aktif !== 'boolean') throw new GalatRutin('Status aktif harus true atau false.');
  const lama = await ambilRutin(env, skema, id);
  if (Number(lama.data.is_active) === Number(aktif) && (lama.data.deleted_at === null) === aktif) {
    return balas({ ok: true, id, rutin: lama.data });
  }
  return tulisRutinDenganAudit(env, skema, aktif ? 'RESTORE' : 'DELETE', {
    is_active: aktif ? '1' : '0', deleted_at: aktif ? 'NULL' : teks(lama.data.deleted_at ?? waktuSekarang()),
  }, lama);
}

/* RUTIN — BAYAR DAN ROLLBACK */
async function ambilRutinAktif(env, skema, isi) {
  const rutin = await ambilRutin(env, skema, idRutinValid(isi.id, 'ID rutin'));
  if (Number(rutin.data.is_active) !== 1 || rutin.data.deleted_at !== null) {
    throw new GalatRutin('Rutin sudah tidak aktif.');
  }
  return rutin;
}

/** Hitung pajak jika belum diisi; angka yang sudah dikoreksi dipertahankan. */
async function lengkapiPajakRutin(env, skema, baris) {
  if (!baris.some(b => b.tag === 'Bunga')) return baris;
  const [pajak] = await jalankanSQL(env,
    `SELECT rate, minimum_amount FROM ${skema}.tax_config ORDER BY id LIMIT 1`);
  return baris.flatMap(b => {
    if (b.tag !== 'Bunga' || b.arah !== 'D' || baris.some(p => p.tag === 'Pajak' && p.fundId === b.fundId) ||
      Number(b.jumlah) < Number(pajak?.minimum_amount ?? 0)) return [b];
    const jumlah = Math.round(Number(b.jumlah) * Number(pajak?.rate ?? 20)) / 100;
    return jumlah > 0 ? [b, { fundId: b.fundId, tag: 'Pajak', arah: 'K', jumlah, auto: true, dariBunga: Number(b.jumlah) }] : [b];
  });
}

function sqlNamaRutin(kolom) {
  return `LOWER(BTRIM(REGEXP_REPLACE(${kolom}, '[[:space:]]+', ' ', 'g')))`;
}

async function namaRutinTerbaru(env, skema, key) {
  const [nama] = await jalankanSQL(env, `SELECT description AS keterangan FROM ${skema}.transactions
    WHERE deleted_at IS NULL AND CHAR_LENGTH(description) <= 300 AND ${sqlNamaRutin('description')} = ${teks(key)}
    ORDER BY date DESC, id DESC LIMIT 1`);
  return nama;
}

async function aksiRutinNamaTransaksi(env, skema, isi) {
  const halaman = isi.halaman === undefined ? 1 : isi.halaman;
  const batas = isi.batas === undefined ? 20 : isi.batas;
  const cari = isi.cari === undefined ? '' : isi.cari;
  const id = isi.id === undefined ? 0 : idRutinValid(isi.id, 'Id rutin');
  if (!Number.isSafeInteger(halaman) || halaman < 1 || halaman > 10000 ||
      !Number.isSafeInteger(batas) || batas < 1 || batas > 20 || typeof cari !== 'string' || cari.length > 300 || cari.includes('\0')) {
    throw new GalatRutin('Pencarian maksimal 300 karakter, halaman 1–10000, dan batas 1–20.');
  }
  const nama = sqlNamaRutin('t.description');
  const item = await jalankanSQL(env, `SELECT DISTINCT ON (${nama}) ${nama} AS match_key,
    t.description AS keterangan, t.date AS tanggal FROM ${skema}.transactions t
    WHERE t.deleted_at IS NULL AND ${nama} <> '' AND CHAR_LENGTH(t.description) <= 300
      AND STRPOS(${nama}, ${sqlNamaRutin(teks(cari))}) > 0
      AND NOT EXISTS (SELECT 1 FROM ${skema}.recurring r WHERE r.match_key = ${nama}
        AND r.is_active = 1 AND r.deleted_at IS NULL AND r.id <> ${bulat(id)})
    ORDER BY ${nama}, t.date DESC, t.id DESC LIMIT ${bulat(batas + 1)} OFFSET ${bulat((halaman - 1) * batas)}`);
  return balas({ ok: true, item: item.slice(0, batas), berikutnya: halaman < 10000 && item.length > batas ? halaman + 1 : null });
}

async function siapkanNamaRutin(env, skema, nilai, lama) {
  if (nilai === undefined || nilai === lama?.match_key) return {};
  if (nilai === null) return { match_key: 'NULL', match_since: 'NULL' };
  const teksNama = teksRutinValid(nilai, 'Keterangan tertaut', 300);
  const [hasil] = await jalankanSQL(env, `SELECT ${sqlNamaRutin(teks(teksNama))} AS key`);
  const key = hasil?.key;
  if (key === lama?.match_key) return {};
  if (!key || !await namaRutinTerbaru(env, skema, key)) throw new GalatRutin('Pilih Keterangan yang ada di daftar transaksi.');
  const [terpakai] = await jalankanSQL(env, `SELECT id FROM ${skema}.recurring
    WHERE match_key = ${teks(key)} AND is_active = 1 AND deleted_at IS NULL AND id <> ${bulat(lama?.id ?? 0)}`);
  if (terpakai) throw new GalatRutin('Keterangan ini sudah dipakai rutin aktif lain.', 409);
  return { match_key: teks(key), match_since: `${teks(waktuSekarang().slice(0, 10))}::date` };
}

async function aksiRutinSiapkan(env, skema, isi) {
  const { data, arah } = await ambilRutinAktif(env, skema, isi);
  const qty = idRutinValid(Number(data.qty ?? 1), 'Kuantitas');
  const jumlah = r2(Number(data.amount) * (data.price_mode === 'total' ? 1 : qty));
  const baris = [{ fundId: Number(data.source_fund_id), tag: data.tag, arah, jumlah }];
  if (data.transfer_target_fund_id != null) {
    baris.push({ fundId: Number(data.transfer_target_fund_id), tag: data.transfer_target_tag ?? 'Transfer',
      arah: arah === 'D' ? 'K' : 'D', jumlah });
  }
  const nama = data.match_key ? await namaRutinTerbaru(env, skema, data.match_key) : null;
  return balas({ ok: true, id: data.id, tanggal: waktuSekarang().slice(0, 10),
    keterangan: nama?.keterangan ?? data.match_key ?? data.name, qty, nama: data.name,
    baris: await lengkapiPajakRutin(env, skema, baris) });
}

async function riwayatBayarRutin(env, skema, id) {
  const [baris] = await jalankanSQL(env, `SELECT JSON_AGG(h ORDER BY h.purchase_date, h.id)::text AS riwayat
    FROM (SELECT id, TO_CHAR(purchase_date, 'YYYY-MM-DD') AS purchase_date, schedule_epoch, journal_group_id, deviation_days,
      TO_CHAR(predicted_date, 'YYYY-MM-DD') AS predicted_date
      FROM ${skema}.recurring_events WHERE recurring_id = ${bulat(id)} AND voided_at IS NULL) h`);
  return JSON.parse(baris?.riwayat ?? '[]');
}

function putarUlangRutin(data, riwayat, dasar, pembelianBaru = null) {
  const otomatis = data.prediction_mode === 'auto';
  let berikutnya = otomatis ? data.next_due_date : dasar.dasarJatuhTempo;
  let terakhir = dasar.dasarTerakhir;
  let bayarTerakhir = dasar.bayarTerakhir ?? null;
  let hasil = otomatis ? perkiraanWMA([]) : null;
  let detail = null;
  const slot = [];
  const jadwal = { frequency: data.frequency, interval: Number(data.interval),
    target_day: data.target_day == null ? null : Number(data.target_day) };
  const awal = !otomatis && dasar.acaraAwal
    ? riwayat.find(a => a.journal_group_id === dasar.acaraAwal.grup) : null;
  // Pembayaran asal menetapkan siklus pertama, termasuk bila pembayaran lain dicatat mundur.
  const urutan = awal ? [awal, ...riwayat.filter(a => a !== awal)] : riwayat;
  for (const acara of urutan) {
    const tanggal = acara.purchase_date;
    const prediksi = otomatis ? hasil.tanggalBerikutnya : berikutnya;
    let status = 'lunas';
    let selisih = prediksi ? selisihHari(prediksi, tanggal) : null;
    if (!otomatis && acara.schedule_epoch !== dasar.epoch) {
      if (terakhir == null || tanggal >= terakhir) {
        terakhir = tanggal;
        bayarTerakhir = { tanggal, selisih: acara.deviation_days ?? null };
      }
      continue;
    }
    if (otomatis) {
      hasil = terapkanPembelian(slot, tanggal, hasil.status === 'siap' ? hasil : null);
      slot.push(tanggal);
      if (slot.length > SLOT_BELAJAR) slot.shift();
      if (hasil.tanggalBerikutnya && !tanggalSimpanRutinValid(hasil.tanggalBerikutnya)) {
        throw new GalatRutin('Perkiraan di luar rentang kalender.');
      }
    } else {
      if (!tanggalSimpanRutinValid(berikutnya)) throw new GalatRutin('Tanggal jatuh tempo rutin tidak sah.');
      const bayar = dasar.acaraAwal && acara.journal_group_id === dasar.acaraAwal.grup
        ? { status: 'lunas', berikutnya: dasar.acaraAwal.jatuhTempoBerikutnya }
        : acara.journal_group_id?.startsWith(AWAL_GRUP_RUTIN)
          ? { status: 'lunas', berikutnya: jadwalBerikutnya(berikutnya, jadwal) }
          : acara.predicted_date === null ? { status: 'siklus-sudah-lunas' }
            : terapkanBayarTetap(berikutnya, tanggal, jadwal);
      status = bayar.status;
      if (status === 'lunas') berikutnya = bayar.berikutnya;
      if (!tanggalSimpanRutinValid(berikutnya)) throw new GalatRutin('Jadwal berikutnya di luar rentang kalender.');
    }
    if (status !== 'di-luar-batas' && (terakhir == null || tanggal >= terakhir)) {
      terakhir = tanggal;
      bayarTerakhir = { tanggal, selisih: status === 'lunas' ? selisih : null };
    }
    if (acara === pembelianBaru) detail = { prediksi: status === 'lunas' ? prediksi : null, hasil, status,
      selisih: status === 'lunas' ? selisih : null };
  }
  return { berikutnya, terakhir, hasil, detail, bayarTerakhir };
}

async function rencanaBayarNama(env, skema, nama, tanggal, diminta = null, acaraLama = null) {
  if (!normalisasiNama(nama)) return { alasan: diminta ? 'keterangan-berbeda' : null };
  const namaSQL = sqlNamaRutin(teks(nama));
  const [baris] = await jalankanSQL(env, `SELECT ROW_TO_JSON(r)::text AS lama FROM ${skema}.recurring r
    WHERE r.is_active = 1 AND r.deleted_at IS NULL AND (r.match_key = ${namaSQL}
      ${diminta ? `OR (r.id = ${bulat(diminta)} AND r.match_key IS NULL AND ${sqlNamaRutin('r.name')} = ${namaSQL})` : ''})
    ORDER BY (r.match_key IS NOT NULL) DESC LIMIT 1`);
  if (!baris) return { alasan: diminta ? 'keterangan-berbeda' : null };
  const data = JSON.parse(baris.lama);
  if (!tanggalDalamTautan(tanggal, data.match_since ?? null)) return { alasan: 'sebelum-tanggal-hubung' };
  const semua = await riwayatBayarRutin(env, skema, data.id);
  const riwayat = semua.filter(a => Number(a.id) !== Number(acaraLama?.id));
  const rutin = { ...baris, data };
  const dasar = dasarBayarRutin(data, semua.length > 0);
  const kini = putarUlangRutin(data, riwayat, dasar);
  const jatuhTempo = kini.hasil ? kini.hasil.tanggalBerikutnya : kini.berikutnya;
  if (jatuhTempo && selisihHari(jatuhTempo, tanggal) > 45) return { alasan: 'di-luar-batas' };
  const acara = { purchase_date: tanggal, schedule_epoch: dasar.epoch, id: acaraLama?.id ?? Infinity };
  if (!kini.hasil && jatuhTempo) {
    const jadwal = { frequency: data.frequency, interval: Number(data.interval),
      target_day: data.target_day == null ? null : Number(data.target_day) };
    if (terapkanBayarTetap(jatuhTempo, tanggal, jadwal).status === 'siklus-sudah-lunas') acara.predicted_date = null;
  }
  const hitung = putarUlangRutin(data, susunRiwayatRutin(riwayat, acara), dasar, acara);
  if (hitung.detail.status === 'di-luar-batas') return { alasan: 'di-luar-batas' };
  return { pembayaran: { rutin, dasar, hitung }, alasan: null };
}

function ringkasBayarNama(p) {
  const { data } = p.rutin;
  return { id: Number(data.id), nama: data.name, status: p.hitung.hasil?.status ?? p.hitung.detail.status,
    berikutnya: p.hitung.hasil ? p.hitung.hasil.tanggalBerikutnya : p.hitung.berikutnya,
    selisihHari: p.hitung.detail.selisih };
}

function dasarBayarRutin(data, sudahAdaRiwayat) {
  return data.payment_state ?? { epoch: crypto.randomUUID(), dasarJatuhTempo: data.next_due_date,
    dasarTerakhir: sudahAdaRiwayat ? null : data.last_paid_date, bayarTerakhir: null };
}

function susunRiwayatRutin(riwayat, acara) {
  return [...riwayat, acara].sort((a, b) => a.purchase_date.localeCompare(b.purchase_date) || Number(a.id) - Number(b.id));
}

async function aksiRutinBayar(env, skema, isi) {
  const rutin = await ambilRutinAktif(env, skema, isi);
  const { data } = rutin;
  const tanggal = isi.tanggal;
  if (!tanggalSimpanRutinValid(tanggal)) throw new GalatRutin('Tanggal bayar harus tanggal yang sah (YYYY-MM-DD).');
  if (!Array.isArray(isi.baris) || isi.baris.length < 1 || isi.baris.length > 3 ||
      isi.baris.some(b => !b || typeof b !== 'object' || Array.isArray(b))) {
    throw new GalatRutin('Isi 1–3 baris jurnal untuk pembayaran rutin.');
  }
  const qty = idRutinValid(isi.qty ?? Number(data.qty ?? 1), 'Kuantitas');
  const riwayat = await riwayatBayarRutin(env, skema, data.id);
  const dasar = dasarBayarRutin(data, riwayat.length > 0);
  const jatuhTempo = data.prediction_mode === 'auto'
    ? putarUlangRutin(data, riwayat, dasar).hasil.tanggalBerikutnya : data.next_due_date;
  if (jatuhTempo && Math.abs(selisihHari(jatuhTempo, tanggal)) > 45) {
    throw new GalatRutin(`Tanggal ${tanggal} terlalu jauh dari jatuh tempo ${jatuhTempo} (maks. 45 hari).`);
  }
  const acara = { purchase_date: tanggal, schedule_epoch: dasar.epoch, id: Infinity, journal_group_id: AWAL_GRUP_RUTIN };
  const hitung = putarUlangRutin(data, susunRiwayatRutin(riwayat, acara), dasar, acara);
  // Seperti Catat, hanya simpan baris yang sudah dikonfirmasi, termasuk koreksi pajak.
  return aksiCatat(env, skema, isi, { rutin, dasar, hitung, qty });
}

function nilaiJadwalBayar(data, dasar, hitung) {
  const state = { ...dasar, versi: crypto.randomUUID(), pembayaranTerakhir: hitung.bayarTerakhir, perkiraan: hitung.hasil };
  return {
    next_due_date: teks(hitung.berikutnya), last_paid_date: teks(hitung.terakhir),
    next_order_date: teks(hitung.hasil ? hitung.hasil.tanggalBerikutnya : data.next_order_date),
    payment_state: `${teks(JSON.stringify(state))}::jsonb`,
  };
}

/** Kunci optimistis: bila rutin berubah, CTE penulisan lain tidak mendapat baris. */
function mutasiJadwalBayar(skema, rutin, dasar, hitung, syarat = 'TRUE') {
  const nilai = nilaiJadwalBayar(rutin.data, dasar, hitung);
  return `UPDATE ${skema}.recurring r SET ${Object.entries(nilai).map(([k, v]) => `${k} = ${v}`).join(', ')}
    WHERE r.id = ${bulat(rutin.data.id)} AND TO_JSONB(r) = ${teks(rutin.lama)}::jsonb AND (${syarat}) RETURNING r.*`;
}

function auditPerubahanRutin(skema, rutin, sekarang, sumber = 'perubahan') {
  return `${targetAudit(skema)} SELECT 'hp', 'UPDATE', 'recurring', id,
    ${teks(rutin.lama)}, ROW_TO_JSON(${sumber})::text, ${teks(sekarang)} FROM ${sumber}`;
}

function kolomPembelian(pembayaran, tanggal, recurringId) {
  const { prediksi, hasil, selisih } = pembayaran.hitung.detail;
  return {
    recurring_id: recurringId, purchase_date: `${teks(tanggal)}::date`,
    predicted_date: `${teks(prediksi)}::date`, deviation_days: selisih == null ? 'NULL::integer' : bulat(selisih),
    recalculated: hasil?.keputusan === 'hitung-ulang' ? '1' : '0',
    interval_days: hasil?.jarakHari == null ? 'NULL::integer' : bulat(hasil.jarakHari),
    schedule_epoch: teks(pembayaran.dasar.epoch),
  };
}

function sisipPembelian(skema, pembayaran, audit, sekarang) {
  const nilai = { ...kolomPembelian(pembayaran, audit.tanggal, 'perubahan.id'), transaction_id: 'MIN(jurnal.id)',
    journal_group_id: teks(audit.grup), created_at: teks(sekarang) };
  return `INSERT INTO ${skema}.recurring_events (${Object.keys(nilai).join(', ')})
    SELECT ${Object.values(nilai).join(', ')} FROM perubahan CROSS JOIN jurnal GROUP BY perubahan.id RETURNING *`;
}

function auditPembelian(skema, aksi, lama, sekarang) {
  return `${targetAudit(skema)} SELECT 'hp', ${teks(aksi)}, 'recurring_events', id,
    ${teks(lama)}, ROW_TO_JSON(pembelian)::text, ${teks(sekarang)} FROM pembelian`;
}

async function simpanRutinDariTransaksi(env, skema, sumber, nilai, jadwal) {
  const { id, baris, tanggal } = sumber;
  const grup = `${AWAL_GRUP_RUTIN}${crypto.randomUUID()}`;
  const sekarang = waktuSekarang();
  const tetap = jadwal.prediction_mode === 'fixed';
  if (tetap && jadwal.next_due_date <= tanggal) throw new GalatRutin('Jatuh tempo berikutnya harus setelah tanggal transaksi.');
  const data = { ...jadwal, last_paid_date: null };
  const dasar = dasarBayarRutin(data, false);
  if (tetap) {
    // Tanggal pilihan adalah jatuh tempo *berikutnya*, bukan siklus yang dibayar transaksi ini.
    dasar.dasarJatuhTempo = tanggal;
    dasar.acaraAwal = { grup, jatuhTempoBerikutnya: jadwal.next_due_date };
  }
  const acara = { purchase_date: tanggal, schedule_epoch: dasar.epoch, journal_group_id: grup };
  const hitung = putarUlangRutin(data, [acara], dasar, acara);
  const kolom = { ...nilai, ...nilaiJadwalBayar(data, dasar, hitung), created_at: teks(sekarang) };
  const notes = baris[0].notes ? teks(baris[0].notes) : null;
  const awal = baris.map(b => `(${teks(b.lama)}::jsonb)`).join(', ');

  // Kunci seluruh grup dengan urutan tetap. Semua penulisan bergantung pada kecocokan seluruh snapshot.
  let hasil;
  try {
    [hasil] = await jalankanSQL(env, `WITH awal(data) AS (VALUES ${awal}),
      terkunci AS MATERIALIZED (SELECT t.* FROM ${skema}.transactions t
        WHERE ${syaratGrupTransaksi('t', notes, id)} ORDER BY t.id FOR UPDATE),
      siap AS (SELECT 1 WHERE (SELECT COUNT(*) FROM terkunci) = ${bulat(baris.length)}
        AND NOT EXISTS (SELECT 1 FROM terkunci t LEFT JOIN awal a ON (a.data->>'id')::bigint = t.id
          WHERE TO_JSONB(t) IS DISTINCT FROM a.data)
        AND NOT EXISTS (SELECT 1 FROM ${skema}.recurring_events e WHERE e.voided_at IS NULL
          AND (e.journal_group_id = ${notes ?? 'NULL'} OR e.transaction_id IN (SELECT id FROM terkunci)))),
      perubahan AS (INSERT INTO ${skema}.recurring (${Object.keys(kolom).join(', ')})
        SELECT ${Object.values(kolom).join(', ')} FROM siap RETURNING *),
      jurnal AS (UPDATE ${skema}.transactions t SET notes = ${teks(grup)}, updated_at = ${teks(sekarang)}, updated_by = 'hp'
        FROM terkunci l CROSS JOIN perubahan WHERE t.id = l.id AND t.notes IS NOT DISTINCT FROM l.notes RETURNING t.*),
      pembelian AS (${sisipPembelian(skema, { dasar, hitung }, { tanggal, grup }, sekarang)}),
      audit_jurnal AS (${targetAudit(skema)} SELECT 'hp', 'UPDATE', 'transactions', jurnal.id,
        ROW_TO_JSON(l)::text, ROW_TO_JSON(jurnal)::text, ${teks(sekarang)} FROM jurnal JOIN terkunci l USING (id)),
      audit_beli AS (${auditPembelian(skema, 'CREATE', null, sekarang)}),
      audit_rutin AS (${targetAudit(skema)} SELECT 'hp', 'CREATE', 'recurring', id,
        NULL, ROW_TO_JSON(perubahan)::text, ${teks(sekarang)} FROM perubahan)
      SELECT ROW_TO_JSON(perubahan)::text AS rutin FROM perubahan JOIN pembelian ON pembelian.recurring_id = perubahan.id`);
  } catch (e) {
    if (e instanceof GalatSQL && ['40001', '40P01'].includes(e.code)) throw transaksiRutinBerubah();
    throw e;
  }
  if (!hasil) throw transaksiRutinBerubah();
  const rutin = JSON.parse(hasil.rutin);
  return balas({ ok: true, id: rutin.id, rutin });
}

async function simpanBayarRutin(env, skema, pembayaran, transaksi, kolom, nilai, audit, sekarang) {
  const { rutin, dasar, hitung } = pembayaran;
  const baris = await jalankanSQL(env, `WITH perubahan AS (${mutasiJadwalBayar(skema, rutin, dasar, hitung)}),
    jurnal AS (${transaksi} SELECT ${kolom.split(', ').map(k => `v.${k}`).join(', ')}
      FROM perubahan CROSS JOIN (VALUES ${nilai.map((b, i) => `(${i}, ${b.slice(1)}`).join(', ')}) AS v(urutan, ${kolom})
      ORDER BY v.urutan RETURNING id),
    pembelian AS (${sisipPembelian(skema, pembayaran, audit, sekarang)}),
    audit_jurnal AS (${targetAudit(skema)} SELECT 'hp', 'CREATE', 'transactions', transaction_id, NULL,
      ${teks(JSON.stringify(audit))}, ${teks(sekarang)} FROM pembelian),
    audit_beli AS (${auditPembelian(skema, 'CREATE', null, sekarang)}),
    audit_rutin AS (${auditPerubahanRutin(skema, rutin, sekarang)})
    SELECT id FROM jurnal ORDER BY id`);
  if (!baris.length) throw new GalatRutin('Rutin baru saja berubah. Muat ulang lalu coba lagi.', 409);
  return baris.map(b => Number(b.id));
}

async function ubahPembayaranJikaRutin(env, skema, isi, pulihkan) {
  const id = isi.grup ? null : Number(isi.id);
  const grup = isi.grup ? String(isi.grup) : Number.isSafeInteger(id)
    ? (await ambilTransaksi(env, skema, id))?.notes : null;
  if (typeof grup !== 'string') return null;
  const sumber = await ambilAcaraRutin(env, skema, grup);
  if (!sumber) {
    if (grup.startsWith(AWAL_GRUP_RUTIN)) throw new GalatRutin('Pembelian rutin tidak ditemukan.', 404);
    return null;
  }
  return aksiTulisRutin(env, skema, isi, () => ubahPembayaranRutin(env, skema, grup, pulihkan, id, sumber));
}

async function ambilAcaraRutin(env, skema, grup) {
  const [sumber] = await jalankanSQL(env, `SELECT ROW_TO_JSON(e)::text AS lama FROM ${skema}.recurring_events e
    WHERE e.journal_group_id = ${teks(grup)}`);
  return sumber;
}

async function cocokUlangPembayaran(env, skema, sumber, lama, tanggal, nama, ubahJurnal, sekarang) {
  const acara = JSON.parse(sumber.lama);
  const { pembayaran: baru, alasan } = await rencanaBayarNama(env, skema, nama, tanggal, null, acara);
  const jadwal = baru ? [baru] : [];
  if (Number(baru?.rutin.data.id) !== Number(acara.recurring_id)) {
    const rutin = await ambilRutin(env, skema, acara.recurring_id);
    const dasar = dasarBayarRutin(rutin.data, true);
    const riwayat = (await riwayatBayarRutin(env, skema, acara.recurring_id)).filter(h => Number(h.id) !== Number(acara.id));
    jadwal.push({ rutin, dasar, hitung: putarUlangRutin(rutin.data, riwayat, dasar) });
  }
  const kolom = baru ? { ...kolomPembelian(baru, tanggal, bulat(baru.rutin.data.id)), transaction_id: bulat(lama.id) } :
    { voided_at: teks(sekarang), journal_group_id: 'NULL' };
  const cekJurnal = `t.id = ${bulat(lama.id)} AND t.deleted_at IS NULL AND t.date = ${teks(lama.date)}
    AND t.description = ${teks(lama.description)} AND t.notes = ${teks(lama.notes)}
    AND t.updated_at IS NOT DISTINCT FROM ${teks(lama.updated_at)}`;
  const kunci = `SELECT r.id FROM ${skema}.recurring r WHERE ${jadwal.map(p =>
    `(r.id = ${bulat(p.rutin.data.id)} AND TO_JSONB(r) = ${teks(p.rutin.lama)}::jsonb)`).join(' OR ')} ORDER BY r.id FOR UPDATE`;
  const ubahRutin = jadwal.flatMap((p, i) => [
    `perubahan${i} AS (${mutasiJadwalBayar(skema, p.rutin, p.dasar, p.hitung, 'EXISTS (SELECT 1 FROM siap)')})`,
    `audit_rutin${i} AS (${auditPerubahanRutin(skema, p.rutin, sekarang, `perubahan${i}`)})`,
  ]);
  const semua = jadwal.map((_, i) => `EXISTS (SELECT 1 FROM perubahan${i})`).join(' AND ');
  const baris = await jalankanSQL(env, `WITH terkunci AS MATERIALIZED (${kunci}),
    siap AS (SELECT 1 WHERE (SELECT COUNT(*) FROM terkunci) = ${bulat(jadwal.length)}
      AND EXISTS (SELECT 1 FROM ${skema}.recurring_events e WHERE e.id = ${bulat(acara.id)} AND TO_JSONB(e) = ${teks(sumber.lama)}::jsonb)
      AND EXISTS (SELECT 1 FROM ${skema}.transactions t WHERE ${cekJurnal} FOR UPDATE)),
    ${ubahRutin.join(',\n    ')},
    pembelian AS (UPDATE ${skema}.recurring_events e SET ${Object.entries(kolom).map(([k,v]) => `${k} = ${v}`).join(', ')}
      WHERE e.id = ${bulat(acara.id)} AND ${semua} RETURNING e.*),
    jurnal AS (${ubahJurnal} AND EXISTS (SELECT 1 FROM pembelian) RETURNING *),
    audit_beli AS (${auditPembelian(skema, 'UPDATE', sumber.lama, sekarang)}),
    audit_jurnal AS (${targetAudit(skema)} SELECT 'hp', 'UPDATE', 'transactions', id,
      ${teks(JSON.stringify(lama))}, ROW_TO_JSON(jurnal)::text, ${teks(sekarang)} FROM jurnal)
    SELECT id FROM jurnal`);
  if (!baris.length) throw new GalatRutin('Transaksi atau rutin baru saja berubah. Muat ulang lalu coba lagi.', 409);
  return { rutin: baru ? ringkasBayarNama(baru) : null, alasanRutin: baru ? null : alasan ?? 'keterangan-berbeda' };
}

async function ubahPembayaranRutin(env, skema, grup, pulihkan, id, sumber) {
  const acara = JSON.parse(sumber.lama);
  if (Boolean(acara.voided_at) !== pulihkan) {
    throw new GalatRutin(pulihkan ? 'Pembayaran rutin tidak sedang dibatalkan.' : 'Pembayaran rutin sudah dibatalkan.');
  }
  const rutin = await ambilRutin(env, skema, acara.recurring_id);
  const dasar = dasarBayarRutin(rutin.data, true);
  let riwayat = (await riwayatBayarRutin(env, skema, acara.recurring_id)).filter(h => h.id !== acara.id);
  if (pulihkan) riwayat = susunRiwayatRutin(riwayat, acara);
  const hitung = putarUlangRutin(rutin.data, riwayat, dasar);
  const sekarang = waktuSekarang();
  const aksi = pulihkan ? 'RESTORE' : 'DELETE';
  const dihapus = pulihkan ? 'NULL' : teks(sekarang);
  const syarat = `EXISTS (SELECT 1 FROM ${skema}.recurring_events e WHERE e.id = ${bulat(acara.id)} AND TO_JSONB(e) = ${teks(sumber.lama)}::jsonb)
    AND EXISTS (SELECT 1 FROM ${skema}.transactions t WHERE t.notes = ${teks(grup)})`;
  const baris = await jalankanSQL(env, `WITH perubahan AS (${mutasiJadwalBayar(skema, rutin, dasar, hitung, syarat)}),
    pembelian AS (UPDATE ${skema}.recurring_events e SET voided_at = ${dihapus} FROM perubahan
      WHERE e.id = ${bulat(acara.id)} RETURNING e.*),
    jurnal AS (UPDATE ${skema}.transactions t SET deleted_at = ${dihapus}, deleted_by = ${pulihkan ? 'NULL' : "'hp'"}
      FROM pembelian WHERE t.notes = pembelian.journal_group_id RETURNING t.*),
    audit_jurnal AS (${targetAudit(skema)} SELECT 'hp', ${teks(aksi)}, 'transactions', jurnal.id,
      ROW_TO_JSON(lama)::text, ROW_TO_JSON(jurnal)::text, ${teks(sekarang)}
      FROM jurnal JOIN ${skema}.transactions lama USING (id)),
    audit_beli AS (${targetAudit(skema)} SELECT 'hp', ${teks(aksi)}, 'recurring_events', id,
      ${teks(sumber.lama)}, ROW_TO_JSON(pembelian)::text, ${teks(sekarang)} FROM pembelian),
    audit_rutin AS (${auditPerubahanRutin(skema, rutin, sekarang)})
    SELECT id FROM jurnal ORDER BY id`);
  if (!baris.length) throw new GalatRutin('Pembayaran rutin baru saja berubah. Muat ulang lalu coba lagi.', 409);
  const ids = baris.map(b => Number(b.id));
  return balas({ ok: true, grup, id: id ?? ids, [pulihkan ? 'dipulihkan' : 'dibatalkan']: id === null ? ids.length : true });
}

/** SQL memakai WMA yang sama untuk menghitung lencana lintas halaman tanpa mengirim semua riwayat. */
async function aksiRutin(env, skema, isi) {
  const nomor = isi.halaman === undefined ? 1 : isi.halaman;
  const batas = isi.batas === undefined ? 50 : isi.batas;
  if (!Number.isSafeInteger(nomor) || nomor < 1 || nomor > 10000
    || !Number.isSafeInteger(batas) || batas < 1 || batas > 100) {
    return balas({ ok: false, error: 'Halaman harus 1–10000 dan batas harus 1–100.' }, 400);
  }
  const hariIni = waktuSekarang().slice(0, 10); // Asia/Jakarta (WIB)
  const offset = (nomor - 1) * batas;
  const baris = await jalankanSQL(env, `
    WITH aktif AS (
      SELECT id, prediction_mode, next_due_date, remind_before_days, payment_state
      FROM ${skema}.recurring WHERE is_active = 1 AND deleted_at IS NULL
    ), tetap AS (
      SELECT id, next_due_date,
        CASE WHEN next_due_date ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
          AND LEFT(next_due_date, 4) <> '0000'
          THEN MAKE_DATE(LEFT(next_due_date, 4)::int, SUBSTRING(next_due_date, 6, 2)::int, 1)
            + (RIGHT(next_due_date, 2)::int - 1)
        END AS tanggal
      FROM aktif WHERE prediction_mode IS DISTINCT FROM 'auto'
    ), riwayat AS (
      SELECT a.id, h.* FROM aktif a
      CROSS JOIN LATERAL (
        SELECT id AS event_id, purchase_date, interval_days,
          purchase_date - LAG(purchase_date) OVER (ORDER BY purchase_date, id) AS jarak
        FROM (
          SELECT id, purchase_date, interval_days FROM ${skema}.recurring_events
          WHERE recurring_id = a.id AND voided_at IS NULL
          ORDER BY purchase_date DESC, id DESC LIMIT ${bulat(SLOT_BELAJAR)}
        ) slot
      ) h
      WHERE a.prediction_mode = 'auto'
    ), jarak_valid AS (
      SELECT id, jarak, ROW_NUMBER() OVER (PARTITION BY id ORDER BY purchase_date, event_id) AS bobot
      FROM riwayat WHERE jarak > 0 AND jarak < 365
    ), wma AS (
      SELECT id, ROUND(SUM(jarak * bobot)::numeric / SUM(bobot))::int AS hari
      FROM jarak_valid GROUP BY id
    ), slot_rutin AS (
      SELECT id, JSON_AGG(TO_CHAR(purchase_date, 'YYYY-MM-DD') ORDER BY purchase_date, event_id) AS tanggal,
        COUNT(*) AS pembelian, MAX(purchase_date) AS beli_terakhir,
        (ARRAY_AGG(interval_days ORDER BY purchase_date DESC, event_id DESC))[1] AS jarak_tersimpan
      FROM riwayat GROUP BY id
    ), kandidat AS (
      SELECT a.id, a.remind_before_days, s.tanggal, s.jarak_tersimpan,
        CASE WHEN a.prediction_mode = 'auto' THEN
          CASE WHEN jsonb_typeof(a.payment_state -> 'perkiraan') = 'object' THEN (a.payment_state #>> '{perkiraan,tanggalBerikutnya}')::date
            WHEN s.pembelian >= ${bulat(MIN_PEMBELIAN)} THEN s.beli_terakhir + COALESCE(s.jarak_tersimpan, w.hari) END
        WHEN TO_CHAR(t.tanggal, 'YYYY-MM-DD') = t.next_due_date THEN t.tanggal
        END AS jatuh_tempo
      FROM aktif a LEFT JOIN slot_rutin s USING (id) LEFT JOIN wma w USING (id)
      LEFT JOIN tetap t USING (id)
    ), ringkas AS (
      SELECT COUNT(*) AS total, COUNT(*) FILTER (
        WHERE jatuh_tempo - ${teks(hariIni)}::date <= GREATEST(COALESCE(remind_before_days, 0), 0)
      ) AS jumlah_alarm FROM kandidat
    ), halaman AS (
      SELECT id, tanggal, jarak_tersimpan FROM kandidat ORDER BY id LIMIT ${bulat(batas)} OFFSET ${bulat(offset)}
    )
    SELECT ringkas.total, ringkas.jumlah_alarm, halaman.tanggal, halaman.jarak_tersimpan, ROW_TO_JSON(r) AS rutin, j.type AS arah
    FROM ringkas LEFT JOIN halaman ON true LEFT JOIN ${skema}.recurring r ON r.id = halaman.id
    LEFT JOIN ${skema}.journals j ON j.id = r.journal_id
    ORDER BY halaman.id`);

  const bacaJSON = (nilai) => typeof nilai === 'string' ? JSON.parse(nilai) : nilai;
  const item = baris.flatMap((x) => {
    const rutin = bacaJSON(x.rutin);
    if (rutin == null) return [];
    const riwayat = bacaJSON(x.tanggal) ?? [];
    let perkiraan = rutin.prediction_mode === 'auto' ? perkiraanWMA(riwayat) : null;
    // Jika hasil toleransi sudah disimpan pada pembelian terbaru, pertahankan intervalnya.
    const jarakHari = Number(x.jarak_tersimpan);
    if (perkiraan && perkiraan.status !== 'belajar' && jarakValid(jarakHari)) {
      perkiraan = { status: 'siap', jarakHari, tanggalBerikutnya: tambahHari(riwayat.at(-1), jarakHari) };
    }
    const { payment_state: state, ...publik } = rutin;
    if (perkiraan && state?.perkiraan) {
      const { status, tanggalBerikutnya, jarakHari } = state.perkiraan;
      perkiraan = status === 'siap' ? { status, tanggalBerikutnya, jarakHari }
        : status === 'belajar' ? perkiraanWMA(riwayat) : { status, tanggalBerikutnya: null };
    }
    const kandidat = perkiraan ? perkiraan.tanggalBerikutnya : rutin.next_due_date;
    const tanggal = bacaTanggalRutin(kandidat) ? kandidat : null;
    return [{
      ...publik, arah: x.arah, tanggal, pembayaranTerakhir: state?.pembayaranTerakhir ?? null,
      status: statusAlarm(hariIni, tanggal, rutin.remind_before_days),
      sisaHari: tanggal === null ? null : selisihHari(hariIni, tanggal), perkiraan,
      keterangan: perkiraan?.status === 'belajar'
        ? `Sedang belajar (${perkiraan.jumlahPembelian}/${perkiraan.minimumPembelian})` : null,
    }];
  });
  const total = Number(baris[0]?.total ?? 0);
  return balas({
    ok: true, item, jumlahAlarm: Number(baris[0]?.jumlah_alarm ?? 0),
    halaman: { nomor, batas, total, berikutnya: offset + batas < total ? nomor + 1 : null },
  });
}
