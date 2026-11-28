import { throws } from 'node:assert/strict';
import { bagian, lapor, sama } from './alat.js';
import { jadwalBerikutnya, jadwalDariTransaksi, jatuhTempoPertama, normalisasiNama, perkiraanWMA, rataRataBerbobot,
  statusAlarm, tanggalDalamTautan, terapkanBayarTetap, terapkanPembelian, type JadwalRutin } from '../core/rutin.js';

bagian('Jadwal bulanan dari transaksi');
sama('tanggal 5 November → 5 Desember', jadwalDariTransaksi('2026-11-05'),
  { frequency: 'monthly', interval: 1, target_day: 5, next_due_date: '2026-12-05' });
sama('tanggal 31 Januari → akhir Februari biasa', jadwalDariTransaksi('2026-01-31'),
  { frequency: 'monthly', interval: 1, target_day: 31, next_due_date: '2026-02-28' });
sama('tanggal 31 Januari → akhir Februari kabisat', jadwalDariTransaksi('2028-01-31'),
  { frequency: 'monthly', interval: 1, target_day: 31, next_due_date: '2028-02-29' });
sama('tanggal 31 Desember → 31 Januari tahun berikutnya', jadwalDariTransaksi('2026-12-31'),
  { frequency: 'monthly', interval: 1, target_day: 31, next_due_date: '2027-01-31' });
throws(() => jadwalDariTransaksi('2026-02-29'), RangeError);

bagian('Jadwal tetap dari jatuh tempo sebelumnya');

sama('harian, interval 2 melewati tahun', jadwalBerikutnya('2026-12-30', { frequency: 'daily', interval: 2, target_day: null }), '2027-01-01');
sama('mingguan, interval 2', jadwalBerikutnya('2026-12-24', { frequency: 'weekly', interval: 2, target_day: null }), '2027-01-07');
sama('sentinel -1 mengikuti akhir Februari kabisat', jadwalBerikutnya('2024-01-31', { frequency: 'monthly', interval: 1, target_day: -1 }), '2024-02-29');
sama('target 31 dijepit pada bulan pendek', jadwalBerikutnya('2026-01-31', { frequency: 'monthly', interval: 1, target_day: 31 }), '2026-02-28');
sama('target 31 kembali setelah bulan pendek', jadwalBerikutnya('2026-02-28', { frequency: 'monthly', interval: 1, target_day: 31 }), '2026-03-31');
sama('bulanan, interval 3 melewati tahun', jadwalBerikutnya('2026-11-15', { frequency: 'monthly', interval: 3, target_day: 15 }), '2027-02-15');
sama('tahunan, interval 2 menjepit 29 Februari', jadwalBerikutnya('2024-02-29', { frequency: 'yearly', interval: 2, target_day: 29 }), '2026-02-28');

sama('sentinel -1 maju lagi ke akhir Maret', jadwalBerikutnya('2026-02-28', { frequency: 'monthly', interval: 1, target_day: -1 }), '2026-03-31');
sama('target kosong mengikuti helper akhir bulan', jadwalBerikutnya('2026-04-10', { frequency: 'monthly', interval: 1, target_day: null }), '2026-05-31');
for (const interval of [0, -1, 1.5]) {
  throws(() => jadwalBerikutnya('2026-04-10', { frequency: 'daily', interval, target_day: null }), RangeError);
}
throws(() => jadwalBerikutnya('2026-02-30', { frequency: 'daily', interval: 1, target_day: null }), RangeError);

bagian('WMA dari lima tanggal pembelian terakhir');

