import pg from 'pg';
import { historySql } from '../src/lib/market-lab/history.mjs';
import { writeFile } from 'node:fs/promises';

const [symbol, file, until = new Date().toISOString()] = process.argv.slice(2);
if (!/^[A-Z0-9=-]{1,12}$/.test(symbol ?? '') || !file || !Number.isFinite(Date.parse(until))) {
  throw new Error('Usage: node tools/export-market-lab.mjs BTC btc.json [end-ISO-UTC]');
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, statement_timeout: 120000 });
await client.connect();
try {
  await client.query('BEGIN READ ONLY');
  const { rows } = await client.query(historySql, [symbol, until, 365]);
  if (!rows.length) throw new Error('No eligible hourly data. Check symbol and end date.');
  await writeFile(file, JSON.stringify({ version: 1, symbol, rows: rows.map(({t, price, news, quakes, weather}) => ({t, price, news, quakes, weather})) }), { flag: 'wx', mode: 0o600 });
  console.log('Exported %d closed hours for %s', rows.length, symbol);
} finally {
  await client.end();
}
