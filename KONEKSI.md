# 🔌 KONEKSI.md — Sambungan GitHub & Database

> **Untuk:** AI atau Bapak yang membuka paket UangKu di server baru.
> **Sifat:** berisi **prosedur**. **Nilai rahasia TIDAK ditulis di sini** — ada di berkas terpisah
> (`PIN-UangKu-PINDAH.txt`) dan di `.env` (dibuat sendiri di server).

---

# A. SAMBUNGAN KE GITHUB

| Hal | Nilai |
|---|---|
| Repo | `https://github.com/suwandhih/uangku.git` |
| Sifat | **PUBLIK** (siapa pun bisa baca — tetapi tanpa rahasia & tanpa data keuangan) |
| Branch utama | `main` |
| Commit terakhir saat paket dibuat | `aec86cf` |
| Berkas ter-*track* | 34 |
| Pemilik | akun `suwandhih` |

## A1. Cara 1 — tarik ulang repo (paling kecil, paling disarankan)

```bash
git clone https://github.com/suwandhih/uangku.git
cd uangku
```
Repo publik → **tidak perlu token** untuk membaca.

## A2. Cara 2 — pakai paket zip ini sebagai repo

```bash
cd ~/uangku
git init
git remote add origin https://github.com/suwandhih/uangku.git
git fetch origin
git checkout -b main --track origin/main   # ⚠️ ini MENIMPA berkas lokal yang bentrok
```
> ⚠️ Paket zip dibuat dari commit `aec86cf`. Kalau repo sudah lebih baru, `git pull` setelahnya.
> Kalau tidak ingin menimpa apa pun, pakai `git fetch origin` lalu bandingkan manual.

## A3. Mengirim perubahan (`push`) — BUTUH TOKEN

GitHub **tidak menerima kata sandi** untuk `git push`. Buat token:

1. Buka https://github.com/settings/tokens
2. **Generate new token (classic)** · centang **`repo`** · beri masa berlaku · **Generate**
3. Simpan token **hanya** di server (mis. kredensial manager git):

```bash
git config --global credential.helper store      # simpan sekali
git push -u origin main                          # token diminta 1× lalu tersimpan
```

Atau lewat URL (⚠️ token bisa terlihat di `git remote -v` — hindari di komputer bersama):
```bash
git remote set-url origin https://<TOKEN>@github.com/suwandhih/uangku.git
```

## A4. ⚠️ Aturan repo — JANGAN dilanggar

| # | Aturan | Kenapa |
|---|---|---|
| 1 | **JANGAN** commit `.env` · `PIN-UangKu.txt` · `uangku-credentials.env` | Rahasia hidup |
| 2 | **JANGAN** commit `data/` · `backups/` | Data keuangan asli |
| 3 | **JANGAN** commit `uangku.html` · `lab-uang2.html` | Memuat data asli |
| 4 | **JANGAN** taruh angka saldo / nama fund asli di `.md` | Repo publik (aturan 23 `agents.md`) |
| 5 | Periksa sebelum commit: `git status --short` dan `git diff --cached --stat` | Cegah kebocoran |

`.gitignore` di paket ini **sudah** menjaga semua di atas — jangan diubah tanpa alasan.

## A5. GitHub Pages

| Hal | Nilai |
|---|---|
| Alamat | https://suwandhih.github.io/uangku/uangku-cloud.html |
| Sumber | branch `main`, folder **root** |
| Berkas muka | `index.html` → mengalihkan ke `uangku-cloud.html` |
| Cara terbit | cukup `git push` ke `main` — Pages membangun sendiri (±1 menit) |

---

# B. SAMBUNGAN KE DATABASE

Ada **dua** bentuk sambungan. Jangan dicampur.

```mermaid
flowchart LR
    A["🖥️ PC / server<br/>uangku.db (SQLite)"] -->|siapkan-cloud.cjs| B["☁️ Layerbase<br/>PostgreSQL · skema uangku"]
    B --> C["🚪 Cloudflare Worker<br/>uangku-api"]
    C --> D["📱 Browser<br/>uangku-cloud.html"]
```

## B1. Yang dipakai aplikasi sehari-hari (Worker → Layerbase)

| Hal | Nilai |
|---|---|
| Host API | `https://sage.cloud.layerbase.dev` |
| ID database | `3169824f-0de6-449f-8715-f5b1c697ac9a` |
| Skema | `uangku` |
| Alamat Worker | `https://uangku-api.suwandhih.workers.dev` |
| Cara Worker bicara | **HTTP query API** Layerbase (bukan driver Postgres) |
| Rahasia Worker | `LB_API_KEY` + `PIN` → disimpan sebagai **secret Cloudflare**, **bukan** di kode |
| Konfigurasi | `cloudflare/wrangler.toml` (nama DB, host, skema — **tanpa rahasia**) |

