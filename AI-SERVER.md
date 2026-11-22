# 📦 UangKu — Paket Pindah ke Server

> **Dibuat:** 22 November 2026 · **Dari:** `C:\data\UangKu` (PC, commit `aec86cf`, branch `main`)
> **Tujuan:** memindahkan script UangKu ke server lain (mis. server kerja seperti VS Code Remote),
> dengan **ukuran sekecil mungkin** — karena ruang penyimpanan sangat dibatasi.
>
> **Baca dokumen ini lebih dulu.** Setelah itu: `KONEKSI.md` → `AGENTS.md` di repo.

---

## 1. Apa yang ADA di dalam zip

| Folder / berkas | Isi | Kenapa penting |
|---|---|---|
| `AI-SERVER.md` | **Dokumen ini** (cara pindah) | Petunjuk kerja di server |
| `KONEKSI.md` + `.env.example` | **Cara koneksi ke GitHub & database** | Tanpa ini tidak bisa `push` / tidak bisa baca data |
| `agents.md` · `prompt.md` · `rencanakerja.md` · `CHANGELOG.md` · `panduan.md` | Dokumen wajib Bapak | Otak proyek (aturan, konsep, papan order) |
| `server/` | `core/` (5 aturan) + `db/` + `uji/` | **Inti aplikasi** — 99 uji |
| `cloudflare/` | `worker.js` + `wrangler.toml` | Perantara aman ke database cloud |
| `tools/` | `bangun-cloud.cjs` (77 KB) · `siapkan-cloud.cjs` · `cek-sama-cloud.cjs` · `salinan-kerja.cjs` · `siapkan-data.cjs` | Alat penting (susun halaman · unggah · pembukti) |
| `uangku-cloud.html` | Halaman yang dipakai sehari-hari | Hasil bangun — **jangan diedit langsung** |
| `index.html` | Pengalih ke `uangku-cloud.html` | Halaman muka GitHub Pages |
| `package.json` · `tsconfig.json` · `.gitignore` · `README.md` | Konfigurasi | `npm install` & aturan git |

## 2. Apa yang SENGAJA TIDAK ikut (dan kenapa)

| Tidak ikut | Ukuran | Alasan |
|---|---|---|
| `node_modules/` | ± 150 MB | Dibuat ulang di server: `npm install` |
| `data/` (uangku.db + 3 cadangan + json) | ± 3,2 MB | **Data keuangan asli** — pindahkan **terpisah**, lihat langkah 5 |
| `uangku.html` | 330 KB | Versi HP lama; memuat **data asli** (aturan: dilarang di repo publik). **Diperlukan** kalau mau membangun ulang `uangku-cloud.html` |
| `lab-uang2.html` | 236 KB | Lab percobaan — tidak dipakai lagi |
| `design/ui-hp.html` | 146 KB | Mockup 🔒 BEKU, sudah tertinggal dari aplikasi |
| `backups/` | besar | Arsip; ambil bila perlu saja |
| `cloudflare/.wrangler/` | ± 1,5 MB | Cache sementara wrangler — dibuat ulang sendiri |
| `.env` (terisi) | 0,9 KB | **RAHASIA**. Dibuat baru di server (lihat `KONEKSI.md`) |
| `PIN-UangKu.txt` | 1,3 KB | **RAHASIA**. Lihat `PIN-UangKu-PINDAH.txt` di paket |

> 📏 **Ukuran paket:** ± 830 KB di zip (± 1,2 MB setelah dibuka).
> Bandingkan: folder asli ± 155 MB. Hemat **> 99%**.

---

## 3. Langkah pindah (urut)

### Langkah 1 — Ambil paket
1. Buka zip di server kerja, misal ke `~/uangku` (jangan langsung di root).
2. Periksa isinya: harus ada `server/`, `cloudflare/`, `tools/`, 5 dokumen `.md`.

### Langkah 2 — Pasang Node & pustaka
```bash
node -v          # harus >= 22
cd ~/uangku
npm install      # membuat node_modules sendiri
```
> ⚠️ `better-sqlite3` berisi modul **native** — **wajib** `npm install` di server,
> jangan menyalin `node_modules` dari Windows.

### Langkah 3 — Periksa TypeScript & uji inti
```bash
npm run cek        # harus bersih
npm run uji-uang && npm run uji-periode && npm run uji-bunga
```
> `npm run uji` (semua) **butuh `data/uangku.db`** — jalankan setelah langkah 5.
> Uji-uang / periode / bunga **tidak butuh database**, jadi bisa jalan lebih dulu.

### Langkah 4 — Sambung ke GitHub
Ikuti **`KONEKSI.md` bagian A**. Intinya: pakai **token**, jangan kata sandi.

### Langkah 5 — Pindahkan data keuangan (terpisah dari zip)
`data/uangku.db` **tidak** ikut zip (data asli). Pilih salah satu:

