#!/usr/bin/env node
/**
 * UangKu — NAIK KE GITHUB (satu perintah)
 *
 *   npm run naik -- "pesan commit"
  *   npm run naik -- "pesan" --kering        (periksa saja, tidak commit & tidak push)
  *
  *   Perubahan hanya dokumen — lompati uji:
  *   PowerShell :  $env:NAIK_TANPA_UJI=1; npm run naik -- "pesan"
  *   cmd        :  set NAIK_TANPA_UJI=1 && npm run naik -- "pesan"
  *   bash       :  NAIK_TANPA_UJI=1 npm run naik -- "pesan"
  *
  * CATATAN: jangan pakai tanda "-m" / "--flag" sebagai argumen npm —
  * npm versi ini membuang argumen yang diawali tanda hubung.
  * "kering" / "k" / "dry" tanpa tanda hubung juga diterima.
 *
 * Yang dilakukan, berurutan:
 *   1. periksa perubahan
 *   2. TOLAK berkas terlarang (rahasia / data keuangan asli)
 *   3. jalankan uji (kecuali --tanpa-uji)
 *   4. commit
 *   5. push ke origin
 *
 * Kunci GitHub TIDAK ditulis di sini — sudah diurus Git Credential Manager
 * di komputer ini. Skrip ini tidak pernah meminta / menyimpan kata sandi.
 */
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const AKAR = path.resolve(__dirname, "..");

/* Berkas yang TIDAK boleh masuk repo publik (sama dengan .githooks/pre-commit). */
const TERLARANG = [
  /(^|\/)\.env$/, /(^|\/)\.env\..*$/, /(^|\/)uangku-credentials\.env$/,
  /(^|\/).*credentials\.env$/, /(^|\/)PIN-UangKu\.txt$/,
  /(^|\/)uangku\.html$/, /(^|\/)lab-uang2\.html$/,
  /^(data|backups)\//, /(^|\/)catatanAI\.md$/
];

const POLA_RAHASIA = [
  /postgres(ql)?:\/\/[^\s"'<>]*:[^\s"'<>@]*@/,
  /Bearer [A-Za-z0-9._-]{20,}/,
  /sk_[A-Za-z0-9]{16,}/,
  /(gho|ghp|ghs)_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /LB_(PIN|API_KEY)[=:]\s*<?[A-Za-z0-9._-]{4,}/
];

const PESAN_AKHIR = "\n\nCo-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>\n";

function git(args, opsi) {
  return execFileSync("git", args, {
    cwd: AKAR,
    encoding: "utf8",
    stdio: (opsi && opsi.teruskan) ? "inherit" : "pipe"
  });
}

function cekArgs() {
  const a = process.argv.slice(2);
  const baris = a.join(" ").toLowerCase();
  const hasil = {
    pesan: "",
    tanpaUji: process.env.NAIK_TANPA_UJI === "1" || /\btanpa-uji\b/.test(baris),
    kering: process.env.NAIK_KERING === "1" || /\bkering\b|\bdry\b/.test(baris)
  };
  /* pesan = argumen pertama yang bukan saklar. "-m pesan" juga diterima. */
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "-m" || a[i] === "--pesan" || a[i] === "--m") { hasil.pesan = a[i + 1] || ""; break; }
    if (!/^(-|kering$|k$|dry$|tanpa-uji$)/i.test(a[i])) { hasil.pesan = a[i]; break; }
  }
  if (!hasil.pesan && process.env.NAIK_PESAN) hasil.pesan = process.env.NAIK_PESAN;
  return hasil;
}

