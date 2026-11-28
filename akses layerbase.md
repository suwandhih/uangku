# 🔐 Akses UangKu → Layerbase (`sage.cloud.layerbase.dev`)

> **Untuk:** AI / siapa pun yang perlu tahu **bagaimana PIN dan alamat diproses** di UangKu.
> **Dibuat:** 28 November 2026 · **Status:** ✅ sudah diuji langsung ke server (bukan teori)
> **Sumber kode:** `uangku-cloud.html` + `cloudflare/worker.js`

---

## 1. Alur sebenarnya (bukan "password")

```mermaid
flowchart LR
    A["PIN + Alamat<br/>(diketik Bapak)"] --> B["localStorage<br/>uangku.pin · uangku.alamat"]
    B --> C["panggilServer()<br/>POST JSON"]
    C --> D["Cloudflare Worker<br/>uangku-api"]
    D -->|pin == env.PIN?| E["Layerbase<br/>sage.cloud.layerbase.dev"]
    E --> F["data bulan/fund/tag/tx"]
```

| Hal | Kenyataan |
|---|---|
| Akun / password | ❌ **Tidak ada** |
| PIN | **Satu kunci** untuk semua perintah |
| PIN dicek di mana | **Di Worker** (`env.PIN`) — bukan di Layerbase, bukan di halaman |
| Kotak **"Alamat server"** | Diisi **alamat Worker** (`https://uangku-api.suwandhih.workers.dev`), **BUKAN** `sage.cloud.layerbase.dev` |
| `sage.cloud.layerbase.dev` dipakai siapa | **Hanya Worker** (`env.LB_API_HOST`) — tidak pernah sampai ke browser |
| Kunci Layerbase (`LB_API_KEY`) | **Secret Cloudflare** — tidak pernah sampai ke browser |

> 🔴 `LB_API_KEY` dan `LB_PIN` hanya ada di `.env` (PC) dan secret Cloudflare. **Jangan** ditaruh di HTML.

---

## 2. Hasil uji (28 Nov 2026)

| Uji | Hasil |
|---|---|
| PIN salah | `401 · PIN salah` ✅ ditolak |
| PIN benar → `bulan` | `200 · 6 bulan` (2026-11 … 2026-06) ✅ |
| Lanjut → `dashboard` | 18 fund · 15 tag · transaksi bulan berjalan terbaca ✅ |

---

## 3. Script halaman (`uangku-cloud.html`)

### 3.1 Ganti isi `CLOUD` + pengirim permintaan

`uangku-cloud.html` baris ± 732.

```javascript
var CLOUD = {
  pin: (function () { try { return localStorage.getItem('uangku.pin') || ''; } catch (e) { return ''; } })(),
  alamat: (function () {
    try { return localStorage.getItem('uangku.alamat') || 'https://uangku-api.suwandhih.workers.dev'; }
    catch (e) { return 'https://uangku-api.suwandhih.workers.dev'; }
  })(),
  bulanMaks: 6
};

function simpanCloud() {
  try {
    localStorage.setItem('uangku.pin', CLOUD.pin);
    localStorage.setItem('uangku.alamat', CLOUD.alamat);
  } catch (e) { /* diam */ }
}

function panggilServer(aksi, tambahan) {
  var isi = { pin: CLOUD.pin, aksi: aksi };
  if (tambahan) { for (var k in tambahan) { if (tambahan.hasOwnProperty(k)) isi[k] = tambahan[k]; } }
  return fetch(CLOUD.alamat, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(isi)
  }).then(function (r) {
    return r.json().then(function (j) {
      if (r.status === 401) throw new Error('PIN salah');
      if (!j.ok) throw new Error(j.error || ('Gagal (HTTP ' + r.status + ')'));
      return j;
    });
  }).catch(function (e) {
    if (e && e.message) throw e;
    throw new Error('Tidak bisa menghubungi server');
  });
}
```

### 3.2 Muat data setelah PIN lolos

`uangku-cloud.html` baris ± 2759.

