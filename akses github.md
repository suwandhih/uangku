# 🚀 Akses GitHub — cara naik script UangKu

> **Untuk:** Bapak + **AI pengembang mana pun** (bukan VS Code) yang harus mengunggah script.
> **Dibuat:** 28 November 2026 · **Status:** ✅ sudah diuji (uji kering + uji tolak rahasia)
> **Repo:** https://github.com/suwandhih/uangku (PUBLIK)

---

## 1. Ringkasnya

| Hal | Kenyataan |
|---|---|
| Kata sandi / token di dokumen | ❌ **TIDAK ADA** — jangan pernah ditulis di sini |
| Kunci GitHub di komputer ini | ✅ **SUDAH ADA** — Git Credential Manager + `gh` (akun `suwandhih`) |
| Perlu login ulang? | ❌ **Tidak** — `git push` sudah jalan tanpa mengetik apa pun |
| Perintah naik | `npm run naik -- "pesan perubahan"` |
| Penjaga rahasia | ✅ `.githooks/pre-commit` + pemeriksa di skrip `naik` |

> 🔴 **Jangan menaruh token/kata sandi di dalam repo.** Repo ini publik.
> Kuncinya cukup tersimpan di Windows Credential Manager — sudah terbukti bekerja.

---

## 2. Satu perintah untuk naik

```powershell
cd C:\data\UangKu
npm run naik -- "dokumen: cara akses Layerbase"
```

Yang dikerjakan berurutan:

```mermaid
flowchart LR
    A["1. Daftar perubahan"] --> B["2. Tolak berkas terlarang"]
    B --> C["3. Tolak rahasia di isi"]
    C --> D["4. npm run uji"]
    D --> E["5. commit"]
    E --> F["6. push origin"]
```

Contoh keluaran yang benar:

```
1. Perubahan yang akan dinaikkan:
   M agents.md
   A akses layerbase.md

2. Periksa rahasia di isi yang ditambahkan…
   bersih — tidak ada koneksi database, kunci, atau token.

3. Jalankan uji (npm run uji)…
   lolos (8.7 detik)

4. Commit…
[main cfa23fe] dokumen: cara akses Layerbase

5. Push ke origin/main…
```

### Pilihan tambahan

| Keperluan | Perintah |
|---|---|
| Periksa saja (**tidak** push) | `npm run naik -- "pesan" kering` |
| Hanya ubah dokumen (lompati uji) | `$env:NAIK_TANPA_UJI=1; npm run naik -- "pesan"` |
| Pesan lewat variabel (kalau tanda kutip bermasalah) | `$env:NAIK_PESAN="pesan"; npm run naik` |

> ⚠️ **JANGAN pakai `-m` atau `--flag`.** npm versi ini (10.9.2) **membuang** argumen yang
> diawali tanda hubung. Sudah diuji: `npm run naik -- -m "x"` → pesan hilang.
> Pakai **posisi** (pesan sebagai argumen pertama) — itu yang bekerja.

---

## 3. Penjaga — apa yang DITOLAK

### 3.1 Berkas yang tidak boleh masuk repo publik

`.gitignore` sudah menjaga, tetapi penjaga memeriksa **lagi** (siapa tahu ada `git add -f`):

```
.env · .env.* · uangku-credentials.env · *credentials.env
PIN-UangKu.txt
uangku.html · lab-uang2.html          (memuat data keuangan asli)
data/ · backups/
catatanAI.md
```

### 3.2 Isi berkas — pola rahasia

| Pola | Bentuk yang ditolak |
|---|---|
| String koneksi berisi sandi | `postgresql://` + `user` `:` `sandi` `@` `host` |
| Token Bearer | `Bearer` + kunci panjang |
| Kunci Layerbase | `sk_` + 16 karakter atau lebih |
| Token GitHub | `gho_…` · `ghp_…` · `github_pat_…` |
| PIN / kunci di berkas env | `LB_PIN` atau `LB_API_KEY` diikuti nilai nyata |

### 3.3 Peringatan (bukan penolakan)

Kalau PIN asli terlihat di baris yang **ditambahkan**, muncul peringatan
(*"PIN asli terlihat…"*) — mengingat aturan 23 `agents.md`. Commit tetap boleh,
tetapi sebaiknya diganti `<PIN lihat PIN-UangKu.txt>`.

### 3.4 Dipasang bagaimana

```powershell
git config core.hooksPath .githooks     # ✅ sudah dijalankan di komputer ini
git config --get core.hooksPath         # harus keluar: .githooks
```

> Hook ini memakai `sh` — sudah ada lewat Git for Windows.
> Kalau di komputer lain hook-nya tidak jalan, skrip `npm run naik` **tetap** memeriksa
> sendiri (dua lapis), jadi tetap aman.

### 3.5 Bukti uji (28 Nov 2026)

| Uji | Hasil |
|---|---|
| Commit berisi string koneksi database berpola nyata | ❌ ditolak (kode 1) |
| Commit berkas `.env.tes` | ❌ ditolak (kode 1) |
| Commit dokumen biasa | ✅ lolos |
| Kunci `sk_abcdef…` lewat skrip `naik` | ❌ ditolak, staging dikembalikan |
| Uji kering | ✅ commit dibuat, **tidak** di-push |

