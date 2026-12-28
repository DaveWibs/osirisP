import { NextRequest, NextResponse } from 'next/server';
import { getWorldStateDatabase } from '@/lib/worldstate/database';
import { historySql, storageSql } from '@/lib/market-lab/history.mjs';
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
    const [prices, storage] = await Promise.all([
      db.query<Bar>(historySql, [symbol, new Date(), days]),
      db.query<Storage>(storageSql, [symbol]),
    ]);
    return NextResponse.json({ version: 1, symbol, rows: prices.rows, storage: storage.rows[0] },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'World-State is unavailable. Check the database or open an export.' }, { status: 503 });
  }
}
