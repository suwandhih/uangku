/* Form cloud Rutin: memakai gaya dan data Catat tanpa mengubah draf Catat. */
const FORM_RUTIN = `
  <button type="button" class="btn-utama" id="rutinTambah">Tambah Rutin</button>
  <p id="rutinKabar" role="status" hidden></p>
  <dialog id="rutinDialog" aria-labelledby="rutinJudul">
    <form id="rutinForm">
      <h2 id="rutinJudul"></h2>
      <p id="rutinGalat" role="alert" hidden></p>
      <p id="rutinMuat" role="status" hidden></p>
      <fieldset id="rutinKolom"></fieldset>
      <div class="rutin-aksi">
        <button type="button" class="btn-kecil" id="rutinTutup">Batal</button>
        <button type="submit" class="btn-utama" id="rutinSave" hidden>Save</button>
      </div>
    </form>
  </dialog>`;

const GAYA_FORM_RUTIN = `
.rutin-item .rutin-nama{min-height:44px;padding:0;border:0;background:none;color:var(--text);font:inherit;font-weight:700;text-align:start;text-decoration:underline;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
.rutin-aksi{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#rutinTambah,#rutinSave{min-height:44px}
#rutinDialog{box-sizing:border-box;width:min(36rem,calc(100% - 24px));max-height:85vh;overflow:auto;background:var(--card,var(--bg));color:var(--text);border:1px solid var(--line);border-radius:16px;padding:16px}
#rutinDialog::backdrop{background:rgb(0 0 0 / .55)}
#rutinDialog h2{margin-top:0}
#rutinKolom{border:0;margin:0;padding:0;min-width:0}
#rutinKolom label{display:grid;gap:4px;margin-block:8px}
#rutinDialog [hidden]{display:none}
#rutinDialog .btn-kecil{min-height:44px}
#rutinKolom input,#rutinKolom select{min-height:44px;min-width:0;width:100%;box-sizing:border-box}
#rutinGalat{color:var(--danger);overflow-wrap:anywhere}
#rutinKabar{padding:12px;border:1px solid var(--line);border-radius:10px}
#rutinDialog [aria-invalid="true"]{outline:2px solid var(--danger)}
`;