```javascript
function muatDariServer() {
  return panggilServer('bulan', { batas: CLOUD.bulanMaks }).then(function (r) {
    var daftar = r.data;
    if (!daftar.length) throw new Error('Belum ada data di server');
    return panggilServer('dashboard', { bulan: daftar });
  }).then(function (r) {
    BULAN = r.data;
    BULAN_ASLI = null;
    idxBulan = 0;
    if (!FUND().some(function (f) { return f.nama === fundSaring; })) fundSaring = FUND_AWAL;
    SIAP = true;
    gambarUlang();
    return true;
  });
}
```

### 3.3 Tombol "Simpan & sambung"

`uangku-cloud.html` baris ± 2801.

```javascript
function pasangGerbang() {
  var g = document.getElementById('gerbang');
  var ge = document.getElementById('gerbangPesan');
  document.getElementById('gPin').value = CLOUD.pin;
  document.getElementById('gAlamat').value = CLOUD.alamat;

  document.getElementById('gMasuk').addEventListener('click', function () {
    CLOUD.pin = document.getElementById('gPin').value.trim();
    CLOUD.alamat = document.getElementById('gAlamat').value.trim() || CLOUD.alamat;
    ge.className = 'gerbang-pesan tampil';
    ge.textContent = t('Menyambung…');
    simpanCloud();
    muatDariServer().then(function () {
      g.hidden = true;
      document.getElementById('tabs').hidden = false;
      document.querySelector('.head').hidden = false;
      tampil('dash');
      ge.className = 'gerbang-pesan';
    }).catch(function (e) {
      ge.className = 'gerbang-pesan tampil salah';
      ge.textContent = e.message;
    });
  });
}
```

### 3.4 Gerbang HTML-nya

`uangku-cloud.html` baris ± 396.

```html
<div id="gerbang">
  <div class="gerbang-kartu">
    <div class="gerbang-judul">UangKu</div>
    <div class="gerbang-ket">Masukkan PIN untuk menyambung ke server.</div>
    <label class="gerbang-label">PIN</label>
    <input id="gPin" type="text" class="sandi" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="PIN akses">
    <label class="gerbang-label">Alamat server</label>
    <input id="gAlamat" type="text" autocomplete="off">
    <button id="gMasuk" class="gerbang-tombol">Simpan &amp; sambung</button>
    <div class="gerbang-pesan" id="gerbangPesan"></div>
  </div>
</div>
```

> ⚠️ Kolom PIN **sengaja** `type="text"` + kelas `.sandi` (disamarkan CSS). Kalau `type="password"`,
> Chrome menawarkan "Save password?" — dan UangKu **tidak punya akun**. Bug nyata 15 Okt 2026.

### 3.5 Saat halaman dibuka — PIN tersimpan = langsung masuk

`uangku-cloud.html` baris ± 2320.

```javascript
pasangGerbang();

if (CLOUD.pin) {
  muatDariServer().then(function () {
    document.getElementById('gerbang').hidden = true;
    document.getElementById('tabs').hidden = false;
    document.querySelector('.head').hidden = false;
    tampil('dash');
  }).catch(function (e) {
    document.getElementById('gerbangPesan').className = 'gerbang-pesan tampil salah';
    document.getElementById('gerbangPesan').textContent = e.message;
  });
}
```

---

## 4. Sisi Worker (`cloudflare/worker.js`)

### 4.1 Pintu masuk — PIN dicek di sini

`worker.js` baris ± 1045.

```javascript
if (!env.PIN || isi.pin !== env.PIN) return balas({ ok: false, error: "PIN salah" }, 401);
```

Urutan lengkapnya:

```javascript
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "POST") return balas({ ok: false, error: "Gunakan POST" }, 405);

    const teksIsi = await request.text();
    if (teksIsi.length > 20000) return balas({ ok: false, error: "Permintaan terlalu besar" }, 413);

    let isi;
    try { isi = JSON.parse(teksIsi); } catch (e) { return balas({ ok: false, error: "Bukan JSON" }, 400); }

    if (!env.PIN || isi.pin !== env.PIN) return balas({ ok: false, error: "PIN salah" }, 401);

    const skema = skemaValid(env);
    if (!skema) return balas({ ok: false, error: "Konfigurasi skema salah" }, 500);

    try {
      switch (isi.aksi) {
        case "bulan":      return await aksiBulan(env, skema, isi);
        case "dashboard":  return await aksiDashboard(env, skema, isi);
        // … aksi lain
        default:
          return balas({ ok: false, error: "Perintah tidak dikenal" }, 400);
      }
    } catch (e) {
      return balas({ ok: false, error: "Gagal: " + e.message }, 502);
    }
  }
};
```

