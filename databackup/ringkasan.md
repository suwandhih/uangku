# Cadangan Server UangKu — 2026 11 30 10 34 03

Sumber: `uangku-plus-pond-pooler.sage.cloud.layerbase.dev` · database `uangku` · skema `uangku`

## Jumlah baris per tabel

| Tabel | Baris sidik jari | Baris hasil pulih | Cocok |
|---|---:|---:|---|
| ai_analyses | 1 | 1 | ✅ |
| ai_knowledge | 118 | 118 | ✅ |
| app_settings | 4 | 4 | ✅ |
| audit_log | 2331 | 2331 | ✅ |
| investments | 7 | 7 | ✅ |
| journals | 134 | 134 | ✅ |
| monthly_snapshots | 243 | 243 | ✅ |
| recurring | 63 | 63 | ✅ |
| shopping_list | 43 | 43 | ✅ |
| source_funds | 21 | 21 | ✅ |
| tags | 24 | 24 | ✅ |
| tax_config | 1 | 1 | ✅ |
| transactions | 2410 | 2410 | ✅ |
| users | 2 | 2 | ✅ |
| wishlist | 7 | 7 | ✅ |

Uji pulih: ✅ **SEMUA Tabel COCOK** — berkas SQL sudah dijalankan ke skema uji, isinya dibandingkan dengan sumber, lalu skema uji dihapus.

## Transaksi per bulan

| Bulan | Jumlah |
|---|---:|
| 2025-10 | 43 |
| 2025-11 | 45 |
| 2025-12 | 43 |
| 2026-01 | 44 |
| 2026-02 | 57 |
| 2026-03 | 55 |
| 2026-04 | 63 |
| 2026-05 | 74 |
| 2026-06 | 297 |
| 2026-07 | 388 |
| 2026-08 | 333 |
| 2026-09 | 308 |
| 2026-10 | 345 |
| 2026-11 | 313 |
| 2026-12 | 1 |
| 2027-09 | 1 |

> Bulan **2026-12** dan **2027-09** hanya berisi 2 transaksi rutin lama yang **sudah dihapus**
> (`deleted_at` terisi). Transaksi aktif terakhir = **November 2026**.

## Debit & kredit per fund (seluruh transaksi aktif)

| id | Fund | Baris | Debit | Kredit |
|---:|---|---:|---:|---:|
| 1 | Superbank | 1425 | 271.995.560,97 | 231.576.009,41 |
| 2 | Dana Sopir | 37 | 14.914.829,66 | 14.912.431,93 |
| 3 | SeaBank | 332 | 36.679.295,00 | 36.672.712,00 |
| 4 | ShopeePay | 12 | 210.015,00 | 199.850,00 |
| 5 | GoPay | 1 | 0,00 | 21.500,00 |
| 6 | OVO | 1 | 0,00 | 15,00 |
| 7 | Deposito | 3 | 30.000.000,00 | 0,00 |
| 8 | Celengan | 199 | 9.075.953,24 | 10.081.972,92 |
| 9 | Rumah (nonaktif) | 0 | 0,00 | 0,00 |
| 10 | Tunai | 26 | 390.000,00 | 390.000,00 |
| 11 | BCA tabungan | 31 | 53.849.195,49 | 53.880.000,00 |
| 12 | BCA Saham | 3 | 243.000,00 | 240.000,00 |
| 13 | Tabungan wich (nonaktif) | 0 | 0,00 | 0,00 |
| 14 | Tabungan A | 178 | 1.652.660,16 | 1.613.549,03 |
| 15 | Tabungan B | 19 | 20.023.047,69 | 20.006.404,61 |
| 16 | Tabungan C | 9 | 1.018.401,20 | 3.680,23 |
| 17 | Tabungan D | 0 | 0,00 | 0,00 |
| 18 | Tabungan E | 0 | 0,00 | 0,00 |
| 19 | Sopir pinjam uang | 5 | 575.000,00 | 250.000,00 |
| 20 | Dana swn | 26 | 8.120.083,42 | 7.202.898,08 |
| 21 | Tabungan C (nonaktif) | 0 | 0,00 | 0,00 |

## Sidik jari tabel (sha256)

Dipakai untuk membuktikan server baru **identik** dengan yang ini: jalankan alat yang sama
terhadap server baru, lalu bandingkan nilai di bawah.

```
ai_analyses          438594fb136b297bbe265e769c30371daa411969e5348faaa86591c20ab0b5f4
ai_knowledge         31b5463056bcee275bae17fffd3b1e6916e785761186b9111be9c3f5e06d6bfa
app_settings         40ef6820412f5a765f1f4b0782d651af01b0675b4f1d9e00f7bcfb05e207e28d
audit_log            9173d24ccd189f3ff66630677f0cef81f0f42813e91468fa03f55bc2eea9cf94
investments          bece5444637ac01aa057ee877ac513f6d6844af6a89c6e38b85e2e8ce8408032
journals             90558a0ded326fa2763ff82e69d8446e98c64a92efbc5f13f828b06e7ac1e66a
monthly_snapshots    2f478c9e75d4eaf403b6463ae679ee002e40f784a4e35c29dc1cbe799760571b
recurring            f3f872a39262505e8f72b4f4e1d2abdb61d21a15659f35ef4e08078e63c1fccd
shopping_list        ff0804b2384e80016df83ee565432d12556a0be13e4914e1c71f0960d559b04b
source_funds         2ac3ebd8706b5c3bd0cbfea0c111fd5476eba1996ec1d36d629abfa82e2eecf9
tags                 31d1dd5150d11a47d8555306155389b9b81182cb89ae734149981e3b9e66d49f
tax_config           7cab3ae3c6ba5427e2a9297c7f05a769ae15a730de69eaf821f762459fb43af7
transactions         10a7cb60f7a1b95f8a46405962497c3e9dcce0a9a66eaca5a750a8bb3c19187a
users                87abd44a67f9a003c3edd33fdbdbb7287d699c213a8ce245a6e52021d71f6a18
wishlist             4168dda69a65624f47a542d724f89c1542001e42f0cea8c6dc4a7289c977026f
```

## Berkas yang dihasilkan

| Berkas | Kegunaan |
|---|---|
| `uangku-server.sql` | Seluruh struktur + seluruh data. **Ini yang dipulihkan ke server baru** |
| `uangku-server.json` | Data mentah per tabel + sidik jari (untuk alat pemeriksa) |
| `ringkasan.md` | Laporan ini |
| `CARA-PULIHKAN.md` | Langkah memulihkan ke server baru |
| `.env.contoh-server-baru` | Contoh isi `.env` untuk server baru |

---

🔒 **Folder ini memuat data keuangan asli + kata sandi pengguna.** Sudah dikecualikan dari
GitHub (`.gitignore` → `backups/`). **Jangan dibagikan** dan jangan di-commit.
