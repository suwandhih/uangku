import Database from 'better-sqlite3';
import { saldoSemuaFund, saldoTotal, ringkasanBulan, TAG_DIKECUALIKAN, hitungSaldo } from '../core/saldo.js';
import { bagian, lapor, sama } from './alat.js';

const db = new Database(':memory:');
try {
  db.exec(`
    CREATE TABLE source_funds (id INTEGER PRIMARY KEY, name TEXT, deleted_at TEXT, sort_order INTEGER);
    CREATE TABLE journals (id INTEGER PRIMARY KEY, type TEXT);
    CREATE TABLE monthly_snapshots (source_fund_id INTEGER, year INTEGER, month INTEGER, saldo_awal REAL);
    CREATE TABLE transactions (id INTEGER PRIMARY KEY, source_fund_id INTEGER, journal_id INTEGER,
      date TEXT, amount REAL, tag TEXT, is_historical INTEGER DEFAULT 0, deleted_at TEXT);
    INSERT INTO source_funds VALUES (1, 'Dompet', NULL, 1), (2, 'Tabungan', NULL, 2), (3, 'Arsip', '2026-01-01', 3);
    INSERT INTO journals VALUES (1, 'D'), (2, 'K');
    INSERT INTO monthly_snapshots VALUES (1, 2026, 9, 1000), (2, 2026, 9, 2000), (1, 2026, 8, 999);
    INSERT INTO transactions (source_fund_id, journal_id, date, amount, tag, is_historical, deleted_at) VALUES
      (1, 1, '2026-09-01', 500, 'Bunga', 0, NULL), (1, 2, '2026-09-30', 200, 'Pajak', 0, NULL),
      (1, 2, '2026-09-15', 300, 'Transfer', 0, NULL), (2, 1, '2026-09-15', 300, 'Transfer', 0, NULL),
      (1, 1, '2026-09-10', 50, NULL, 0, NULL),
      (1, 1, '2026-08-31', 999, 'Bunga', 0, NULL), (1, 1, '2026-10-01', 999, 'Bunga', 0, NULL),
      (1, 2, '2026-09-15', 999, 'Pajak', 1, NULL), (1, 2, '2026-09-15', 999, 'Pajak', 0, '2026-09-16');
  `);
  bagian('Saldo lokal — batas bulan, saldo awal, dan transaksi dibatalkan');
  sama('hanya fund aktif, dengan saldo dan transaksi dalam bulan terpilih', saldoSemuaFund(db, 2026, 9), [
    { fundId: 1, nama: 'Dompet', saldoAwal: 1000, debit: 550, kredit: 500, jumlahTransaksi: 4, saldo: 1050 },
    { fundId: 2, nama: 'Tabungan', saldoAwal: 2000, debit: 300, kredit: 0, jumlahTransaksi: 1, saldo: 2300 },
  ]);
  sama('jumlah saldo kedua fund', saldoTotal(db, 2026, 9), 3350);
  sama('awal + debit − kredit', hitungSaldo(1000, 500, 200), 1300);
  sama('saldo bisa negatif', hitungSaldo(0, 0, 500), -500);
  bagian('Ringkasan lokal — bunga dan pajak dihitung, transfer tidak');
  sama('ringkasan tidak mencampur transfer, bulan lain, transaksi lama, atau pembatalan', ringkasanBulan(db, 2026, 9),
    { masuk: 550, keluar: 200, selisih: 350 });
  sama('lima tag dikecualikan', [...TAG_DIKECUALIKAN], ['Transfer', 'Koreksi', 'Pinjam', 'Hutang', 'Reimburse']);
} finally {
  db.close();
}
lapor('uji-saldo-lokal');