const SKRIP_FORM_RUTIN = String.raw`
function opsiFormRutin(pilihan, nilai) {
  return pilihan.map(function (p) {
    return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(nilai) ? ' selected' : '') + '>' + esc(p[1]) + '</option>';
  }).join('');
}

function kontrolRutin(label, nama, nilai, pilihan, atribut) {
  var namaHtml = ' name="' + nama + '" ' + (atribut || '');
  return '<label>' + esc(label) + (pilihan
    ? '<select' + namaHtml + '>' + opsiFormRutin(pilihan, nilai) + '</select>'
    : '<input' + namaHtml + ' value="' + esc(nilai == null ? '' : nilai) + '">') + '</label>';
}

function pilihanRutinLama(pilihan, nilai) {
  if (nilai != null && !pilihan.some(function (p) { return String(p[0]) === String(nilai); })) {
    return pilihan.concat([[nilai, String(nilai) + ' (tersimpan)']]);
  }
  return pilihan;
}

function kolomJadwalRutin(r, pilihan) {
  var hari = r.id && r.target_day == null ? [['','Akhir bulan (pengaturan lama)']] : [];
  hari.push([-1,'Akhir bulan']);
  for (var i = 1; i <= 31; i++) hari.push([i, String(i)]);
  var pekan = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'].map(function (nama, i) { return [i + 1, nama]; });
  if (r.frequency === 'weekly' && r.target_day == null) pekan.unshift(['','Ikuti hari jatuh tempo lama']);
  return '<div class="tl-card">' +
    pilihan('Nama rutin', 'name', r.name, null, 'required maxlength="300" autofocus') +
    pilihan('Cari Keterangan transaksi', 'cari_nama', '', null, 'type="search" maxlength="300"') +
    pilihan('Keterangan tertaut', 'match_key', r.match_key || '', [['','Belum dihubungkan']].concat(r.match_key ? [[r.match_key, r.match_key]] : [])) +
    '<button type="button" class="btn-kecil" id="rutinCari">Cari</button> <button type="button" class="btn-kecil" id="rutinNamaLagi" hidden>Muat lebih banyak</button>' +
    '<p id="rutinNamaStatus" role="status"></p>' +
    pilihan('Jenis rutin', 'prediction_mode', r.prediction_mode || 'fixed', [['fixed','Tetap'],['auto','Tidak menentu']]) +
    '<div id="rutinJadwal">' +
    pilihan(t('Frekuensi'), 'frequency', r.frequency || 'monthly', [['daily',t('Harian')],['weekly',t('Mingguan')],['monthly',t('Bulanan')],['yearly',t('Tahunan')]]) +
    pilihan('Interval (setiap berapa siklus)', 'interval', r.interval == null ? 1 : r.interval, null, 'type="number" min="1" step="1" required') +
    pilihan('Hari mingguan', 'hari_mingguan', r.frequency === 'weekly' ? (r.target_day ?? '') : 1, pekan) +
    pilihan(t('Tanggal target'), 'target_day', r.frequency !== 'weekly' ? (r.target_day ?? (r.id ? '' : -1)) : -1, hari) +
    pilihan(t(r.last_paid_date || r.sourceTransactionId ? 'Jatuh tempo berikutnya' : 'Jatuh tempo pertama'), 'next_due_date', r.next_due_date, null,
      'type="date" ' + (r.last_paid_date ? 'disabled' : r.sourceTransactionId ? 'aria-describedby="rutinDasarTanggal"' : 'required')) +
    (r.sourceTransactionId ? '<small id="rutinDasarTanggal">' + esc(t('Jika tanggal dikosongkan, jatuh tempo berikutnya dihitung dari tanggal transaksi dan jadwal di atas.')) + '</small>' : '') +
    (r.last_paid_date ? '<small>Jika jadwal diubah, penyesuaian dimulai dari jatuh tempo berikutnya.</small>' : '') +
    '</div></div>';
}

function kolomPolaRutin(r, pilihan) {
  var dana = [['','Pilih fund']].concat(FUND().map(function (f) { return [f.id, f.nama]; }));
  var tag = [['','Pilih tag']].concat((B() ? B().tag : []).map(function (g) { return [g.nama, g.nama]; }));
  var pengingat = r.remind_before_days == null ? 0 : Number(r.remind_before_days);
  var opsiPengingat = [[0,t('Tanpa')],[1,'H-1'],[2,'H-2'],[3,'H-3']];
  if (pengingat > 3) opsiPengingat.push([pengingat,'H-' + pengingat + ' (tersimpan)']);
  var tagTujuan = r.transfer_target_tag || 'Transfer';
  return '<div class="tl-card"><h3>Pola jurnal</h3>' +
    pilihan('Arah jurnal utama', 'arah', r.arah || '', [['','Pilih arah'],['K','Pengeluaran'],['D','Penerimaan']], 'required') +
    pilihan('Fund utama', 'source_fund_id', r.source_fund_id ?? '', pilihanRutinLama(dana, r.source_fund_id), 'required') +
    pilihan('Tag utama', 'tag', r.tag || '', pilihanRutinLama(tag, r.tag), 'required') +
    pilihan('Jumlah (Rp)', 'amount', r.amount, null, 'type="number" min="0" max="1000000000" step="any" required') +
    pilihan('Kuantitas', 'qty', r.qty ?? 1, null, 'type="number" min="1" step="1" required') +
    pilihan('Jenis jumlah', 'price_mode', r.price_mode || 'per_unit', [['per_unit','Per unit'],['total','Total']]) +
    pilihan('Fund tujuan (baris lawan, opsional)', 'transfer_target_fund_id', r.transfer_target_fund_id ?? '',
      [['','Tanpa baris lawan']].concat(pilihanRutinLama(dana, r.transfer_target_fund_id).slice(1))) +
    pilihan('Tag tujuan', 'transfer_target_tag', tagTujuan, pilihanRutinLama(tag, tagTujuan), 'required') +
    '<small>Tag Bunga menambahkan baris Pajak bila memenuhi aturan pajak.</small>' +
    pilihan(t('Pengingat'), 'remind_before_days', pengingat, opsiPengingat) + '</div>';
}

function pasangFormRutin() {
  var dialog = document.getElementById('rutinDialog');
  var form = document.getElementById('rutinForm');
  var kolom = document.getElementById('rutinKolom');
  var judul = document.getElementById('rutinJudul');
  var galat = document.getElementById('rutinGalat');
  var muat = document.getElementById('rutinMuat');
  var kabar = document.getElementById('rutinKabar');
  var save = document.getElementById('rutinSave');
  var tutup = document.getElementById('rutinTutup');
  var sibuk = false;
  var kirim = null;
  var generasi = 0;

  function pesanGalat(teks) { galat.textContent = t(teks); galat.hidden = !teks; }
  function kunci(nilai) {
    sibuk = nilai;
    kolom.disabled = save.disabled = tutup.disabled = nilai;
    form.setAttribute('aria-busy', String(nilai));
  }
  function buka(teks) {
    ++generasi;
    judul.textContent = t(teks);
    kolom.innerHTML = '';
    kolom.onchange = null;
    pesanGalat('');
    muat.hidden = kabar.hidden = save.hidden = true;
    kirim = null;
    if (!dialog.open) dialog.showModal();
  }
  function jalankan(aksi, isi) {
    if (sibuk) return;
    pesanGalat('');
    kunci(true);
    panggilServer(aksi, isi).then(function (hasil) {
      kabar.textContent = t(aksi === 'rutinSimpan' ? 'Rutin tersimpan.' : 'Rutin dinonaktifkan.');
      kabar.hidden = false;
      kunci(false);
      dialog.close();
      if (!isi.source_transaction_id) return muatRutin(daftarRutin.nomor);
      document.getElementById('rutinTambah').focus();
      var idBaru = Number(hasil.id);
      return muatDariServer(1, idBaru).catch(function () {
        kabar.textContent = t('Rutin tersimpan, tetapi daftar Transaksi belum dimuat ulang. Muat ulang aplikasi untuk memperbaruinya.');
        return muatRutinBaru(idBaru);
      });
    }, function (e) { pesanGalat(e.message); kunci(false); });
  }

  function ubah(r) {
    var dariTransaksi = Boolean(r.sourceTransactionId);
    buka(dariTransaksi ? 'Rutin dari Transaksi' : r.id ? 'Ubah Rutin' : 'Tambah Rutin');
    var catatan = dariTransaksi ? '<p>' +
      esc(t('Transaksi tanggal {tanggal} dicatat sebagai pembayaran pertama; setelah itu koreksi lewat batalkan lalu catat kembali dari Rutin.'))
        .replace('{tanggal}', function () { return tanggalRutinHTML(r.tanggalTransaksi); }) +
      '</p><p id="rutinTelat" class="err" role="status" hidden></p>' : '';
    kolom.innerHTML = catatan + kolomJadwalRutin(r, kontrolRutin) + kolomPolaRutin(r, kontrolRutin) + (r.id
      ? '<button type="button" class="btn-kecil" id="rutinNonaktif">Nonaktifkan</button>' : '');
    save.hidden = false;
    kolom.querySelector('[name="name"]').focus();
    var el = form.elements;
    var lagi = document.getElementById('rutinNamaLagi');
    var statusNama = document.getElementById('rutinNamaStatus');
    var nomorNama = null, versiNama = 0, cariNama = '';
    function muatNama(halaman) {
      var versi = ++versiNama, sesi = generasi;
      if (halaman === 1) cariNama = el.cari_nama.value;
      var payload = { cari: cariNama, halaman: halaman, batas: 20 };
      if (r.id) payload.id = Number(r.id);
      statusNama.textContent = 'Memuat Keterangan…';
      lagi.disabled = true;
      panggilServer('rutinNamaTransaksi', payload).then(function (hasil) {
        if (versi !== versiNama || sesi !== generasi || !dialog.open) return;
        var dipilih = el.match_key.value;
        var label = el.match_key.selectedOptions[0].text;
        var opsi = halaman === 1 ? [['','Belum dihubungkan']].concat(dipilih ? [[dipilih, label]] : []) :
          Array.from(el.match_key.options, function (o) { return [o.value, o.text]; });
        hasil.item.forEach(function (nama) {
          var labelBaru = nama.keterangan + ' — ' + nama.tanggal;
          var index = opsi.findIndex(function (o) { return o[0] === nama.match_key; });
          if (index >= 0) opsi[index][1] = labelBaru;
          else opsi.push([nama.match_key, labelBaru]);
        });
        el.match_key.innerHTML = opsiFormRutin(opsi, dipilih);
        nomorNama = hasil.berikutnya;
        lagi.hidden = !nomorNama;
        statusNama.textContent = hasil.item.length ? '' : 'Tidak ada Keterangan yang cocok.';
      }).catch(function (e) {
        if (versi === versiNama && sesi === generasi && dialog.open) statusNama.textContent = e.message;
      }).finally(function () { if (versi === versiNama && sesi === generasi) lagi.disabled = false; });
    }
    document.getElementById('rutinCari').onclick = function () { muatNama(1); };
    el.cari_nama.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); muatNama(1); } };
    lagi.onclick = function () { if (nomorNama) muatNama(nomorNama); };
    muatNama(1);
    function sesuaikan() {
      var tetap = el.prediction_mode.value === 'fixed';
      var target = tetap && ['monthly','yearly'].includes(el.frequency.value);
      document.getElementById('rutinJadwal').hidden = !tetap;
      el.frequency.disabled = el.interval.disabled = !tetap;
      el.next_due_date.disabled = !tetap || Boolean(r.last_paid_date);
      el.hari_mingguan.disabled = !tetap || el.frequency.value !== 'weekly';
      el.hari_mingguan.closest('label').hidden = el.hari_mingguan.disabled;
      el.target_day.disabled = !target;
      el.target_day.closest('label').hidden = !target;
      el.transfer_target_tag.disabled = !el.transfer_target_fund_id.value;
      el.transfer_target_tag.closest('label').hidden = el.transfer_target_tag.disabled;
      if (dariTransaksi) {
        var telat = document.getElementById('rutinTelat');
        // Sama seperti penentuan bagian Pengingat di Worker: tanggal hari ini di WIB.
        var hariIni = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
        telat.hidden = !tetap || !el.next_due_date.value || el.next_due_date.value >= hariIni;
        telat.textContent = telat.hidden ? '' : t('Jatuh tempo sudah lewat. Rutin akan muncul di Perlu Diproses.');
      }
    }
    kolom.onchange = function (ev) {
      if (ev.target === el.tag && el.tag.value) {
        var arah = arahTetapTag(el.tag.value);
        if (arah) el.arah.value = arah;
      }
      if (dariTransaksi && [el.frequency, el.interval, el.hari_mingguan, el.target_day].includes(ev.target)) {
        // Worker menghitung tanggal dari transaksi ketika jadwal berubah dan tanggal belum dipilih lagi.
        el.next_due_date.value = '';
      } else if (dariTransaksi && ev.target === el.next_due_date && el.next_due_date.value) {
        var tanggal = new Date(el.next_due_date.value + 'T00:00:00Z');
        if (el.frequency.value === 'weekly') {
          el.hari_mingguan.value = String(tanggal.getUTCDay() || 7);
        } else if (['monthly','yearly'].includes(el.frequency.value)) {
          var akhir = new Date(tanggal.getTime());
          akhir.setUTCMonth(tanggal.getUTCMonth() + 1, 0);
          var target = Number(el.target_day.value);
          var hari = tanggal.getUTCDate(), akhirBulan = akhir.getUTCDate();
          if (hari !== (target === -1 ? akhirBulan : Math.min(target, akhirBulan))) el.target_day.value = String(hari);
        }
      }
      sesuaikan();
    };
    sesuaikan();
    var polaAwal = new FormData(form);
    kirim = function (data) {
      if (Number(data.get('amount')) <= 0) {
        pesanGalat('Jumlah harus lebih dari 0.');
        return;
      }
      var tetap = data.get('prediction_mode') === 'fixed';
      var payload = {
        name: data.get('name'), amount: Number(data.get('amount')), qty: Number(data.get('qty')),
        price_mode: data.get('price_mode'), prediction_mode: data.get('prediction_mode'),
        match_key: data.get('match_key') || null
      };
      if (!r.id || data.get('remind_before_days') !== polaAwal.get('remind_before_days')) {
        payload.remind_before_days = Number(data.get('remind_before_days'));
      }
      if (r.id) payload.id = Number(r.id);
      if (dariTransaksi) payload.source_transaction_id = Number(r.sourceTransactionId);
      if (tetap) {
        payload.frequency = data.get('frequency');
        payload.interval = Number(data.get('interval'));
        var target = data.get(payload.frequency === 'weekly' ? 'hari_mingguan' : 'target_day');
        if (target || r.frequency !== 'weekly' || r.target_day != null || payload.frequency !== 'weekly') {
          payload.target_day = target ? Number(target) : null;
        } else {
          delete payload.frequency;
        }
        if (data.get('next_due_date') && (!r.id || data.get('next_due_date') !== r.next_due_date)) {
          payload.next_due_date = data.get('next_due_date');
        }
      }
      var kunciPola = ['source_fund_id','tag','arah','transfer_target_fund_id','transfer_target_tag'];
      if (!r.id || kunciPola.some(function (k) { return polaAwal.get(k) !== data.get(k); })) {
        var arahTag = arahTetapTag(data.get('tag'));
        if (arahTag && arahTag !== data.get('arah')) {
          pesanGalat('Arah tag utama tidak sesuai. Pilih tag untuk ' + (data.get('arah') === 'D' ? 'penerimaan.' : 'pengeluaran.'));
          return;
        }
        payload.source_fund_id = Number(data.get('source_fund_id'));
        payload.tag = data.get('tag');
        payload.arah = data.get('arah');
        payload.transfer_target_fund_id = data.get('transfer_target_fund_id') ? Number(data.get('transfer_target_fund_id')) : null;
        payload.transfer_target_tag = data.get('transfer_target_tag');
      }
      jalankan('rutinSimpan', payload);
    };
    if (r.id) {
      document.getElementById('rutinNonaktif').onclick = function () {
        if (confirm('Nonaktifkan rutin ini? Transaksi yang sudah tercatat tetap tersimpan.')) {
          jalankan('rutinNonaktif', { id: Number(r.id) });
        }
      };
    }
  }

  async function dariBaris() {
    var baris = barisTerpanggil();
    if (sibuk || dialog.open || !bolehJadikanRutin(baris)) return;
    var id = baris.id;
    ke('rutin');
    buka('Rutin dari Transaksi');
    var sesi = generasi;
    muat.textContent = t('Memuat transaksi…');
    muat.hidden = false;
    try {
      var hasil = await panggilServer('rutinDariTransaksi', { id: id });
      if (sesi !== generasi || !dialog.open) return;
      if (hasil.data?.sourceTransactionId !== id) throw new Error('Isian rutin tidak bisa dimuat.');
      ubah(hasil.data);
    } catch (e) {
      if (sesi === generasi && dialog.open) {
        muat.hidden = true;
        pesanGalat(e.message);
      }
    }
  }

  async function bayar(id) {
    if (sibuk) return;
    kabar.hidden = true;
    sibuk = true;
    var layarAwal = layar;
    try {
      var r = await panggilServer('rutinSiapkan', { id: id });
      if (layar !== layarAwal) return;
      var baris = r.baris.map(function (b) {
        var fund = FUND().find(function (f) { return Number(f.id) === Number(b.fundId); });
        if (!fund) throw new Error('Dompet dari pola Rutin tidak tersedia. Periksa pola di Ubah Rutin.');
        return { fund: fund.nama, tag: b.tag, arah: b.arah, jml: String(b.jumlah).replace('.', ','), auto: b.auto === true };
      });
      formTes = { mode: 'baru', tgl: r.tanggal, ket: r.keterangan, baris: baris,
        dariRutin: { id: Number(r.id), nama: r.nama, keterangan: r.keterangan, qty: Number(r.qty) } };
      ke('input');
    } catch (e) {
      kabar.textContent = 'Tidak bisa membuka Catat: ' + e.message;
      kabar.hidden = false;
    } finally { sibuk = false; }
  }

  tutup.onclick = function () { if (!sibuk) dialog.close(); };
  dialog.addEventListener('cancel', function (ev) { if (sibuk) ev.preventDefault(); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (kirim && !sibuk) kirim(new FormData(form));
  });
  document.getElementById('btnRutin').addEventListener('click', dariBaris);
  document.getElementById('rutinTambah').onclick = function () { if (!sibuk) ubah({}); };
  document.getElementById('rutinIsi').addEventListener('click', function (ev) {
    var tombol = ev.target.closest('[data-rutin-bayar],[data-rutin-ubah]');
    if (!tombol || dialog.open || sibuk) return;
    if (tombol.dataset.rutinBayar) return bayar(Number(tombol.dataset.rutinBayar));
    var r = daftarRutin.hasil && daftarRutin.hasil.item.find(function (item) { return Number(item.id) === Number(tombol.dataset.rutinUbah); });
    if (r) ubah(r);
  });
}

document.addEventListener('DOMContentLoaded', pasangFormRutin);
`;

module.exports = { FORM_RUTIN, GAYA_FORM_RUTIN, SKRIP_FORM_RUTIN };
