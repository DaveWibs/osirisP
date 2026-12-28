import { getWorldStateDatabase } from '@/lib/worldstate/database';

export const dynamic = 'force-dynamic';

// Deployment readiness, separate from per-feed quality and the legacy /api/health.
export async function GET() {
  try {
    const db = getWorldStateDatabase();
    if (db) {
      const { rows } = await db.query(`SELECT 1 FROM schema_migrations WHERE version='0028_market_quote_times'`);
      if (rows.length && (!process.env.LAB_REQUIRE_COLLECTOR ||
        (await fetch('http://collector:4001/health', { cache: 'no-store', signal: AbortSignal.timeout(3000) })).ok))
        return Response.json({ ready: true });
    }
  } catch { /* Return no configuration or database details. */ }
  return Response.json({ ready: false }, { status: 503 });
}
