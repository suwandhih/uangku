import { bacaTanggal, jumlahHari, selisihHari, targetKeTanggal, type TanggalISO } from './periode.js';

export const SLOT_BELAJAR = 5;
export const MIN_PEMBELIAN = 3;
export const TOLERANSI_HARI = 2;

export type FrekuensiRutin = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface JadwalRutin {
  frequency: FrekuensiRutin;
  interval: number;
  target_day: number | null;
}

export interface TanggalPerkiraan {
  jarakHari: number;
  tanggalBerikutnya: TanggalISO;
}

export type HasilPerkiraan =
  | { status: 'belajar'; jumlahPembelian: number; minimumPembelian: typeof MIN_PEMBELIAN; tanggalBerikutnya: null }
  | { status: 'tanpa-jarak'; tanggalBerikutnya: null }
  | ({ status: 'siap' } & TanggalPerkiraan);

export type HasilPembelian =
  | (Extract<HasilPerkiraan, { status: 'siap' }> & { keputusan: 'pertahankan'; selisih: number })
  | (Exclude<HasilPerkiraan, { status: 'belajar' }> & { keputusan: 'hitung-ulang'; selisih: number | null })
  | (Extract<HasilPerkiraan, { status: 'belajar' }> & { keputusan: 'belajar'; selisih: null });

export type StatusAlarm = 'perlu' | 'pengingat' | 'akan';

function bacaTanggalRutin(tanggal: TanggalISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return null;
  const bagian = bacaTanggal(tanggal);
  return bagian && bagian.hari <= jumlahHari(bagian.tahun, bagian.bulan) ? bagian : null;
}

function jarakValid(hari: number): boolean {
  return Number.isInteger(hari) && hari > 0 && hari < 365;
}

function tambahHari(tanggal: TanggalISO, hari: number): TanggalISO {
  const hasil = new Date(`${tanggal}T00:00:00Z`);
  hasil.setUTCDate(hasil.getUTCDate() + hari);
  return hasil.toISOString().split('T', 1)[0]!;
}

/** Maju dari jatuh tempo sebelumnya, bukan dari tanggal bayar. */
export function jadwalBerikutnya(jatuhTempo: TanggalISO, jadwal: JadwalRutin): TanggalISO {
  const { frequency, interval, target_day } = jadwal;
  if (!Number.isSafeInteger(interval) || interval < 1) throw new RangeError('Interval rutin harus bilangan bulat positif.');
  const tanggal = bacaTanggalRutin(jatuhTempo);
  if (!tanggal) throw new RangeError('Tanggal jatuh tempo rutin tidak valid.');
  if (frequency === 'daily' || frequency === 'weekly') {
    return tambahHari(jatuhTempo, interval * (frequency === 'weekly' ? 7 : 1));
  }
  const bulanTujuan = tanggal.bulan - 1 + interval * (frequency === 'yearly' ? 12 : 1);
  // Target kosong mengikuti perilaku kalender yang sudah ada: akhir bulan.
  return targetKeTanggal(tanggal.tahun + Math.floor(bulanTujuan / 12), bulanTujuan % 12 + 1, target_day);
}

/** Bobot naik dari jarak terlama ke terbaru; jarak yang tidak wajar tidak diberi bobot. */
export function rataRataBerbobot(jarak: readonly number[]): number | null {
  let jumlahBerbobot = 0;
  let jumlahBobot = 0;
  let bobot = 0;
  for (const hari of jarak) {
    if (!jarakValid(hari)) continue;
    bobot++;
    jumlahBobot += bobot;
    jumlahBerbobot += hari * bobot;
  }
  return jumlahBobot === 0 ? null : Math.round(jumlahBerbobot / jumlahBobot);
}

/** Masukan berisi tanggal ISO valid untuk pembelian aktif, termasuk pembelian terakhir. */
export function perkiraanWMA(riwayat: readonly TanggalISO[]): HasilPerkiraan {
  if (riwayat.length < MIN_PEMBELIAN) {
    return { status: 'belajar', jumlahPembelian: riwayat.length, minimumPembelian: MIN_PEMBELIAN, tanggalBerikutnya: null };
  }
  const slot = [...riwayat].sort().slice(-SLOT_BELAJAR);
  const jarak: number[] = [];
  let sebelumnya: TanggalISO | undefined;
  for (const tanggal of slot) {
    if (sebelumnya !== undefined) jarak.push(selisihHari(sebelumnya, tanggal));
    sebelumnya = tanggal;
  }
  const jarakHari = rataRataBerbobot(jarak);
  if (jarakHari === null || sebelumnya === undefined) return { status: 'tanpa-jarak', tanggalBerikutnya: null };
  return { status: 'siap', jarakHari, tanggalBerikutnya: tambahHari(sebelumnya, jarakHari) };
}

/** Riwayat belum mencakup pembelian yang sedang diterapkan. */
export function terapkanPembelian(
  riwayat: readonly TanggalISO[],
  tanggalBeli: TanggalISO,
  sebelumnya: TanggalPerkiraan | null,
): HasilPembelian {
  const selisih = sebelumnya && bacaTanggalRutin(sebelumnya.tanggalBerikutnya)
    ? selisihHari(sebelumnya.tanggalBerikutnya, tanggalBeli)
    : null;
  if (riwayat.length + 1 >= MIN_PEMBELIAN && sebelumnya && jarakValid(sebelumnya.jarakHari)
    && selisih !== null && Math.abs(selisih) <= TOLERANSI_HARI) {
    const jarakHari = sebelumnya.jarakHari;
    return { status: 'siap', keputusan: 'pertahankan', selisih, jarakHari, tanggalBerikutnya: tambahHari(tanggalBeli, jarakHari) };
  }
  const hasil = perkiraanWMA([...riwayat, tanggalBeli]);
  if (hasil.status === 'belajar') return { ...hasil, keputusan: 'belajar', selisih: null };
  return { ...hasil, keputusan: 'hitung-ulang', selisih };
}

/** `hariIni` disediakan pemanggil dalam zona Asia/Jakarta. */
export function statusAlarm(hariIni: TanggalISO, tanggal: TanggalISO | null, pengingatHari: number | null): StatusAlarm {
  if (tanggal === null || !bacaTanggalRutin(tanggal) || !bacaTanggalRutin(hariIni)) return 'akan';
  const sisa = selisihHari(hariIni, tanggal);
  if (sisa <= 0) return 'perlu';
  return pengingatHari !== null && pengingatHari > 0 && sisa <= pengingatHari ? 'pengingat' : 'akan';
}
