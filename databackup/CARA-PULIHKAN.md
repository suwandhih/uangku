# Cara memindahkan UangKu ke server baru

Cadangan ini dibuat dari data server yang **sedang dipakai**. Seluruh data sampai
**November 2026** ikut (3 tabel inti: transaksi, tagihan rutin, saldo awal bulanan).

## 1. Siapkan tempat baru

- Buat **database PostgreSQL** baru (Layerbase / Neon / Supabase / VPS — terserah).
- Catat **alamat lengkap**-nya, bentuknya seperti ini:
  `postgresql://user:sandi@host:5432/nama_database?sslmode=require`

## 2. Pulihkan data — satu perintah

Di komputer ini (tidak perlu memasang apa pun, `pg` sudah ada):

```
node tools\pulihkan-cadangan.cjs "postgresql://user:sandi@host:5432/nama_database?sslmode=require"
```

Alat itu memasang seluruh struktur + data, lalu **membandingkan isi tiap tabel** dengan
cadangan ini. Kalau ada satu baris saja yang tidak cocok, ia berhenti dan memberi tahu —
jadi tidak perlu menebak apakah pemulihannya berhasil.

⚠️ **Pengaman:** kalau di server baru sudah ada skema `uangku` yang berisi data, alat itu
**menolak** menimpa. Kalau memang mau diganti, tambahkan `--timpa` di belakang perintah.

### Cara lain (kalau tidak memakai alat di atas)

```
psql "postgresql://user:sandi@host:5432/nama_database?sslmode=require" -f uangku-server.sql
```

Atau buka `uangku-server.sql` dengan **pgAdmin / DBeaver / TablePlus**, lalu jalankan seluruh isinya.

## 3. Periksa hasilnya

Jumlah baris tiap tabel harus sama dengan tabel di `ringkasan.md` — termasuk
**2.410 transaksi**. Alat di langkah 2 sudah memeriksa ini otomatis.

## 4. Arahkan UangKu ke server baru

1. Isi `.env` (contoh ada di `.env.contoh-server-baru`): alamat, nama database, user, sandi.
2. Kalau server baru **bukan** Layerbase, **Worker Cloudflare perlu penyesuaian** —
   beri tahu saya jenis servernya, akan saya sesuaikan.
3. Kalau tetap Layerbase: perbarui `cloudflare/wrangler.toml` (LB_API_HOST, LB_DB_ID) dan
   `LB_API_KEY` lewat `wrangler secret put`, lalu `npx wrangler deploy -c cloudflare/wrangler.toml`.
4. PIN **tidak diikutkan** di cadangan ini. Ambil dari berkas `PIN-UangKu.txt` —
   PIN harus tetap sama supaya Bapak tidak perlu mengganti apa pun di HP.

## 5. Sesudah pindah

- Buka `uangku-cloud.html` dari HP → catat 1 transaksi percobaan.
- Bandingkan **Dashboard** dengan tabel *Debit & kredit per fund* di `ringkasan.md`.
- Kalau cocok, server lama boleh dilepas (jangan dihapus dulu selama 1–2 minggu).

## Kalau ada masalah

Simpan folder cadangan ini. Selama berkas ini ada, data bisa dipulihkan berapa kali pun.
