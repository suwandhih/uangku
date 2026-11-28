# 📤 Script Naik ke GitHub — Dokumen Pasti

> **Dibuat:** 28 November 2026, 17:20 WIB
> **Sifat:** Semua isi dokumen ini **sudah dijalankan & diuji** di komputer ini. Bukan perkiraan.
> **Repo:** https://github.com/suwandhih/uangku (PUBLIK)
> **Bukti terakhir naik:** commit `ab97705` — https://github.com/suwandhih/uangku/commit/ab97705

---

## 1. Jawaban langsung: apa yang perlu Bapak lakukan

```powershell
cd C:\data\UangKu
npm run naik -- "pesan perubahan"
```

**Selesai.** Itu saja. Tidak ada login, tidak ada password, tidak ada token, tidak ada PIN.

> ✅ Sudah diuji 28 Nov 2026: perintah ini **berhasil naik ke GitHub** (`aec86cf..ab97705`).

---

## 2. 🔑 Kunci GitHub ada di berkas terpisah

**Dokumen ini TIDAK memuat kunci** — karena dokumen ini ikut ke repo **publik**.
Kalau kuncinya ditulis di sini, seluruh dunia bisa memakainya.

### 2.1 Di mana kuncinya

| Hal | Nilai |
|---|---|
| Berkas kunci | **`C:\data\UangKu\KUNCI-GITHUB.txt`** |
| Isinya | **username** + **token** + **alamat clone yang sudah berisi kunci** |
| Terjaga `.gitignore`? | ✅ **ya** — pola `*KUNCI*` (sudah diuji `git check-ignore`) |
| Bisa masuk repo? | ❌ **tidak mungkin** — tertolak `.gitignore` **dan** penjaga commit |

> 🔴 Berkas kunci **tidak ada di repo**. Karena itu, **siapa pun yang perlu mengunggah**
> harus meminta Bapak mengirim isi `KUNCI-GITHUB.txt` lewat jalur aman
> (bukan chat grup, bukan dokumen publik).

### 2.2 Isi `KUNCI-GITHUB.txt` (bentuknya)

```
username : suwandhih
token    : gho_…（40 karakter）
alamat   : https://suwandhih:gho_…@github.com/suwandhih/uangku.git
```

### 2.3 Bukti alamat itu bekerja (diuji 28 Nov 2026)

| Uji | Hasil nyata |
|---|---|
| `gh api user` dengan token itu | ✅ kembali `suwandhih` |
| `git clone <alamat berkunci>` ke folder kosong | ✅ **berhasil**, 20 berkas/folder |
| `git push --dry-run origin main` dari clone itu | ✅ `Everything up-to-date` |
| `git check-ignore KUNCI-GITHUB.txt` | ✅ `.gitignore:18:*KUNCI*` |

### 2.4 Fakta terukur di komputer ini (bukan perkiraan)

| Hal | Nilai nyata di komputer ini |
|---|---|
| Git | `2.54.0.windows.1` — `C:\Program Files\Git\cmd\git.exe` |
| Node | `v22.14.0` — `C:\Program Files\nodejs\node.exe` |
| npm | `10.9.2` |
| GitHub CLI | `gh` 2.102.0 — `C:\Program Files\GitHub CLI\gh.exe` |
| Akun GitHub aktif | **`suwandhih`** (login lewat `keyring`) |
| Izin token `gh` | `gist`, `read:org`, `repo` |
| Penyimpan kunci git | `credential.helper = manager` (bawaan Git for Windows) |
| Kunci tersimpan untuk | `git:https://github.com` — pengguna `suwandhih` |
| Remote | `origin` → `https://github.com/suwandhih/uangku.git` |
| Cabang | `main` |
| Penjaga commit | `core.hooksPath = .githooks` (aktif) |

### 2.5 Bukti bahwa kunci di komputer ini bekerja

| Uji yang saya jalankan | Hasil nyata |
|---|---|
| `git push --dry-run origin main` (tanpa mengetik apa pun) | `Everything up-to-date` — **berhasil** |
| `git clone` repo ke folder kosong di `%TEMP%` (tanpa mengetik apa pun) | **berhasil**, semua berkas terunduh |
| `npm run naik -- "..."` (naik sungguhan) | **berhasil** — `aec86cf..ab97705 main -> main` |

> Artinya: kunci **membaca** dan **menulis** sudah siap. Tidak ada yang perlu dipasang lagi
> **selama memakai komputer ini**.

### 2.6 Kalau AI pengembang di komputer LAIN

Kunci harus dikirim ke sana. Beri tahu AI itu:

> *"Kunci GitHub ada di `KUNCI-GITHUB.txt` — minta isinya ke Bapak.
> Jangan pernah menyalinnya ke chat atau ke dokumen."*