---

## 4. Untuk AI pengembang (bukan VS Code)

### 4.1 Kalau AI berjalan **di komputer ini** (Copilot CLI, Gemini CLI, agent lain)

**Tidak perlu apa-apa.** Kunci sudah tersimpan. Cukup:

```powershell
cd C:\data\UangKu
npm run naik -- "pesan perubahan"
```

Syaratnya hanya: `git`, `node`, dan folder proyek ini ada.

### 4.2 Kalau AI berjalan **di komputer/sandbox lain**

AI itu butuh **kunci sendiri**. Yang paling aman:

| Langkah | Perintah |
|---|---|
| 1. Bapak buat token **fine-grained** di GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens | — |
| 2. Batasi: **hanya repo `suwandhih/uangku`**, izin **Contents: Read and write** | — |
| 3. Beri masa berlaku pendek (mis. 90 hari) | — |
| 4. Di komputer AI itu, pasang sekali | `gh auth login --with-token` lalu tempel token |
| 5. Periksa | `gh auth status` |

> 🔴 Token **jangan** ditempel di chat, di dokumen, atau di dalam repo.
> Kalau sudah terlanjur terbuka → **Revoke** di GitHub lalu buat baru.

### 4.3 Aturan yang wajib dipatuhi AI pengembang

| # | Aturan |
|---|---|
| 1 | **Jangan** `git add -f` berkas `.env` / `data/` / `PIN-UangKu.txt` |
| 2 | **Jangan** mematikan penjaga (`--no-verify`) tanpa izin Bapak |
| 3 | **Jangan** menulis PIN / kunci / kata sandi di dokumen (aturan 23) |
| 4 | **Jangan** `git push --force` — riwayat bisa hilang |
| 5 | Bekerja di `main` saja; jangan buat cabang tanpa izin |
| 6 | Setelah push, **lapor**: commit apa + alamat commit |

---

## 5. Periksa keadaan

```powershell
cd C:\data\UangKu
git --no-pager status --short      # apa yang belum dinaikkan
git --no-pager log --oneline -3    # 3 commit terakhir
gh auth status                     # kunci masih berlaku?
git --no-pager push --dry-run origin main   # bisa push? (tidak mengubah apa pun)
```

Hasil `push --dry-run` yang benar: `Everything up-to-date` atau daftar commit yang akan naik.

---

## 6. Kalau bermasalah

| Gejala | Sebab | Perbaikan |
|---|---|---|
| `Pesan commit wajib` | memakai `-m` | pakai posisi: `npm run naik -- "pesan"` |
| `Berkas … tidak boleh masuk repo publik` | ada berkas terlarang ikut | perbaiki `.gitignore`, jalankan lagi |
| `Ada RAHASIA di isi berkas` | isi berkas memuat kunci | ganti dengan `<...>`, pindahkan ke `.env` |
| `Uji GAGAL` | ada uji merah | perbaiki dulu; **tidak ada** yang di-commit |
| `Push GAGAL` | jaringan / kunci | commit sudah ada di komputer; ulangi `git push origin main` |
| `fatal: not a git repository` | salah folder | `cd C:\data\UangKu` |
| `! PERINGATAN — PIN asli` | PIN ditulis di dokumen | ganti dengan `<PIN lihat PIN-UangKu.txt>` |

---

## 7. Berkas yang dibuat untuk ini

| Berkas | Isi |
|---|---|
| `tools/naik-github.cjs` | skrip satu perintah (periksa → uji → commit → push) |
| `.githooks/pre-commit` | penjaga kedua: tolak berkas & rahasia |
| `package.json` → `"naik"` | pintasan `npm run naik` |
| `akses github.md` | dokumen ini |

---

## 8. ⚠️ Temuan penting (28 Nov 2026)

**PIN asli sudah terlanjur masuk repo publik** sejak commit sebelumnya:

| Berkas | Keadaan |
|---|---|
| `agents.md` | ✅ **sudah dibersihkan** 28 Nov — diganti `<lihat berkas PIN-UangKu.txt>` |
| `CHANGELOG.md` | ✅ **sudah dibersihkan** 28 Nov |
| `panduan.md` | ⚠️ **MASIH memuat PIN asli** (baris 356) — belum diubah karena **menunggu keputusan Bapak** |

⚠️ Menghapus di commit baru **tidak** menghilangkan dari riwayat — PIN tetap bisa dibaca
lewat commit lama. Pilihan:

| # | Pilihan | Akibat |
|---|---|---|
| **A** | Biarkan (repo publik, tapi PIN tidak dicari orang) | risiko kecil–sedang |
| **B** | Bersihkan `panduan.md`, lalu **ganti PIN** (`.env` + secret Cloudflare) | PIN lama mati, Bapak perlu tahu PIN baru |
| **C** | Tulis ulang riwayat git (`git filter-repo`) | bersih total, tetapi semua commit berubah hash |

> 🔴 **Aturan 10 `agents.md`:** PIN **tidak boleh** diganti tanpa perintah Bapak.
> Jadi pilihan **B/C menunggu keputusan Bapak** — AI tidak memutuskan sendiri.