> 🔑 **Kenapa Worker?** Supaya kunci database **tidak pernah sampai ke browser**.
> Browser hanya bicara ke Worker; Worker yang memegang kunci.

### Mengunggah ulang Worker
```bash
cd ~/uangku
npx wrangler login                                   # sekali per mesin
npx wrangler secret put LB_API_KEY -c cloudflare/wrangler.toml   # tempel kunci
npx wrangler secret put PIN        -c cloudflare/wrangler.toml   # tempel PIN
npx wrangler deploy -c cloudflare/wrangler.toml
```

## B2. Yang dipakai alat PC (`tools/*.cjs`)

| Hal | Nilai |
|---|---|
| Koneksi Postgres | `LB_OWNER_URL` di `.env` (pooled, `sslmode=require`) |
| Alamat host | `LB_HOST` · database `LB_DB` |
| Kunci HTTP API | `LB_API_KEY` (kunci **per-database**, bukan kunci akun) |
| PIN | `LB_PIN` |

### Membuat `.env` di server
```bash
cp .env.example .env
# lalu isi dengan editor: LB_OWNER_URL, LB_API_HOST, LB_DB_ID, LB_API_KEY, LB_PIN
chmod 600 .env        # hanya pemilik yang bisa baca
```

Isi `.env.example` (sudah ada di paket):

```
LB_OWNER_URL=postgresql://USER:PASSWORD@HOST:5432/uangku?sslmode=require
LB_API_HOST=https://<host>.cloud.layerbase.dev
LB_DB_ID=<id-database>
LB_API_KEY=sk_xxxxxxxxxxxxxxxxxxxxxxxx
LB_PIN=xxxxxx
```

> ⚠️ **Nilai sebenarnya** ada di `.env` PC lama — pindahkan lewat salinan aman (SFTP), **bukan** email/chat.
> Kalau kunci hilang → buat ulang lewat menu **Rotate** di Layerbase, lalu `wrangler secret put` lagi.

## B3. Peran & izin (dibuat 8 Okt 2026)

| Peran | Izin | Dipakai |
|---|---|---|
| `uangku_pc` | baca + tulis | alat PC |
| `uangku_baca` | `SELECT` saja | cadangan / pembacaan |
| `uangku_kirim` | `INSERT` ke kotak masuk | arah HP → PC (belum dipakai) |
| `postgres` (owner) | penuh | dipakai karena 3 peran di atas **tidak bisa login** lewat pooler |

> ⏸️ **Catatan:** peran buatan SQL ditolak pooler. Database `peta-indonesia` (proyek Peta Dunia)
> **tidak boleh disentuh**.

## B4. Aturan wajib saat menyentuh database

| # | Aturan |
|---|---|
| 1 | `keuangan.db` (PC lama) **hanya dibaca** — dilarang tulis |
| 2 | Angka dibulatkan **2 desimal** sebelum dikirim (SQLite & PostgreSQL menjumlah beda urutan) |
| 3 | Setiap tulis **wajib** masuk `audit_log` (rollback) |
| 4 | Tidak ada SQL dari browser — Worker hanya menerima **nama perintah + nilai** |
| 5 | Bulan baru harus dibuka dulu (`bukaBulan`) sebelum bisa dicatat |
| 6 | Jangan `siapkan-cloud.cjs --ulang` tanpa memeriksa **tabrakan ID** |
| 7 | Jangan mencatat dari PC **dan** HP pada hari yang sama |

---

# C. Perintah ringkas yang sering dipakai

| Perintah | Guna | Butuh `.env`? |
|---|---|---|
| `npm run cek` | periksa TypeScript | ❌ |
| `npm run uji-uang` · `uji-periode` · `uji-bunga` | uji tanpa database | ❌ |
| `npm run uji` | 99 uji (butuh `data/uangku.db`) | ❌ |
| `node tools/siapkan-cloud.cjs` | unggah `uangku.db` → Layerbase | ✅ |
| `node tools/cek-sama-cloud.cjs` | bukti **IDENTIK 100%** | ✅ |
| `node tools/bangun-cloud.cjs` | susun `uangku-cloud.html` dari `uangku.html` | ❌ (butuh `uangku.html`) |
| `npx wrangler deploy -c cloudflare/wrangler.toml` | unggah Worker | via secret |

> 🔴 `tools/salinan-kerja.cjs` dan `tools/siapkan-data.cjs` **hanya jalan di PC lama**
> (butuh `c:\data\keuangan`). Lihat `AI-SERVER.md` bagian 4.