| Cara | Kapan dipakai |
|---|---|
| **A. Ambil dari GitHub?** ❌ | Tidak bisa — `data/` sengaja di-*ignore* git |
| **B. Salin berkas lewat SFTP / `scp`** | Paling aman & cepat (0,85 MB) |
| **C. Ambil dari server Layerbase** | Kalau hanya butuh data terbaru: jalankan `tools\siapkan-cloud.cjs` di PC lama, atau buat ulang dari cloud |

```bash
# contoh B (dari PC):
scp data/uangku.db user@server:~/uangku/data/
```
> 🔴 `keuangan.db` (produksi lama) **hanya dibaca** — jangan disalin ke server bila tidak perlu.

### Langkah 6 — Sambung ke database cloud
Ikuti **`KONEKSI.md` bagian B** — buat `.env` baru di server dari `.env.example`.

### Langkah 7 — Pastikan semuanya hidup
```bash
npm run uji                              # 99 uji (butuh data/uangku.db)
node tools/cek-sama-cloud.cjs            # harus "IDENTIK 100%"
```

---

## 4. 🔴 Yang akan GAGAL setelah pindah (harus tahu lebih dulu)

Script di `tools/` dan `server/db/index.ts` memakai **path absolut Windows**:

| Berkas | Baris | Isi | Akibat di server |
|---|---|---|---|
| `tools/bangun-cloud.cjs` | 18–19 | `'c:/data/UangKu/uangku.html'` | ❌ tidak menemukan berkas |
| `tools/siapkan-cloud.cjs` | 16–20, 278 | `'c:/data/UangKu/...'` | ❌ gagal buka db & `.env` |
| `tools/cek-sama-cloud.cjs` | 18–23 | `'c:/data/UangKu/...'` | ❌ gagal |
| `tools/salinan-kerja.cjs` | 14–17 | `'c:/data/keuangan/...'` | ❌ hanya jalan di PC lama |
| `tools/siapkan-data.cjs` | 17–37 | `'c:/data/UangKu/...'` | ❌ hanya jalan di PC lama |
| `tools/cadangan-layerbase.cjs` | 14–36 | `'c:/data/UangKu/...'` | ❌ gagal |
| `server/db/index.ts` | 16 | `'c:/data/keuangan/data/keuangan.db'` | ❌ dibutuhkan `bukaKeuangan()` |

✅ **Yang aman:** `server/core/*` · `server/uji/{uang,periode,bunga}` · `cloudflare/worker.js`
(semua path relatif / tanpa path).

### Perbaikan kecil yang disarankan (sekali kerja, ±10 menit)

Ganti path tetap dengan path **relatif terhadap lokasi script**, supaya jalan di Windows **dan** Linux:

```js
// tools/xxx.cjs — pengganti 'c:/data/UangKu'
const AKAR = path.resolve(__dirname, '..');          // folder proyek
const SUMBER = path.join(AKAR, 'data', 'uangku.db');
const ENV    = path.join(AKAR, '.env');
```
```js
// tools/xxx.cjs — pustaka (ganti require path absolut)
const D = require(path.join(AKAR, 'node_modules', 'better-sqlite3'));
// atau lebih baik: require('better-sqlite3') setelah npm install
```

> 🔴 **Belum saya kerjakan** — menyentuh script yang dipakai harian, perlu aba-aba Bapak.
> Sampai itu dikerjakan, **jalankan alat `tools/` hanya di PC lama**, dan di server cukup:
> `npm run cek`, `npm run uji-*`, serta `npx wrangler deploy -c cloudflare/wrangler.toml`.

---

## 5. Kalau ruang masih kurang (< 400 KB)

Buang berurutan — semuanya **bisa dibuat ulang**:

| Buang | Hemat | Cara mendapatkannya lagi |
|---|---|---|
| `panduan.md` + `CHANGELOG.md` | 72 KB | ada di riwayat git GitHub |
| `rencanakerja.md` (190 KB, paling besar) | 190 KB | `git clone` dari GitHub |
| `uangku-cloud.html` | 135 KB | `node tools/bangun-cloud.cjs` (butuh `uangku.html`) |

> 🔑 **Cara paling hemat:** jangan kirim dokumen lewat zip sama sekali —
> cukup `git clone https://github.com/suwandhih/uangku.git` di server, lalu kirim
> **hanya `.env`** (0,9 KB). Total < 5 KB. Zip ini berguna kalau server **tidak** bisa
> menjangkau GitHub.

---

## 6. Daftar periksa

```
□ node -v  ≥ 22
□ npm install selesai (better-sqlite3 terpasang)
□ npm run cek bersih
□ data/uangku.db ada (kalau mau `npm run uji` penuh)
□ .env dibuat dari .env.example (jangan kirim .env lewat email/chat)
□ git remote -v menunjuk https://github.com/suwandhih/uangku.git
□ node tools/cek-sama-cloud.cjs → IDENTIK 100%   (setelah path script diperbaiki)
□ PIN dicatat di tempat aman — JANGAN di repo
```

> 🔴 **PIN & kunci tidak pernah masuk repo.** Simpan di berkas lokal server (`.env`), dan di
> secret Cloudflare (`LB_API_KEY`, `PIN`).