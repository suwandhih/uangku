/* Cetak SQL untuk diterapkan manual pada skema kerja yang sudah punya riwayat Rutin. */
function ddlNamaRutin(skema = 'uangku') {
  if (!/^[a-z_][a-z0-9_]*$/.test(skema)) throw new Error('Nama skema tidak sah');
  return `ALTER TABLE "${skema}".recurring
  ADD COLUMN IF NOT EXISTS match_key text,
  ADD COLUMN IF NOT EXISTS match_since date;
CREATE UNIQUE INDEX IF NOT EXISTS recurring_match_key_aktif
  ON "${skema}".recurring (match_key)
  WHERE is_active = 1 AND deleted_at IS NULL AND match_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS transactions_description_rutin
  ON "${skema}".transactions
  (LOWER(BTRIM(REGEXP_REPLACE(description, '[[:space:]]+', ' ', 'g'))), date DESC, id DESC)
  WHERE deleted_at IS NULL AND CHAR_LENGTH(description) <= 300;`;
}

if (require.main === module) {
  process.stdout.write(`BEGIN;\n${ddlNamaRutin(process.argv[2])}\nCOMMIT;\n`);
}
module.exports = { ddlNamaRutin };