/** Daftar perubahan: [{ kode: 'M'|'A'|'D'|'??', berkas }] */
function daftarUbah() {
  const keluaran = git(["status", "--porcelain"]);
  return keluaran.split("\n").filter(Boolean).map(function (baris) {
    const kode = baris.slice(0, 2).trim();
    let berkas = baris.slice(3).trim();
    if (berkas.startsWith('"') && berkas.endsWith('"')) {
      berkas = berkas.slice(1, -1).replace(/\\"/g, '"');
    }
    return { kode: kode === "??" ? "A" : kode, berkas: berkas };
  });
}

function terlarang(berkas) {
  const p = berkas.replace(/\\/g, "/");
  return TERLARANG.some(function (r) { return r.test(p); });
}

/** Periksa isi yang DITAMBAH (baris "+" di staging) — cari rahasia. */
function periksaRahasia() {
  const temuan = [];
  const beda = git(["diff", "--cached", "-U0"]);
  beda.split(/\r?\n/).forEach(function (baris) {
    if (baris[0] !== "+" || baris.startsWith("+++")) return;
    for (const pola of POLA_RAHASIA) {
      if (pola.test(baris)) {
        temuan.push(baris.slice(1).trim().slice(0, 100));
        return;
      }
    }
  });
  return temuan;
}

function judul(teks) {
  console.log("\n" + teks);
}

function gagal(pesan) {
  console.error("\n  X " + pesan + "\n");
  process.exit(1);
}

/* ------------------------------------------------------------------ */

const opsi = cekArgs();
if (!opsi.pesan) {
  gagal('Pesan commit wajib. Contoh:\n      npm run naik -- -m "Perbaiki ringkasan saldo"');
}

const ubah = daftarUbah();
if (!ubah.length) {
  console.log("\n  Tidak ada perubahan. Tidak ada yang dinaikkan.\n");
  process.exit(0);
}

judul("1. Perubahan yang akan dinaikkan:");
ubah.forEach(function (x) {
  const tanda = terlarang(x.berkas) ? "  (DITOLAK — rahasia/data)" : "";
  console.log("   " + x.kode.padEnd(2) + x.berkas + tanda);
});

const ditolak = ubah.filter(function (x) { return terlarang(x.berkas); });
if (ditolak.length) {
  gagal("Berkas di atas tidak boleh masuk repo publik.\n" +
    "      Perbaiki .gitignore, lalu jalankan lagi.\n" +
    "      Tidak ada yang di-commit maupun di-push.");
}

judul("2. Periksa rahasia di isi yang ditambahkan…");
git(["add", "-A", "--"].concat(ubah.map(function (x) { return x.berkas; })));

const rahasia = periksaRahasia();
if (rahasia.length) {
  rahasia.forEach(function (b) { console.error("   X " + b); });
  /* kembalikan staging supaya repo tidak tertinggal setengah jalan */
  try { git(["reset", "-q"]); } catch (e) { /* diam */ }
  gagal("Ada RAHASIA di isi berkas. Ganti dengan <...> atau pindahkan ke .env.\n" +
    "      Tidak ada yang di-commit maupun di-push.");
}
console.log("   bersih — tidak ada koneksi database, kunci, atau token.");

if (!opsi.tanpaUji) {
  judul("3. Jalankan uji (npm run uji)…");
  try {
    const t = Date.now();
    execFileSync("npm", ["run", "uji"], { cwd: AKAR, stdio: "inherit", shell: true });
    console.log("   lolos (" + Math.round((Date.now() - t) / 100) / 10 + " detik)");
  } catch (e) {
    gagal("Uji GAGAL. Tidak ada yang di-commit maupun di-push.");
  }
} else {
  judul("3. Uji dilompati (NAIK_TANPA_UJI=1).");
}

judul("4. Commit…");
git(["commit", "-m", opsi.pesan.replace(/\s+$/, "") + PESAN_AKHIR], { teruskan: true });

const sha = git(["rev-parse", "--short", "HEAD"]).trim();
const cabang = git(["rev-parse", "--abbrev-ref", "HEAD"]).trim();

if (opsi.kering) {
  console.log("\n   --kering: commit dibuat (" + sha + ") tetapi TIDAK di-push.");
  console.log("   Batalkan kalau perlu:  git reset --soft HEAD~1\n");
  process.exit(0);
}

judul("5. Push ke origin/" + cabang + "…");
try {
  git(["push", "origin", cabang], { teruskan: true });
} catch (e) {
  gagal("Push GAGAL. Commit " + sha + " ada di komputer, belum di GitHub.\n" +
    "      Periksa jaringan / PIN GitHub, lalu ulangi: git push origin " + cabang);
}

const url = git(["remote", "get-url", "origin"]).trim()
  .replace(/\.git$/, "").replace(/^git@github\.com:/, "https://github.com/");

console.log("\n  OK — naik. commit " + sha + " di " + cabang);
console.log("  " + url + "/commit/" + sha + "\n");