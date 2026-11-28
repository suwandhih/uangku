// Preview lokal: hanya sajikan halaman publik UangKu, bukan seluruh isi repo.
const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT harus berupa nomor port yang valid.");
}

const halaman = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/uangku-cloud", "uangku-cloud.html"],
  ["/uangku-cloud.html", "uangku-cloud.html"],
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

  const namaBerkas = halaman.get(pathname);
  if (!namaBerkas) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Tidak ditemukan.");
    return;
  }

  try {
    const isi = await readFile(path.join(root, namaBerkas), 'utf8');
    const halamanLokal = namaBerkas === 'uangku-cloud.html'
      ? isi.replace('<head>', '<head><meta name="uangku-preview-api" content="/api/uangku">')
      : isi;
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : halamanLokal);
  } catch (error) {
    console.error("Halaman Preview tidak dapat dibaca", { namaBerkas, error });
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Halaman tidak dapat dibuka.");
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Preview UangKu siap di http://0.0.0.0:${port}`);
});
