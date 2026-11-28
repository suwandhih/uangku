/* Sisipan layar cloud Rutin. Penanda memungkinkan pembaruan tanpa menulis ulang layar lain. */
const { FORM_RUTIN, GAYA_FORM_RUTIN, SKRIP_FORM_RUTIN } = require('./form-rutin.cjs');

function sisipRutin(html) {
  let hasil = html.replace(/<!-- mulai:cloud-rutin -->[\s\S]*?<!-- akhir:cloud-rutin -->|\/\* mulai:cloud-rutin \*\/[\s\S]*?\/\* akhir:cloud-rutin \*\//g, '');
  function sebelum(penanda, tambahan, markup = false) {
    const [pertama, kedua] = hasil.matchAll(typeof penanda === 'string'
      ? new RegExp(penanda.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : penanda);
    if (!pertama || kedua) {
      throw new Error('Penanda Rutin hilang atau ganda: ' + penanda);
    }
    const awal = markup ? '<!-- mulai:cloud-rutin -->' : '/* mulai:cloud-rutin */';
    const akhir = markup ? '<!-- akhir:cloud-rutin -->' : '/* akhir:cloud-rutin */';
    const posisi = pertama.index;
    const isi = hasil.includes('\r\n') ? tambahan.replace(/\n/g, '\r\n') : tambahan;
    hasil = hasil.slice(0, posisi) + awal + isi + akhir + hasil.slice(posisi);
  }

  // Kedua jalur bangun memakai sisipan yang sama untuk kepala dan baris Transaksi.
  sebelum(/(?<=id="btnHapus" hidden title="Hapus transaksi" disabled>✕<\/button>)(?=\r?\n)/g, `
  <button type="button" id="btnRutin" hidden title="Jadikan rutin" aria-label="Jadikan rutin" disabled>🔁</button>`, true);
  sebelum(/^#btnEdit,#btnHapus\{/gm, '#btnRutin,');
  sebelum(/^#btnEdit\.siap,#btnHapus\.siap\{/gm, '#btnRutin.siap,');
  sebelum(/^#btnEdit:disabled,#btnHapus:disabled\{/gm, '#btnRutin:disabled,');
  sebelum(/^html\.dark #btnEdit,html\.dark #btnHapus\{/gm, 'html.dark #btnRutin,');
  sebelum(/^html\.dark #btnEdit\.siap,html\.dark #btnHapus\.siap\{/gm, 'html.dark #btnRutin.siap,');
  sebelum("  document.getElementById('btnHapus').hidden = (nama !== 'tx');", `
  document.getElementById('btnRutin').hidden = (nama !== 'tx');
`);
  sebelum("  document.getElementById('btnHapus').title = t('Hapus transaksi');", `
  var tombolRutin = document.getElementById('btnRutin');
  tombolRutin.title = t('Jadikan rutin');
  tombolRutin.setAttribute('aria-label', tombolRutin.title);
`);
  sebelum(/(?<=  d\.classList\.toggle\('siap', ada\);)(?=\r?\n\})/g, `
  var terpilih = barisTerpanggil();
  var rutin = pembayaranRutin(terpilih);
  var bisa = bolehJadikanRutin(terpilih);
  var tombol = document.getElementById('btnRutin');
  tombol.disabled = !bisa;
  tombol.classList.toggle('siap', bisa);
  if (rutin) {
    e.disabled = true;
    e.classList.remove('siap');
  }
`);
  sebelum("      (x.pasangan ? ' <span class=\"bd\">⇄</span>' : '') +", `
      (pembayaranRutin(x) ? ' <span class="bd">🔁 ' + esc(t('Pembayaran rutin')) + '</span>' : '') +
`);
  sebelum('  <button data-tab="set"', `
  <button type="button" data-tab="rutin"><span class="ti rutin-ikon" aria-hidden="true">🔁<span id="rutinBadge" hidden></span></span><span id="tbRutin">Rutin</span></button>
`, true);
  sebelum('<nav class="tabs" id="tabs" hidden>', `
<main class="body" id="pgRutin" aria-label="Rutin" hidden>
${FORM_RUTIN}
  <div id="rutinIsi"></div>
</main>
`, true);
  sebelum('</head>', `
<style>
.tabs .rutin-ikon{position:relative}
#rutinBadge:not([hidden]){position:absolute;inset-block-start:-5px;inset-inline-start:75%;display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:99px;background:var(--danger);color:var(--bg);font-family:inherit;font-size:11px;font-weight:700;line-height:1}
#pgRutin h2{margin:16px 0 8px;font-size:1rem;line-height:1.4}
.rutin-daftar{list-style:none;padding:0;margin:0}
.rutin-item{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px;padding:12px;overflow-wrap:anywhere}
.rutin-rinci{flex:1 0 100%;color:var(--text2);font-size:.83rem;line-height:1.5}
.rutin-kosong{margin:0;color:var(--text2);font-size:.83rem}
.rutin-halaman{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:16px 0}
#pgRutin .btn-kecil{min-height:44px}
${GAYA_FORM_RUTIN}
</style>
`, true);
  sebelum("  'Bahasa':'Language','Daftar Istilah':'Glossary','Tentang':'About',", `
  'Rutin':'Recurring','Perlu Diproses':'Needs attention','Pengingat':'Reminders','Akan Datang':'Upcoming',
  'Sedang belajar':'Learning','Tetap':'Fixed','Tidak menentu':'Variable','hari lagi':'days left',
  'hari lewat':'days overdue','Hari ini':'Today','Alarm':'Reminder','Tanpa alarm':'No reminder',
  'Tanggal belum tersedia':'No date yet','Perkiraan lama':'Previous estimate',
  'Memuat rutin…':'Loading recurring items…','Rutin tidak bisa dimuat.':'Could not load recurring items.',
  'Coba lagi':'Try again','Belum ada rutin aktif.':'No active recurring items.',
  'Fitur Rutin belum aktif di server':'Recurring items are not enabled on this server',
  'Tidak ada di halaman ini.':'None on this page.','Halaman':'Page','Sebelumnya':'Previous','Berikutnya':'Next',
  'alarm aktif':'active reminders',
  'Jadikan rutin':'Make recurring','Pembayaran rutin':'Recurring payment',
  'Rutin dari Transaksi':'Recurring from Transaction','Tambah Rutin':'Add Recurring',
  'Jatuh tempo berikutnya':'Next due date','Rutin tersimpan.':'Recurring item saved.',
  'Tanggal target':'Target day','Bulanan':'Monthly','Tanpa':'None',
  'Frekuensi':'Frequency','Harian':'Daily','Mingguan':'Weekly','Tahunan':'Yearly',
  'Memuat transaksi…':'Loading transaction…','Isian rutin tidak bisa dimuat.':'Could not load the recurring form.',
  'Transaksi tanggal {tanggal} dicatat sebagai pembayaran pertama; setelah itu koreksi lewat batalkan lalu catat kembali dari Rutin.':
    'The transaction dated {tanggal} counts as the first payment. To correct it later, cancel it and record it again from Recurring.',
  'Jatuh tempo sudah lewat. Rutin akan muncul di Perlu Diproses.':
    'This due date has passed. The recurring item will appear under Needs attention.',
  'Jika tanggal dikosongkan, jatuh tempo berikutnya dihitung dari tanggal transaksi dan jadwal di atas.':
    'If left blank, the next due date is calculated from the transaction date and the schedule above.',
  'Rutin tersimpan, tetapi daftar Transaksi belum dimuat ulang. Muat ulang aplikasi untuk memperbaruinya.':
    'Recurring item saved, but the transaction list could not be refreshed. Reload the app to update it.',
  'Transaksi tidak ditemukan.':'Transaction not found.',
  'Transaksi ini sudah menjadi pembayaran rutin.':'This transaction is already a recurring payment.',
  'Transaksi atau jurnal dalam grupnya sudah dibatalkan.':'The transaction or an entry in its group was canceled.',
  'Transaksi historis tidak bisa dijadikan rutin.':'Historical transactions cannot be made recurring.',
  'Grup transaksi berisi terlalu banyak baris jurnal untuk dijadikan rutin.':'This transaction group has too many entries to make recurring.',
  'Dua jurnal bukan pasangan dengan arah berlawanan dan fund berbeda.':'The entries do not form an opposite-direction pair with different funds.',
  'Jatuh tempo berikutnya harus setelah tanggal transaksi.':'The next due date must be after the transaction date.',
  'Transaksi ini sudah berubah atau sudah menjadi rutin. Muat ulang.':'This transaction has changed or is already recurring. Reload the app.',
`);
  sebelum("'pgRiwayat'].forEach(function (id) {", "'pgRutin',");
  sebelum("riwayat: 'pgRiwayat' };", "rutin: 'pgRutin', ");
  sebelum("nama === 'dash' ? 'dash' : (nama === 'tx'", "nama === 'rutin' ? 'rutin' : ");
  sebelum("(nama === 'sub' ? t(sub) : JUDUL[nama]()) +", "nama === 'rutin' ? t('Rutin') : ");
  sebelum("(layar === 'sub' ? t(subNama) : JUDUL[layar]()) +", "layar === 'rutin' ? t('Rutin') : ");
  sebelum("  document.getElementById('tbDash').textContent = t('Dashboard');", `
  document.getElementById('tbRutin').textContent = t('Rutin');
  document.getElementById('pgRutin').setAttribute('aria-label', t('Rutin'));
  document.getElementById('rutinTambah').textContent = t('Tambah Rutin');
  document.getElementById('rutinTutup').textContent = t('Batal');
  tampilAlarmRutin();
`);
  sebelum("  else if (layar === 'riwayat') gbrRiwayat();", `
  else if (layar === 'rutin') gbrRutin();
`);
  sebelum("  document.querySelector('.body:not([hidden])').scrollTop = 0;", `
  if (nama === 'rutin' && daftarRutin.didukung !== false) muatRutin(1);
`);
  // Sisipkan parameter juga saat membangun ulang dari halaman publik yang lebih lama.
  sebelum(/(?<=function muatDariServer\()(?=\) \{)/g, 'nomorRutin, rutinBaruId');
  sebelum('    BULAN = r.data;', `
    var bulanDipilih = Number.isSafeInteger(rutinBaruId) && B() ? B().kunci : null;
`);
  sebelum(/    gambarUlang\(\);(?=\r?\n    return true;)/g, `
    if (bulanDipilih) {
      var indeks = BULAN.findIndex(function (b) { return b.kunci === bulanDipilih; });
      if (indeks >= 0) idxBulan = indeks;
    }
    if (Number.isSafeInteger(rutinBaruId)) muatRutinBaru(rutinBaruId);
    else if (layar === 'rutin' || daftarRutin.didukung === true) {
      muatRutin(Number.isSafeInteger(nomorRutin) ? nomorRutin : 1);
    }
`);
  sebelum("var layar = 'dash';", BLOK_RUTIN + SKRIP_FORM_RUTIN);
  return hasil;
}

const BLOK_RUTIN = String.raw`
/* Worker menentukan tanggal, status, dan total alarm lintas halaman. */
var daftarRutin = { hasil: null, gagal: false, didukung: null, nomor: 1, versi: 0, alarm: 0 };
var RUTIN_BELUM_AKTIF = 'Fitur Rutin belum aktif di server';

function panggilRutin(aksi, isi) {
  if (daftarRutin.didukung === false) return Promise.reject(new Error(RUTIN_BELUM_AKTIF));
  return panggilServer(aksi, isi).catch(function (e) {
    if (e.message !== 'Perintah tidak dikenal') throw e;
    daftarRutin.didukung = false;
    daftarRutin.hasil = null;
    daftarRutin.alarm = 0;
    tampilAlarmRutin();
    if (layar === 'rutin') gbrRutin();
    throw new Error(RUTIN_BELUM_AKTIF);
  });
}
var BAGIAN_RUTIN = [
  { status: 'perlu', judul: 'Perlu Diproses', ikon: '🔴' },
  { status: 'pengingat', judul: 'Pengingat', ikon: '⏰' },
  { status: 'akan', judul: 'Akan Datang', ikon: '🟢' }
];

function pembayaranRutin(x) {
  return Boolean(x && typeof x.catatan === 'string' && x.catatan.startsWith('grup:rutin:'));
}

function bolehJadikanRutin(x) {
  return Boolean(layar === 'tx' && x && !pembayaranRutin(x) &&
    document.querySelector('#txDaftar tr[data-tx="' + x.id + '"]'));
}

function tampilAlarmRutin() {
  var lencana = document.getElementById('rutinBadge');
  var jumlah = daftarRutin.alarm;
  lencana.hidden = jumlah === 0;
  lencana.textContent = jumlah > 0 ? String(jumlah) : '';
  var tombol = lencana.closest('button');
  if (jumlah > 0) tombol.setAttribute('aria-label', t('Rutin') + ', ' + jumlah + ' ' + t('alarm aktif'));
  else tombol.removeAttribute('aria-label');
}

/* Dipanggil juga saat muatDariServer memuat ulang data sesudah jurnal berubah. */
function muatRutin(nomor) {
  if (daftarRutin.didukung === false) return Promise.resolve();
  var versi = ++daftarRutin.versi;
  daftarRutin.hasil = null;
  daftarRutin.gagal = false;
  daftarRutin.nomor = nomor;
  if (layar === 'rutin') gbrRutin();
  return panggilRutin('rutin', { halaman: nomor, batas: 50 }).then(function (r) {
    if (versi !== daftarRutin.versi || daftarRutin.didukung === false) return;
    var h = r.halaman;
    if (!Array.isArray(r.item) || !h || h.nomor !== nomor || !Number.isSafeInteger(h.batas) || h.batas < 1 ||
        !Number.isSafeInteger(h.total) || h.total < 0 || (h.berikutnya !== null && h.berikutnya !== nomor + 1) ||
        !Number.isSafeInteger(r.jumlahAlarm) || r.jumlahAlarm < 0) {
      throw new Error('Data rutin tidak sah');
    }
    if (nomor > 1 && (nomor - 1) * h.batas >= h.total) return muatRutin(1);
    daftarRutin.didukung = true;
    daftarRutin.hasil = r;
    daftarRutin.alarm = r.jumlahAlarm;
    tampilAlarmRutin();
    if (layar === 'rutin') gbrRutin();
  }).catch(function () {
    if (versi !== daftarRutin.versi || daftarRutin.didukung === false) return;
    daftarRutin.hasil = null;
    daftarRutin.gagal = true;
    if (nomor === 1) { daftarRutin.alarm = 0; tampilAlarmRutin(); }
    if (layar === 'rutin') gbrRutin();
  });
}

function muatRutinBaru(id) {
  var versi = daftarRutin.versi + 1;
  return muatRutin(1).then(function () {
    var hasil = daftarRutin.hasil;
    if (versi !== daftarRutin.versi || layar !== 'rutin' || !hasil ||
        hasil.item.some(function (item) { return Number(item.id) === id; })) return;
    // Daftar Worker diurutkan berdasarkan ID naik; rutin baru ada di halaman terakhir.
    var terakhir = Math.ceil(hasil.halaman.total / hasil.halaman.batas);
    if (terakhir > 1) return muatRutin(terakhir);
  });
}

function tanggalRutinHTML(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  var tanggal = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(tanggal.getTime()) || tanggal.toISOString().slice(0, 10) !== iso) return '';
  return '<time datetime="' + iso + '">' + esc(tanggal.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'id-ID', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
  })) + '</time>';
}

function kartuRutin(r) {
  var belajar = r.perkiraan && r.perkiraan.status === 'belajar';
  var tanggal = tanggalRutinHTML(r.tanggal);
  var rinci = [t(r.prediction_mode === 'auto' ? 'Tidak menentu' : 'Tetap')];
  if (belajar) {
    rinci.push(t('Sedang belajar') + ' (' + Number(r.perkiraan.jumlahPembelian) + '/' + Number(r.perkiraan.minimumPembelian) + ')');
    var lama = tanggalRutinHTML(r.next_order_date);
    if (lama) rinci.push(t('Perkiraan lama') + ': ' + lama);
  } else {
    rinci.push(tanggal || t('Tanggal belum tersedia'));
    if (tanggal && Number.isInteger(r.sisaHari)) {
      if (r.sisaHari === 0) rinci.push(t('Hari ini'));
      else rinci.push(Math.abs(r.sisaHari) + ' ' + t(r.sisaHari > 0 ? 'hari lagi' : 'hari lewat'));
    }
  }
  rinci.push(r.match_key ? 'Keterangan: ' + esc(r.keteranganTertaut || r.match_key) : 'Belum dihubungkan ke nama');
  var bayar = r.pembayaranTerakhir;
  var terakhir = tanggalRutinHTML(bayar ? bayar.tanggal : r.last_paid_date);
  if (terakhir) {
    var selisih = bayar && bayar.selisih != null ? Number(bayar.selisih) : 0;
    rinci.push('Terakhir dibayar ' + terakhir + (selisih ? ', ' + (selisih > 0 ? 'terlambat ' : 'lebih awal ') + Math.abs(selisih) + ' hari' : ''));
  }
  var alarm = Number(r.remind_before_days);
  rinci.push(alarm > 0 ? t('Alarm') + ' H-' + alarm : t('Tanpa alarm'));
  var jumlah = Number(r.amount) * (r.price_mode === 'total' ? 1 : Number(r.qty == null ? 1 : r.qty));
  var id = Number(r.id);
  var nama = esc(r.name);
  return '<li class="card rutin-item"><button type="button" class="rutin-nama" data-rutin-bayar="' + id + '">' +
    nama + '</button><b class="mono">' + (Number.isFinite(jumlah) ? 'Rp ' + rp2(jumlah) : '—') +
    '</b><div class="rutin-rinci">' + rinci.join(' · ') + '</div><div class="rutin-aksi">' +
    '<button type="button" class="btn-kecil" data-rutin-bayar="' + id + '" aria-label="Bayar ' + nama + '">Bayar</button>' +
    '<button type="button" class="btn-kecil" data-rutin-ubah="' + id + '" aria-label="Ubah ' + nama + '">Ubah</button></div></li>';
}

function gbrRutin() {
  var wadah = document.getElementById('rutinIsi');
  var r = daftarRutin.hasil;
  document.getElementById('rutinTambah').disabled = !r;
  if (daftarRutin.didukung === false) {
    wadah.innerHTML = '<div class="empty" role="status">' + t(RUTIN_BELUM_AKTIF) + '</div>';
    return;
  }
  if (daftarRutin.gagal) {
    wadah.innerHTML = '<div class="empty" role="alert">' + t('Rutin tidak bisa dimuat.') + '<br>' +
      '<button type="button" class="btn-kecil" id="rutinCoba">' + t('Coba lagi') + '</button></div>';
    document.getElementById('rutinCoba').addEventListener('click', function () { muatRutin(daftarRutin.nomor); });
    return;
  }
  if (!r) {
    wadah.innerHTML = '<div class="empty" role="status">' + t('Memuat rutin…') + '</div>';
    return;
  }
  var h = r.halaman.total === 0 ? '<div class="empty">' + t('Belum ada rutin aktif.') + '</div>' : '';
  h += BAGIAN_RUTIN.map(function (bagian) {
    var item = r.item.filter(function (entri) { return entri.status === bagian.status; });
    return '<section aria-labelledby="rutin-' + bagian.status + '"><h2 id="rutin-' + bagian.status +
      '"><span aria-hidden="true">' + bagian.ikon + '</span> ' + t(bagian.judul) + '</h2>' +
      (item.length ? '<ul class="rutin-daftar">' + item.map(kartuRutin).join('') + '</ul>' :
        '<p class="rutin-kosong">' + t('Tidak ada di halaman ini.') + '</p>') + '</section>';
  }).join('');
  if (r.halaman.nomor > 1 || r.halaman.berikutnya !== null) {
    h += '<div class="rutin-halaman"><button type="button" class="btn-kecil" id="rutinMundur"' +
      (r.halaman.nomor > 1 ? '' : ' disabled') + '>' + t('Sebelumnya') + '</button><span role="status">' +
      t('Halaman') + ' ' + Number(r.halaman.nomor) + ' / ' + Math.max(1, Math.ceil(r.halaman.total / r.halaman.batas)) +
      '</span><button type="button" class="btn-kecil" id="rutinMaju"' +
      (r.halaman.berikutnya !== null ? '' : ' disabled') + '>' + t('Berikutnya') + '</button></div>';
  }
  wadah.innerHTML = h;
  var mundur = document.getElementById('rutinMundur');
  var maju = document.getElementById('rutinMaju');
  if (mundur) mundur.addEventListener('click', function () { muatRutin(r.halaman.nomor - 1); });
  if (maju) maju.addEventListener('click', function () { muatRutin(r.halaman.berikutnya); });
}

`;

module.exports = { sisipRutin };