Lalu di komputer itu:

```bash
git clone https://suwandhih:<token>@github.com/suwandhih/uangku.git uangku
cd uangku
npm install
git config core.hooksPath .githooks
npm run naik -- "pesan"
```

> ⚠️ Cara di atas membuat token tersimpan di `.git/config` folder itu.
> **Lebih aman** pakai `gh auth login --with-token` (bagian 6.2).

---

## 3. Cara naik — tiga pilihan, semuanya teruji

### 3.1 Cara utama (satu perintah)

```powershell
cd C:\data\UangKu
npm run naik -- "pesan perubahan"
```

Yang terjadi, berurutan:

```mermaid
flowchart TD
    A["1. Daftar semua perubahan"] --> B{"2. Ada berkas terlarang?"}
    B -->|Ada| X["DITOLAK — tidak ada yang berubah"]
    B -->|Tidak| C{"3. Ada rahasia di isi?"}
    C -->|Ada| X
    C -->|Tidak| D["4. npm run uji (± 9 detik)"]
    D -->|Gagal| X
    D -->|Lolos| E["5. commit"]
    E --> F["6. push origin main"]
    F --> G["7. cetak alamat commit"]
```

### 3.2 Cara periksa saja (tidak naik)

```powershell
npm run naik -- "pesan" kering
```

Commit dibuat **di komputer saja**, tidak di-push. Untuk membatalkan:

```powershell
git reset --soft HEAD~1
```

### 3.3 Cara hanya dokumen (lompati uji — hemat ± 9 detik)

```powershell
$env:NAIK_TANPA_UJI=1
npm run naik -- "docs: perbaiki ejaan"
```

> ⚠️ Hanya untuk berkas dokumen. Kode **wajib** lewat uji.

---

## 4. ⚠️ Jebakan nyata yang sudah saya buktikan

### 4.1 `-m` akan MEMBUANG pesan commit

Ini **bukan teori**. Saya uji langsung:

| Perintah yang dicoba | Yang diterima skrip |
|---|---|
| `npm run naik -- -m "pesan"` | ❌ **kosong** — gagal "Pesan commit wajib" |
| `npm run naik -- "pesan"` | ✅ `"pesan"` |
| `npm run naik -- -k` | ❌ kosong |
| `npm run naik -- a --tanpa-uji` | ⚠️ hanya `"a"` — saklar hilang |

**Sebabnya:** npm 10.9.2 membuang semua argumen yang diawali tanda hubung
sebelum meneruskannya ke skrip.

**Aturannya:**

```
✅ BENAR :  npm run naik -- "pesan perubahan"
✅ BENAR :  npm run naik -- "pesan" kering
❌ SALAH :  npm run naik -- -m "pesan"
❌ SALAH :  npm run naik -- "pesan" --kering
```

### 4.2 Tanda kutip

| Pesan | Perintah |
|---|---|
| Satu kata | `npm run naik -- perbaikan` |
| Ada spasi | `npm run naik -- "perbaiki ringkasan saldo"` |
| Ada tanda kutip di dalam | pakai variabel: `$env:NAIK_PESAN="pesan `"kutip`""; npm run naik` |

---

## 5. Penjaga — apa yang DITOLAK, dengan bukti

Penjaga ada **dua lapis**, dan keduanya sudah diuji:

| Lapis | Berkas | Kapan jalan |
|---|---|---|
| **1** | `tools/naik-github.cjs` | saat `npm run naik` |
| **2** | `.githooks/pre-commit` | saat `git commit` apa pun (termasuk dari VS Code / AI lain) |

### 5.1 Hasil uji penjaga

| Uji | Perintah | Hasil nyata |
|---|---|---|
| Commit langsung berisi string koneksi | `git commit` | ❌ **ditolak**, kode 1 |
| Commit langsung berisi `sk_…` | `git commit` | ❌ **ditolak**, kode 1 |
| Commit dokumen biasa | `git commit` | ✅ lolos, kode 0 |
| Berkas `.env.tes` ikut di-commit | `git commit -f` | ❌ **ditolak** — "berkas tidak boleh masuk repo publik" |
| Rahasia lewat `npm run naik` | `npm run naik` | ❌ **ditolak** + staging dikembalikan |
| Clone baru, penjaga dipasang | `git commit` | ❌ **ditolak** — token `sk_` terdeteksi |

### 5.2 Berkas yang selalu DITOLAK

```
.env              .env.*            uangku-credentials.env     *credentials.env
PIN-UangKu.txt
uangku.html       lab-uang2.html    (memuat data keuangan asli)
data/             backups/
catatanAI.md
```

### 5.3 Pola rahasia yang DITOLAK

