/* Form cloud Rutin: memakai gaya dan data Catat tanpa mengubah draf Catat. */
const FORM_RUTIN = `
  <button type="button" class="btn-utama" id="rutinTambah">Tambah Rutin</button>
  <p id="rutinKabar" role="status" hidden></p>
  <dialog id="rutinDialog" aria-labelledby="rutinJudul">
    <form id="rutinForm">
      <h2 id="rutinJudul"></h2>
      <p id="rutinGalat" role="alert" hidden></p>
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
  return '<div class="tl-card">' +
    pilihan('Nama rutin', 'name', r.name, null, 'required maxlength="300" autofocus') +
    pilihan('Jenis rutin', 'prediction_mode', r.prediction_mode || 'fixed', [['fixed','Tetap'],['auto','Tidak menentu']]) +
    '<div id="rutinJadwal">' +
    pilihan('Frekuensi', 'frequency', r.frequency || 'monthly', [['daily','Harian'],['weekly','Mingguan'],['monthly','Bulanan'],['yearly','Tahunan']]) +
    pilihan('Interval (setiap berapa siklus)', 'interval', r.interval == null ? 1 : r.interval, null, 'type="number" min="1" step="1" required') +
    pilihan('Tanggal target', 'target_day', r.target_day ?? (r.id ? '' : -1), hari) +
    pilihan(r.last_paid_date ? 'Jatuh tempo berikutnya' : 'Jatuh tempo pertama', 'next_due_date', r.next_due_date, null,
      'type="date" ' + (r.last_paid_date ? 'disabled' : 'required')) +
    (r.last_paid_date ? '<small>Jika jadwal diubah, jatuh tempo dihitung dari pembayaran terakhir.</small>' : '') +
    '</div></div>';
}

function kolomPolaRutin(r, pilihan) {
  var dana = [['','Pilih fund']].concat(FUND().map(function (f) { return [f.id, f.nama]; }));
  var tag = [['','Pilih tag']].concat((B() ? B().tag : []).map(function (g) { return [g.nama, g.nama]; }));
  var pengingat = r.remind_before_days == null ? 0 : Number(r.remind_before_days);
  var opsiPengingat = [[0,'Tanpa'],[1,'H-1'],[2,'H-2'],[3,'H-3']];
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
    pilihan('Pengingat', 'remind_before_days', pengingat, opsiPengingat) + '</div>';
}

function tampilHasilBayarRutin(r) {
  var p = r.perkiraan;
  var tanggal = typeof r.tanggalBerikutnya === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.tanggalBerikutnya)
    ? r.tanggalBerikutnya.split('-').reverse().join('/') : '';
  var berikutnya = tanggal ? ' Perkiraan berikutnya: ' + tanggal + '.' : '';
  if (!p) return 'Transaksi tersimpan.' + (tanggal ? ' Jatuh tempo berikutnya: ' + tanggal + '.' : '');
  if (p.keputusan === 'belajar') return 'Transaksi tersimpan. Sedang belajar (' + Number(p.jumlahPembelian) + '/' + Number(p.minimumPembelian) + ').';
  if (p.keputusan === 'pertahankan') {
    return 'Transaksi tersimpan. Selisih ' + Math.abs(Number(p.selisih)) + ' hari, dalam toleransi.' + berikutnya;
  }
  return 'Transaksi tersimpan. Perkiraan dihitung ulang.' + berikutnya;
}

function pasangFormRutin() {
  var dialog = document.getElementById('rutinDialog');
  var form = document.getElementById('rutinForm');
  var kolom = document.getElementById('rutinKolom');
  var judul = document.getElementById('rutinJudul');
  var galat = document.getElementById('rutinGalat');
  var kabar = document.getElementById('rutinKabar');
  var save = document.getElementById('rutinSave');
  var tutup = document.getElementById('rutinTutup');
  var sibuk = false;
  var kirim = null;
  var generasi = 0;

  function pesanGalat(teks) { galat.textContent = teks; galat.hidden = !teks; }
  function kunci(nilai) {
    sibuk = nilai;
    kolom.disabled = save.disabled = tutup.disabled = nilai;
    form.setAttribute('aria-busy', String(nilai));
  }
  function buka(teks) {
    ++generasi;
    judul.textContent = teks;
    kolom.innerHTML = '';
    pesanGalat('');
    kabar.hidden = true;
    save.hidden = true;
    kirim = null;
    dialog.showModal();
  }
  function jalankan(aksi, isi) {
    if (sibuk) return;
    pesanGalat('');
    kunci(true);
    panggilServer(aksi, isi).then(function (r) {
      var bayar = aksi === 'rutinBayar';
      kabar.textContent = bayar ? tampilHasilBayarRutin(r) : (aksi === 'rutinSimpan' ? 'Rutin tersimpan.' : 'Rutin dinonaktifkan.');
      kabar.hidden = false;
      kunci(false);
      dialog.close();
      // Kegagalan menyegarkan tidak boleh dianggap kegagalan menyimpan.
      if (bayar) {
        var nomor = daftarRutin.nomor;
        muatDariServer(nomor).catch(function () {
          muatRutin(nomor);
          kabar.append(' Saldo belum berhasil dimuat ulang.');
        });
      } else muatRutin(daftarRutin.nomor);
    }, function (e) { pesanGalat(e.message); kunci(false); });
  }

  function ubah(r) {
    buka(r.id ? 'Ubah Rutin' : 'Tambah Rutin');
    kolom.innerHTML = kolomJadwalRutin(r, kontrolRutin) + kolomPolaRutin(r, kontrolRutin) + (r.id
      ? '<button type="button" class="btn-kecil" id="rutinNonaktif">Nonaktifkan</button>' : '');
    save.hidden = false;
    kolom.querySelector('[name="name"]').focus();
    var el = form.elements;
    function sesuaikan() {
      var tetap = el.prediction_mode.value === 'fixed';
      var target = tetap && ['monthly','yearly'].includes(el.frequency.value);
      document.getElementById('rutinJadwal').hidden = !tetap;
      el.frequency.disabled = el.interval.disabled = !tetap;
      el.next_due_date.disabled = !tetap || Boolean(r.last_paid_date);
      el.target_day.disabled = !target;
      el.target_day.closest('label').hidden = !target;
      el.transfer_target_tag.disabled = !el.transfer_target_fund_id.value;
      el.transfer_target_tag.closest('label').hidden = el.transfer_target_tag.disabled;
    }
    kolom.onchange = function (ev) {
      if (ev.target === el.tag && el.tag.value) {
        var arah = arahTetapTag(el.tag.value);
        if (arah) el.arah.value = arah;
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
        price_mode: data.get('price_mode'), prediction_mode: data.get('prediction_mode')
      };
      if (!r.id || data.get('remind_before_days') !== polaAwal.get('remind_before_days')) {
        payload.remind_before_days = Number(data.get('remind_before_days'));
      }
      if (r.id) payload.id = Number(r.id);
      if (tetap) {
        payload.frequency = data.get('frequency');
        payload.interval = Number(data.get('interval'));
        payload.target_day = data.get('target_day') ? Number(data.get('target_day')) : null;
        if (data.has('next_due_date') && (!r.id || data.get('next_due_date') !== r.next_due_date)) {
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

  function bayar(id) {
    buka('Bayar Rutin');
    kolom.onchange = null;
    kolom.innerHTML = '<p role="status">Menyiapkan jurnal…</p>';
    var versi = generasi;
    panggilServer('rutinSiapkan', { id: id }).then(function (r) {
      if (!dialog.open || versi !== generasi) return;
      var dana = new Map(FUND().map(function (f) { return [Number(f.id), f.nama]; }));
      kolom.innerHTML = '<div class="tl-card">' + kontrolRutin('Tanggal transaksi', 'tanggal', r.tanggal, null, 'type="date" required') +
        kontrolRutin('Keterangan', 'keterangan', r.keterangan, null, 'required maxlength="300"') + '</div>' +
        r.baris.map(function (b, i) {
          return '<div class="tl-card"><strong>' + esc(dana.get(Number(b.fundId)) || ('Fund #' + Number(b.fundId))) +
            ' · ' + esc(b.tag) + ' · ' + (b.arah === 'D' ? 'Masuk' : 'Keluar') + '</strong>' +
            kontrolRutin('Jumlah baris ' + (i + 1) + ' (Rp)', 'jumlah' + i, b.jumlah, null, 'type="number" min="0" max="1000000000" step="any" required') +
            (b.auto && b.tag === 'Pajak' ? '<small>Isi 0 bila transaksi ini tidak kena pajak.</small>' : '') + '</div>';
        }).join('');
      kirim = function (data) {
        var baris = r.baris.flatMap(function (b, i) {
          var jumlah = Number(data.get('jumlah' + i));
          return b.auto && b.tag === 'Pajak' && jumlah === 0 ? [] : [
            { fundId: b.fundId, tag: b.tag, arah: b.arah, jumlah: jumlah }
          ];
        });
        if (baris.some(function (b) { return b.jumlah <= 0; })) {
          pesanGalat('Jumlah setiap baris jurnal harus lebih dari 0.');
          return;
        }
        jalankan('rutinBayar', { id: id, tanggal: data.get('tanggal'), keterangan: data.get('keterangan'), qty: r.qty, baris: baris });
      };
      save.hidden = false;
      kolom.querySelector('input').focus();
    }).catch(function (e) {
      if (!dialog.open || versi !== generasi) return;
      kolom.innerHTML = '';
      pesanGalat(e.message);
    });
  }

  tutup.onclick = function () { if (!sibuk) dialog.close(); };
  dialog.addEventListener('cancel', function (ev) { if (sibuk) ev.preventDefault(); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (kirim && !sibuk) kirim(new FormData(form));
  });
  document.getElementById('rutinTambah').onclick = function () { ubah({}); };
  document.getElementById('rutinIsi').addEventListener('click', function (ev) {
    var tombol = ev.target.closest('[data-rutin-bayar],[data-rutin-ubah]');
    if (!tombol || dialog.open) return;
    if (tombol.dataset.rutinBayar) return bayar(Number(tombol.dataset.rutinBayar));
    var r = daftarRutin.hasil && daftarRutin.hasil.item.find(function (item) { return Number(item.id) === Number(tombol.dataset.rutinUbah); });
    if (r) ubah(r);
  });
}

document.addEventListener('DOMContentLoaded', pasangFormRutin);
`;

module.exports = { FORM_RUTIN, GAYA_FORM_RUTIN, SKRIP_FORM_RUTIN };
