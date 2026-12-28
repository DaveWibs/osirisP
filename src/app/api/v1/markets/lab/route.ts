import { NextRequest, NextResponse } from 'next/server';
import { getWorldStateDatabase } from '@/lib/worldstate/database';
import { archiveSql, archiveSymbol } from '@/lib/market-lab/archive.mjs';
import { historySql, quotesSql, storageSql } from '@/lib/market-lab/history.mjs';
import type { Quote } from '@/lib/market-lab/instruments';
import { instruments, type Bar, type Storage } from '@/lib/market-lab/model';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get('symbol') ?? 'BTC';
  const days = Number(request.nextUrl.searchParams.get('days') ?? '30');
  if (!instruments.includes(symbol) || ![7, 30, 90, 365].includes(days))
    return NextResponse.json({ error: 'Unsupported instrument or time window.' }, { status: 400 });
  try {
    const db = getWorldStateDatabase();
    if (!db) throw new Error('offline');
    const now = new Date();
    const [prices, storage, quotes, archive] = await Promise.all([
      db.query<Bar & {canForecast:boolean}>(historySql, [symbol, now, days]),
      db.query<Storage>(storageSql, [symbol]),
      db.query<Quote>(quotesSql, [instruments]),
      db.query<Bar>(archiveSql, [archiveSymbol(symbol),now,days]).catch(()=>null),
    ]);
    const rows = prices.rows.map(({t, price, news, quakes, weather}) => ({t, price, news, quakes, weather}));
    return NextResponse.json({ version: 1, symbol, rows, storage: storage.rows[0],
      archive: archive && {version:1,symbol,rows:archive.rows,replay:true},
      canForecast: prices.rows.at(-1)?.canForecast ?? false, quotes: quotes.rows },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'World-State is unavailable. Check the database or open an export.' }, { status: 503 });
  }
}