| Pola | Artinya |
|---|---|
| `postgresql://` + `user` `:` `sandi` `@` `host` | string koneksi database |
| `Bearer` + kunci ≥ 20 karakter | token API |
| `sk_` + ≥ 16 karakter | kunci Layerbase |
| `gho_` / `ghp_` / `ghs_` + ≥ 20 karakter | token GitHub |
| `github_pat_` + ≥ 20 karakter | token GitHub fine-grained |
| `LB_PIN=` / `LB_API_KEY=` diikuti nilai nyata | isi `.env` bocor |

### 5.4 Yang hanya PERINGATAN (tidak menolak)

PIN asli di baris yang **ditambahkan** → muncul peringatan, commit tetap boleh.
Alasannya: aturan 23 `agents.md` — sebaiknya diganti `<PIN lihat PIN-UangKu.txt>`.

---

## 6. Kalau AI pengembang mengerjakannya

### 6.1 Skenario A — AI di komputer ini (Copilot CLI, Gemini CLI, agent lain)

**Tidak perlu dipasang apa pun.** Kunci sudah ada. Cukup:

```powershell
cd C:\data\UangKu
npm run naik -- "pesan"
```

Yang **wajib** dilakukan AI lebih dulu (kalau baru clone):

```powershell
npm install                          # wajib — node_modules tidak ikut di repo
git config core.hooksPath .githooks  # wajib — penjaga ikut repo tapi TIDAK aktif otomatis
```

> 🔴 Sudah saya buktikan: folder hasil **clone baru** **tidak** punya `core.hooksPath`
> dan **tidak** punya `node_modules`. Ini bukan dugaan.

### 6.2 Skenario B — AI di komputer lain (sandbox, server lain)

Kunci Bapak tidak bisa dipakai di sana. **Ada dua jalan:**

**Jalan 1 — pakai kunci yang sudah ada (tercepat).** Kirim isi `KUNCI-GITHUB.txt`
ke AI itu lewat jalur aman, lalu ia cukup:

```bash
gh auth login --with-token      # tempel token dari KUNCI-GITHUB.txt
gh auth status                  # harus: Logged in ... suwandhih
git clone https://github.com/suwandhih/uangku.git
cd uangku && npm install && git config core.hooksPath .githooks
```

**Jalan 2 — buat token khusus (lebih aman, kunci lama tidak keluar).**
Token di `KUNCI-GITHUB.txt` berlaku untuk **semua repo** Bapak. Kalau mau membatasi:

| # | Langkah | Keterangan |
|---|---|---|
| 1 | Buka https://github.com/settings/personal-access-tokens/new | token *fine-grained* |
| 2 | **Repository access** → *Only select repositories* → `suwandhih/uangku` | jangan "All repositories" |
| 3 | **Permissions** → *Repository permissions* → **Contents: Read and write** | hanya ini yang perlu |
| 4 | **Expiration** → 30 atau 90 hari | jangan "No expiration" |
| 5 | Klik *Generate token*, **salin sekali** (tidak bisa dilihat lagi) | |
| 6 | Kirim ke AI itu **lewat tempat aman** — bukan chat, bukan dokumen, bukan repo | |

**Langkah di komputer AI itu:**

```bash
gh auth login --with-token      # tempel token, lalu Enter + Ctrl+D / Ctrl+Z
gh auth status                  # harus: Logged in ... Token scopes: 'repo'
git clone https://github.com/suwandhih/uangku.git
cd uangku
npm install
git config core.hooksPath .githooks
npm run naik -- "pesan"
```

> Kalau `gh` tidak ada di sana, alternatif tanpa `gh`:
> `git clone https://<TOKEN>@github.com/suwandhih/uangku.git`
> — tetapi cara ini membuat token tersimpan di `.git/config`. **Kurang aman.**

### 6.3 Aturan wajib untuk AI mana pun

| # | Aturan |
|---|---|
| 1 | Jangan `git add -f` berkas `.env` · `data/` · `PIN-UangKu.txt` · `uangku.html` |
| 2 | Jangan `--no-verify` (mematikan penjaga) tanpa izin Bapak |
| 3 | Jangan menulis PIN / kunci / token di dokumen mana pun |
| 4 | Jangan `git push --force` |
| 5 | Jangan membuat cabang tanpa izin — bekerja di `main` |
| 6 | Setelah push, lapor: **commit apa + alamatnya** |

---

## 7. Perintah periksa keadaan

```powershell
cd C:\data\UangKu

git --no-pager status --short                  # apa yang belum naik
git --no-pager log --oneline -3                # 3 commit terakhir
git --no-pager push --dry-run origin main      # bisa push? (tidak mengubah apa pun)
gh auth status                                 # kunci masih berlaku?
git config --get core.hooksPath                # penjaga aktif? harus ".githooks"
```