const galon = ['2026-01-01', '2026-01-07', '2026-01-15', '2026-01-22', '2026-01-28', '2026-02-06'];
sama('galon 18.2: lima jarak lama (enam tanggal) menghasilkan 7 hari', rataRataBerbobot([6, 8, 7, 6, 9]), 7);
sama('galon aturan baru: lima tanggal (empat jarak) menghasilkan 8 hari', perkiraanWMA([...galon].reverse()), {
  status: 'siap', jarakHari: 8, tanggalBerikutnya: '2026-02-14',
});
sama('dua pembelian belajar 2/3 tanpa tanggal', perkiraanWMA(galon.slice(0, 2)), {
  status: 'belajar', jumlahPembelian: 2, minimumPembelian: 3, tanggalBerikutnya: null,
});
sama('riwayat kosong belajar 0/3', perkiraanWMA([]), {
  status: 'belajar', jumlahPembelian: 0, minimumPembelian: 3, tanggalBerikutnya: null,
});
sama('tiga pembelian cukup; jarak terbaru lebih berat', perkiraanWMA(galon.slice(0, 3)), {
  status: 'siap', jarakHari: 7, tanggalBerikutnya: '2026-01-22',
});
sama('jarak negatif, nol dan 365 hari dibuang sebelum pemberian bobot', rataRataBerbobot([-1, 6, 0, 365, 9]), 8);
sama('jarak 364 hari masih dipakai', rataRataBerbobot([364]), 364);
sama('tanpa jarak valid tidak membuat tanggal palsu', perkiraanWMA(['2025-01-01', '2026-01-01', '2026-01-01']), {
  status: 'tanpa-jarak', tanggalBerikutnya: null,
});

bagian('Toleransi dihitung dari tanggal perkiraan');

const riwayat = galon.slice(0, 3);
const perkiraan = { jarakHari: 7, tanggalBerikutnya: '2026-01-22' };
sama('terlambat 2 hari tetap pakai jarak lama, mulai dari tanggal beli', terapkanPembelian(riwayat, '2026-01-24', perkiraan), {
  status: 'siap', keputusan: 'pertahankan', selisih: 2, jarakHari: 7, tanggalBerikutnya: '2026-01-31',
});
sama('lebih awal 2 hari juga tetap pakai jarak lama', terapkanPembelian(riwayat, '2026-01-20', perkiraan), {
  status: 'siap', keputusan: 'pertahankan', selisih: -2, jarakHari: 7, tanggalBerikutnya: '2026-01-27',
});
sama('terlambat 3 hari menghitung ulang', terapkanPembelian(riwayat, '2026-01-25', perkiraan), {
  status: 'siap', jarakHari: 9, tanggalBerikutnya: '2026-02-03', keputusan: 'hitung-ulang', selisih: 3,
});
sama('lebih awal 3 hari juga menghitung ulang', terapkanPembelian(riwayat, '2026-01-19', perkiraan), {
  status: 'siap', jarakHari: 6, tanggalBerikutnya: '2026-01-25', keputusan: 'hitung-ulang', selisih: -3,
});
sama('pembelian kedua belum membentuk perkiraan', terapkanPembelian(['2026-01-01'], '2026-01-07', null), {
  status: 'belajar', jumlahPembelian: 2, minimumPembelian: 3, tanggalBerikutnya: null, keputusan: 'belajar', selisih: null,
});
sama('pembelian ketiga membentuk perkiraan pertama', terapkanPembelian(riwayat.slice(0, 2), '2026-01-15', null), {
  status: 'siap', jarakHari: 7, tanggalBerikutnya: '2026-01-22', keputusan: 'hitung-ulang', selisih: null,
});

sama('tanggal tepat perkiraan mempertahankan jarak', terapkanPembelian(riwayat, '2026-01-22', perkiraan), {
  status: 'siap', keputusan: 'pertahankan', selisih: 0, jarakHari: 7, tanggalBerikutnya: '2026-01-29',
});
sama('perkiraan lama tidak melewati syarat tiga pembelian', terapkanPembelian([], '2026-01-22', perkiraan), {
  status: 'belajar', jumlahPembelian: 1, minimumPembelian: 3, tanggalBerikutnya: null, keputusan: 'belajar', selisih: null,
});
sama('hitung ulang bisa tidak menemukan jarak valid', terapkanPembelian(['2025-01-01', '2026-01-01'], '2026-01-01', null), {
  status: 'tanpa-jarak', tanggalBerikutnya: null, keputusan: 'hitung-ulang', selisih: null,
});

bagian('Status alarm');