### 4.2 Jalan ke Layerbase — di sinilah `sage.cloud.layerbase.dev` dipakai

`worker.js` baris ± 119.

```javascript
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
  if (!r.ok) throw new Error(isi.error || ("Layerbase " + r.status));
  return isi.rows || [];
}

/** Jalankan beberapa perintah sebagai SATU kesatuan (atomik). */
async function jalankanSekaligus(env, daftar) {
  const sql = "BEGIN;\n" + daftar.join(";\n") + ";\nCOMMIT;";
  return jalankanSQL(env, sql);
}
```

---

## 5. Nilai lingkungan yang dipakai

| Nama | Dipakai siapa | Isi | Tempat simpan |
|---|---|---|---|
| `PIN` | Worker | PIN akses Bapak | secret Cloudflare (`wrangler secret put PIN`) |
| `LB_API_HOST` | Worker | `https://sage.cloud.layerbase.dev` | secret Cloudflare |
| `LB_DB_ID` | Worker | id database `uangku` | secret Cloudflare |
| `LB_API_KEY` | Worker | kunci `sk_…` / token bearere | secret Cloudflare |
| `LB_PIN` | alat PC | PIN yang sama, untuk alat uji | `.env` (PC) — **di-ignore git** |
| `LB_OWNER_URL` | alat PC | string koneksi Postgres langsung | `.env` (PC) — **di-ignore git** |

> 🔴 **Aturan:** `PIN` ada di **DUA tempat** — `.env` (`LB_PIN`) dan secret Cloudflare (`PIN`).
> Kalau diganti, **keduanya harus diganti**, kalau tidak Bapak tidak bisa masuk.

---

## 6. Cara menguji tanpa browser

```javascript
// node akses-uji.cjs — PIN dibaca dari .env, jangan ditulis di kode
const fs = require('fs');
const env = {};
fs.readFileSync('.env', 'utf8').split(/\r?\n/).forEach((l) => {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
});

const CLOUD = { pin: env.LB_PIN, alamat: 'https://uangku-api.suwandhih.workers.dev' };

fetch(CLOUD.alamat, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ pin: CLOUD.pin, aksi: 'bulan', batas: 6 })
}).then((r) => r.json()).then((j) => console.log(j));
```

Yang harus terlihat: `{"ok":true,"data":["2026-11", ...]}`.

---

## 7. Kesalahan yang sering terjadi

| Gejala | Sebab | Perbaikan |
|---|---|---|
| `PIN salah` padahal PIN benar | `.env` (`LB_PIN`) dan secret Cloudflare (`PIN`) **beda** | samakan keduanya |
| `Gagal (HTTP 405)` | memakai `GET` — Worker hanya menerima `POST` | pakai `POST` + `Content-Type: application/json` |
| `Tidak bisa menghubungi server` | kolom "Alamat server" diisi alamat Layerbase | isi alamat **Worker** |
| `PIN salah` muncul di gerbang saat PIN tersimpan | PIN lama tersimpan di `localStorage` | ketik PIN baru → **Simpan & sambung** |
| `Layerbase 401/403` | `LB_API_KEY` salah / kedaluwarsa | ganti secret di Cloudflare |
| Data kosong tapi tidak ada galat | `LB_DB_ID` / skema salah | periksa `LB_DB_ID` + `skemaValid` |

---

## 8. Catatan keamanan

| # | Hal |
|---|---|
| 1 | PIN kini bisa **menulis** (catat · ubah · batalkan), bukan lagi baca saja — **jangan bagikan tautannya** |
| 2 | PIN dikirim sebagai **JSON body**, bukan di URL — tidak tersimpan di log akses |
| 3 | Tidak ada SQL dari browser — Worker hanya menerima **nama perintah** |
| 4 | Setiap tulis wajib masuk `audit_log` (aturan C6 rollback) |
| 5 | PIN disimpan hanya di `localStorage` perangkat itu |
| 6 | 🔴 **Jangan ganti PIN tanpa perintah Bapak** (aturan 10 `agents.md`) |