/* Sisipan layar cloud Rutin. Penanda memungkinkan pembaruan tanpa menulis ulang layar lain. */
const { FORM_RUTIN, GAYA_FORM_RUTIN, SKRIP_FORM_RUTIN } = require('./form-rutin.cjs');

function sisipRutin(html) {
  let hasil = html.replace(/<!-- mulai:cloud-rutin -->[\s\S]*?<!-- akhir:cloud-rutin -->|\/\* mulai:cloud-rutin \*\/[\s\S]*?\/\* akhir:cloud-rutin \*\//g, '');
  function sebelum(penanda, tambahan, markup = false) {
    const [pertama, kedua] = hasil.matchAll(typeof penanda === 'string'
      ? new RegExp(penanda.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : penanda);
    if (!pertama || kedua) {
      throw new Error('Penanda Rutin hilang atau ganda: ' + penanda);
    }
    const awal = markup ? '<!-- mulai:cloud-rutin -->' : '/* mulai:cloud-rutin */';
    const akhir = markup ? '<!-- akhir:cloud-rutin -->' : '/* akhir:cloud-rutin */';
    const posisi = pertama.index;
    const isi = hasil.includes('\r\n') ? tambahan.replace(/\n/g, '\r\n') : tambahan;
    hasil = hasil.slice(0, posisi) + awal + isi + akhir + hasil.slice(posisi);
  }

  sebelum('  <button data-tab="set"', `
  <button type="button" data-tab="rutin"><span class="ti rutin-ikon" aria-hidden="true">🔁<span id="rutinBadge" hidden></span></span><span id="tbRutin">Rutin</span></button>
`, true);
  sebelum('<nav class="tabs" id="tabs" hidden>', `
<main class="body" id="pgRutin" aria-label="Rutin" hidden>
${FORM_RUTIN}
  <div id="rutinIsi"></div>
</main>
`, true);
  sebelum('</head>', `
<style>
.tabs .rutin-ikon{position:relative}
#rutinBadge:not([hidden]){position:absolute;inset-block-start:-5px;inset-inline-start:75%;display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:99px;background:var(--danger);color:var(--bg);font-family:inherit;font-size:11px;font-weight:700;line-height:1}
#pgRutin h2{margin:16px 0 8px;font-size:1rem;line-height:1.4}
.rutin-daftar{list-style:none;padding:0;margin:0}
.rutin-item{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px;padding:12px;overflow-wrap:anywhere}
.rutin-rinci{flex:1 0 100%;color:var(--text2);font-size:.83rem;line-height:1.5}
.rutin-kosong{margin:0;color:var(--text2);font-size:.83rem}
.rutin-halaman{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:16px 0}
#pgRutin .btn-kecil{min-height:44px}
${GAYA_FORM_RUTIN}
</style>
`, true);
  sebelum("  'Bahasa':'Language','Daftar Istilah':'Glossary','Tentang':'About',", `
  'Rutin':'Recurring','Perlu Diproses':'Needs attention','Pengingat':'Reminders','Akan Datang':'Upcoming',
  'Sedang belajar':'Learning','Tetap':'Fixed','Tidak menentu':'Variable','hari lagi':'days left',
  'hari lewat':'days overdue','Hari ini':'Today','Alarm':'Reminder','Tanpa alarm':'No reminder',
  'Tanggal belum tersedia':'No date yet','Perkiraan lama':'Previous estimate',
  'Memuat rutin…':'Loading recurring items…','Rutin tidak bisa dimuat.':'Could not load recurring items.',
  'Coba lagi':'Try again','Belum ada rutin aktif.':'No active recurring items.',
  'Tidak ada di halaman ini.':'None on this page.','Halaman':'Page','Sebelumnya':'Previous','Berikutnya':'Next',
  'alarm aktif':'active reminders',
`);
  sebelum("'pgRiwayat'].forEach(function (id) {", "'pgRutin',");
  sebelum("riwayat: 'pgRiwayat' };", "rutin: 'pgRutin', ");
  sebelum("nama === 'dash' ? 'dash' : (nama === 'tx'", "nama === 'rutin' ? 'rutin' : ");
  sebelum("(nama === 'sub' ? t(sub) : JUDUL[nama]()) +", "nama === 'rutin' ? t('Rutin') : ");
  sebelum("(layar === 'sub' ? t(subNama) : JUDUL[layar]()) +", "layar === 'rutin' ? t('Rutin') : ");
  sebelum("  document.getElementById('tbDash').textContent = t('Dashboard');", `
  document.getElementById('tbRutin').textContent = t('Rutin');
  document.getElementById('pgRutin').setAttribute('aria-label', t('Rutin'));
  tampilAlarmRutin();
`);
  sebelum("  else if (layar === 'riwayat') gbrRiwayat();", `
  else if (layar === 'rutin') gbrRutin();
`);
  // Sisipkan parameter juga saat membangun ulang dari halaman publik yang lebih lama.
  sebelum(/(?<=function muatDariServer\()(?=\) \{)/g, 'nomorRutin');
  sebelum(/    gambarUlang\(\);(?=\r?\n    return true;)/g, `
    muatRutin(Number.isSafeInteger(nomorRutin) ? nomorRutin : 1);
`);
  sebelum("var layar = 'dash';", BLOK_RUTIN + SKRIP_FORM_RUTIN);
  return hasil;
}

const BLOK_RUTIN = String.raw`
/* Worker menentukan tanggal, status, dan total alarm lintas halaman. */
var daftarRutin = { hasil: null, gagal: false, nomor: 1, versi: 0, alarm: 0 };
var BAGIAN_RUTIN = [
  { status: 'perlu', judul: 'Perlu Diproses', ikon: '🔴' },
  { status: 'pengingat', judul: 'Pengingat', ikon: '⏰' },
  { status: 'akan', judul: 'Akan Datang', ikon: '🟢' }
];

function tampilAlarmRutin() {
  var lencana = document.getElementById('rutinBadge');
  var jumlah = daftarRutin.alarm;
  lencana.hidden = jumlah === 0;
  lencana.textContent = jumlah > 0 ? String(jumlah) : '';
  var tombol = lencana.closest('button');
  if (jumlah > 0) tombol.setAttribute('aria-label', t('Rutin') + ', ' + jumlah + ' ' + t('alarm aktif'));
  else tombol.removeAttribute('aria-label');
}

/* Dipanggil juga saat muatDariServer memuat ulang data sesudah jurnal berubah. */
function muatRutin(nomor) {
  var versi = ++daftarRutin.versi;
  daftarRutin.hasil = null;
  daftarRutin.gagal = false;
  daftarRutin.nomor = nomor;
  if (layar === 'rutin') gbrRutin();
  return panggilServer('rutin', { halaman: nomor, batas: 50 }).then(function (r) {
    if (versi !== daftarRutin.versi) return;
    var h = r.halaman;
    if (!Array.isArray(r.item) || !h || h.nomor !== nomor || !Number.isSafeInteger(h.batas) || h.batas < 1 ||
        !Number.isSafeInteger(h.total) || h.total < 0 || (h.berikutnya !== null && h.berikutnya !== nomor + 1) ||
        !Number.isSafeInteger(r.jumlahAlarm) || r.jumlahAlarm < 0) {
      throw new Error('Data rutin tidak sah');
    }
    if (nomor > 1 && (nomor - 1) * h.batas >= h.total) return muatRutin(1);
    daftarRutin.hasil = r;
    daftarRutin.alarm = r.jumlahAlarm;
    tampilAlarmRutin();
    if (layar === 'rutin') gbrRutin();
  }).catch(function () {
    if (versi !== daftarRutin.versi) return;
    daftarRutin.hasil = null;
    daftarRutin.gagal = true;
    if (nomor === 1) { daftarRutin.alarm = 0; tampilAlarmRutin(); }
    if (layar === 'rutin') gbrRutin();
  });
}

function tanggalRutinHTML(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  var tanggal = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(tanggal.getTime()) || tanggal.toISOString().slice(0, 10) !== iso) return '';
  return '<time datetime="' + iso + '">' + esc(tanggal.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'id-ID', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
  })) + '</time>';
}

function kartuRutin(r) {
  var belajar = r.perkiraan && r.perkiraan.status === 'belajar';
  var tanggal = tanggalRutinHTML(r.tanggal);
  var rinci = [t(r.prediction_mode === 'auto' ? 'Tidak menentu' : 'Tetap')];
  if (belajar) {
    rinci.push(t('Sedang belajar') + ' (' + Number(r.perkiraan.jumlahPembelian) + '/' + Number(r.perkiraan.minimumPembelian) + ')');
    var lama = tanggalRutinHTML(r.next_order_date);
    if (lama) rinci.push(t('Perkiraan lama') + ': ' + lama);
  } else {
    rinci.push(tanggal || t('Tanggal belum tersedia'));
    if (tanggal && Number.isInteger(r.sisaHari)) {
      if (r.sisaHari === 0) rinci.push(t('Hari ini'));
      else rinci.push(Math.abs(r.sisaHari) + ' ' + t(r.sisaHari > 0 ? 'hari lagi' : 'hari lewat'));
    }
  }
  rinci.push(r.match_key ? 'Keterangan: ' + esc(r.keteranganTertaut || r.match_key) : 'Belum dihubungkan ke nama');
  var bayar = r.pembayaranTerakhir;
  var terakhir = tanggalRutinHTML(bayar ? bayar.tanggal : r.last_paid_date);
  if (terakhir) {
    var selisih = bayar && bayar.selisih != null ? Number(bayar.selisih) : 0;
    rinci.push('Terakhir dibayar ' + terakhir + (selisih ? ', ' + (selisih > 0 ? 'terlambat ' : 'lebih awal ') + Math.abs(selisih) + ' hari' : ''));
  }
  var alarm = Number(r.remind_before_days);
  rinci.push(alarm > 0 ? t('Alarm') + ' H-' + alarm : t('Tanpa alarm'));
  var jumlah = Number(r.amount) * (r.price_mode === 'total' ? 1 : Number(r.qty == null ? 1 : r.qty));
  var id = Number(r.id);
  var nama = esc(r.name);
  return '<li class="card rutin-item"><button type="button" class="rutin-nama" data-rutin-bayar="' + id + '">' +
    nama + '</button><b class="mono">' + (Number.isFinite(jumlah) ? 'Rp ' + rp2(jumlah) : '—') +
    '</b><div class="rutin-rinci">' + rinci.join(' · ') + '</div><div class="rutin-aksi">' +
    '<button type="button" class="btn-kecil" data-rutin-bayar="' + id + '" aria-label="Bayar ' + nama + '">Bayar</button>' +
    '<button type="button" class="btn-kecil" data-rutin-ubah="' + id + '" aria-label="Ubah ' + nama + '">Ubah</button></div></li>';
}

function gbrRutin() {
  var wadah = document.getElementById('rutinIsi');
  var r = daftarRutin.hasil;
  if (daftarRutin.gagal) {
    wadah.innerHTML = '<div class="empty" role="alert">' + t('Rutin tidak bisa dimuat.') + '<br>' +
      '<button type="button" class="btn-kecil" id="rutinCoba">' + t('Coba lagi') + '</button></div>';
    document.getElementById('rutinCoba').addEventListener('click', function () { muatRutin(daftarRutin.nomor); });
    return;
  }
  if (!r) {
    wadah.innerHTML = '<div class="empty" role="status">' + t('Memuat rutin…') + '</div>';
    return;
  }
  var h = r.halaman.total === 0 ? '<div class="empty">' + t('Belum ada rutin aktif.') + '</div>' : '';
  h += BAGIAN_RUTIN.map(function (bagian) {
    var item = r.item.filter(function (entri) { return entri.status === bagian.status; });
    return '<section aria-labelledby="rutin-' + bagian.status + '"><h2 id="rutin-' + bagian.status +
      '"><span aria-hidden="true">' + bagian.ikon + '</span> ' + t(bagian.judul) + '</h2>' +
      (item.length ? '<ul class="rutin-daftar">' + item.map(kartuRutin).join('') + '</ul>' :
        '<p class="rutin-kosong">' + t('Tidak ada di halaman ini.') + '</p>') + '</section>';
  }).join('');
  if (r.halaman.nomor > 1 || r.halaman.berikutnya !== null) {
    h += '<div class="rutin-halaman"><button type="button" class="btn-kecil" id="rutinMundur"' +
      (r.halaman.nomor > 1 ? '' : ' disabled') + '>' + t('Sebelumnya') + '</button><span role="status">' +
      t('Halaman') + ' ' + Number(r.halaman.nomor) + ' / ' + Math.max(1, Math.ceil(r.halaman.total / r.halaman.batas)) +
      '</span><button type="button" class="btn-kecil" id="rutinMaju"' +
      (r.halaman.berikutnya !== null ? '' : ' disabled') + '>' + t('Berikutnya') + '</button></div>';
  }
  wadah.innerHTML = h;
  var mundur = document.getElementById('rutinMundur');
  var maju = document.getElementById('rutinMaju');
  if (mundur) mundur.addEventListener('click', function () { muatRutin(r.halaman.nomor - 1); });
  if (maju) maju.addEventListener('click', function () { muatRutin(r.halaman.berikutnya); });
}

`;

module.exports = { sisipRutin };
