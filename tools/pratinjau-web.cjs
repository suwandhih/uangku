// Preview lokal: hanya sajikan halaman publik UangKu, bukan seluruh isi repo.
const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT harus berupa nomor port yang valid.");
}

const beranda = { namaBerkas: "index.html", pakaiApiLokal: false };
const halamanUji = { namaBerkas: "uangku-cloud.html", pakaiApiLokal: true };
const halamanAsli = { namaBerkas: "uangku-cloud.html", pakaiApiLokal: false };
const halaman = new Map([
  ["/", beranda],
  ["/index.html", beranda],
  ["/uangku-cloud", halamanUji],
  ["/uangku-cloud.html", halamanUji],
  ["/uangku-asli", halamanAsli],
  ["/uangku-asli.html", halamanAsli],
]);

const server = http.createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Metode tidak didukung.");
    return;
  }

  let pathname;
  try {
    pathname = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    res.writeHead(400);
    res.end("Alamat tidak valid.");
    return;
  }

  const rute = halaman.get(pathname);
  if (!rute) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Tidak ditemukan.");
    return;
  }

  const { namaBerkas, pakaiApiLokal } = rute;
  try {
    const isi = await readFile(path.join(root, namaBerkas), 'utf8');
    const isiHalaman = pakaiApiLokal
      ? isi.replace('<head>', '<head><meta name="uangku-preview-api" content="/api/uangku">')
          .replace('<div class="gerbang-ket">Masukkan PIN untuk menyambung ke server.</div>',
            '<div class="gerbang-ket">Halaman uji: memakai server uji. PIN asli tidak berlaku. ' +
            'Untuk data asli, buka <a href="/uangku-asli">/uangku-asli</a> atau halaman GitHub.</div>')
          .replace('PIN disimpan di perangkat ini saja. Data keuangan tidak ada di dalam berkas ini.',
            'Gunakan hanya PIN uji. PIN uji tidak disimpan di peramban.')
      : isi;
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : isiHalaman);
  } catch (error) {
    console.error("Halaman Preview tidak dapat dibaca", { namaBerkas, error });
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Halaman tidak dapat dibuka.");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Preview UangKu siap di http://0.0.0.0:${port}`);
});