Hasil yang **benar**:

| Perintah | Keluaran normal |
|---|---|
| `status --short` | kosong (bersih) atau daftar `M`/`A` |
| `push --dry-run` | `Everything up-to-date` |
| `gh auth status` | `✓ Logged in to github.com account suwandhih` |
| `core.hooksPath` | `.githooks` |

---

## 8. Daftar masalah + perbaikan pasti

| Pesan yang muncul | Sebab sebenarnya | Perbaikan pasti |
|---|---|---|
| `Pesan commit wajib` | memakai `-m` | `npm run naik -- "pesan"` tanpa `-m` |
| `X Berkas ... tidak boleh masuk repo publik` | ada berkas terlarang | perbaiki `.gitignore`, ulangi |
| `X Ada RAHASIA di isi berkas` | isi berkas memuat kunci | ganti `<...>`, pindahkan ke `.env` |
| `Uji GAGAL` | ada uji merah | perbaiki dulu; **tidak ada** yang di-commit |
| `Push GAGAL` | jaringan / kunci | commit sudah aman di komputer; ulangi `git push origin main` |
| `fatal: not a git repository` | salah folder | `cd C:\data\UangKu` |
| `Everything up-to-date` | tidak ada perubahan | memang tidak ada yang perlu naik |
| `rejected ... fetch first` | GitHub lebih baru | `git pull --rebase origin main` lalu ulangi |
| `! PERINGATAN — PIN asli` | PIN ditulis di dokumen | ganti `<PIN lihat PIN-UangKu.txt>` |
| `npm: command not found` | Node tidak terpasang | pasang Node 22 dari nodejs.org |

---

## 9. Berkas yang dipakai

| Berkas | Peran |
|---|---|
| `tools/naik-github.cjs` | skrip naik satu perintah |
| `.githooks/pre-commit` | penjaga commit (lapis 2) |
| `package.json` → `"naik"` | pintasan `npm run naik` |
| `naik ke github.md` | **dokumen ini** |
| `.gitignore` | daftar berkas yang tidak boleh masuk repo |
| **`KUNCI-GITHUB.txt`** | 🔑 **username + token + alamat clone** — terpisah, terabaikan git |

---

## 10. Batas yang perlu Bapak tahu (jujur)

| Hal | Keadaan |
|---|---|
| Kunci tidak kedaluwarsa? | Token `gh` bisa dicabut kapan saja. Kalau `gh auth status` gagal → login ulang `gh auth login` |
| Ganti komputer | Ambil kunci dari **`KUNCI-GITHUB.txt`** — alamat clone di dalamnya sudah berisi kunci |
| Berbagi folder UangKu mentah | ⚠️ `KUNCI-GITHUB.txt` **ikut** kalau foldernya disalin (berkasnya ada di folder). Untuk berbagi kode, kirim lewat repo GitHub — **jangan** folder mentah |
| Token di `KUNCI-GITHUB.txt` | berlaku untuk **semua repo** `suwandhih`. Kalau bocor → cabut di https://github.com/settings/tokens |
| Folder baru hasil clone | Penjaga **tidak aktif** sampai `git config core.hooksPath .githooks` dijalankan |
| `npm install` | Wajib di folder hasil clone; `node_modules` tidak ikut repo |
| ⚠️ PIN asli di `panduan.md` | **Masih ada** di riwayat repo publik — menunggu keputusan Bapak (lihat bagian 11) |

---

## 11. ⚠️ Satu hal yang menunggu keputusan Bapak

**PIN asli sudah terlanjur masuk repo publik** sejak commit sebelum 28 Nov 2026.

| Berkas | Keadaan |
|---|---|
| `agents.md` | ✅ sudah dibersihkan 28 Nov |
| `CHANGELOG.md` | ✅ sudah dibersihkan 28 Nov |
| `panduan.md` baris 356 | ⚠️ **masih memuat PIN asli** |

Menghapus di commit baru **tidak** menghilangkan dari riwayat — commit lama tetap bisa dibaca.

| # | Pilihan | Akibat |
|---|---|---|
| **A** | Biarkan | risiko kecil–sedang; PIN tidak dicari orang |
| **B** | Bersihkan `panduan.md` + **ganti PIN** (`.env` + secret Cloudflare) | PIN lama mati; Bapak perlu tahu PIN baru |
| **C** | Tulis ulang riwayat (`git filter-repo`) | bersih total; **semua hash commit berubah** |

> 🔴 **Aturan 10 `agents.md`:** PIN **tidak boleh** diganti tanpa perintah Bapak.
> Jadi B dan C **menunggu keputusan Bapak** — AI tidak memutuskan sendiri.