const hariIni = '2026-09-15';
sama('jatuh tempo hari ini tetap perlu meski tanpa pengingat', statusAlarm(hariIni, hariIni, 0), 'perlu');
sama('lewat jatuh tempo perlu', statusAlarm(hariIni, '2026-09-14', 3), 'perlu');
sama('tepat batas H-3 masuk pengingat', statusAlarm(hariIni, '2026-09-18', 3), 'pengingat');
sama('nilai lama H-5 tetap dipakai', statusAlarm(hariIni, '2026-09-20', 5), 'pengingat');
sama('di luar H-3 masih akan datang', statusAlarm(hariIni, '2026-09-19', 3), 'akan');
sama('H-0 tidak memunculkan pengingat', statusAlarm(hariIni, '2026-09-16', 0), 'akan');
sama('pengingat kosong tidak memunculkan pengingat', statusAlarm(hariIni, '2026-09-16', null), 'akan');
sama('belum ada tanggal tidak memunculkan alarm', statusAlarm(hariIni, null, 3), 'akan');

sama('tanggal kosong tidak menjadi alarm jatuh tempo', statusAlarm(hariIni, '', 3), 'akan');
sama('pengingat negatif tidak memunculkan pengingat', statusAlarm(hariIni, '2026-09-16', -1), 'akan');

bagian('Pembayaran pengingat tertaut');
const bulanan: JadwalRutin = { frequency: 'monthly', interval: 1, target_day: 1 };
const senin: JadwalRutin = { frequency: 'weekly', interval: 1, target_day: 1 };
const jumat: JadwalRutin = { ...senin, target_day: 5 };
const bayarTanggalLima = '2026-01-05';
const terlambat = terapkanBayarTetap('2026-01-01', bayarTanggalLima, bulanan);
sama('tanggal 5 melunasi tanggal 1; siklus berikutnya tetap tanggal 1', terlambat,
  { status: 'lunas', berikutnya: '2026-02-01', selisihHari: 4 });
sama('awal bulan dibayar dua hari lebih awal', terapkanBayarTetap('2026-02-01', '2026-01-30', bulanan),
  { status: 'lunas', berikutnya: '2026-03-01', selisihHari: -2 });
sama('catat lagi dalam siklus yang sudah dibayar', terapkanBayarTetap('2026-02-01', '2026-01-06', bulanan),
  { status: 'siklus-sudah-lunas' });
sama('Jumat melunasi Senin yang terlewat', terapkanBayarTetap('2026-01-05', '2026-01-09', senin),
  { status: 'lunas', berikutnya: '2026-01-12', selisihHari: 4 });
sama('terlambat tiga pekan hanya melunasi satu', terapkanBayarTetap('2026-01-05', '2026-01-26', senin),
  { status: 'lunas', berikutnya: '2026-01-12', selisihHari: 21 });
sama('tepat 45 hari masih cocok', terapkanBayarTetap('2026-01-01', '2026-02-15', bulanan).status, 'lunas');
sama('46 hari tidak cocok', terapkanBayarTetap('2026-01-01', '2026-02-16', bulanan), { status: 'di-luar-batas' });
sama('hari pertama Jumat pada atau setelah tanggal awal', jatuhTempoPertama('2026-01-10', jumat), '2026-01-16');
sama('Jumat berikutnya tetap Jumat', jadwalBerikutnya('2026-01-16', jumat), '2026-01-23');
sama('target 31 dijepit ke 30 April', jadwalBerikutnya('2026-03-31', { ...bulanan, target_day: 31 }), '2026-04-30');
sama('akhir Februari tahun biasa', jatuhTempoPertama('2026-02-01', { ...bulanan, target_day: -1 }), '2026-02-28');
sama('akhir Februari tahun kabisat', jatuhTempoPertama('2024-02-01', { ...bulanan, target_day: -1 }), '2024-02-29');
sama('Tidak menentu memasukkan tanggal 5, bukan tanggal 1', terapkanPembelian(['2026-01-01', '2026-01-03'], bayarTanggalLima, null),
  { status: 'siap', jarakHari: 2, tanggalBerikutnya: '2026-01-07', keputusan: 'hitung-ulang', selisih: null });
sama('nama mengabaikan huruf besar dan spasi berturut-turut', normalisasiNama('  Listrik\t PLN  '), 'listrik pln');
sama('sehari sebelum nama ditautkan tidak dihitung', tanggalDalamTautan('2026-01-04', bayarTanggalLima), false);
sama('hari nama ditautkan sudah dihitung', tanggalDalamTautan(bayarTanggalLima, bayarTanggalLima), true);

lapor('uji-rutin');
