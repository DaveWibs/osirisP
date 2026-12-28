import { NextRequest, NextResponse } from 'next/server';
import { getWorldStateDatabase } from '@/lib/worldstate/database';
import { markets, type Bar, type Report, type Coverage } from '@/lib/market-lab/study';

export const dynamic = 'force-dynamic';
export async function GET(request:NextRequest) {
  const market=markets.find(m=>m===request.nextUrl.searchParams.get('market'));
  if(!market) return NextResponse.json({error:'Unknown research market.'},{status:400});
  try {
    const db=getWorldStateDatabase();
    if(!db) throw new Error('No database');
    const [prices,events,buckets,status] = await Promise.all([
      db.query<Bar>(`SELECT (extract(epoch FROM cutoff)*1000)::float8 AS t,close FROM research_bars
        WHERE symbol=$1 AND cutoff<=now() ORDER BY cutoff`,[market]),
      db.query<Report>(`SELECT (extract(epoch FROM published)*1000)::float8 AS t, title, category, sector,
        region, subtype, reference FROM research_events WHERE published<now() ORDER BY published,external_id`),
      db.query<Coverage>(`SELECT metrics->>'tag' AS tag,(metrics->>'start')::float8 AS start,
        MAX((metrics->>'end')::float8) AS "end"
        FROM collection_runs WHERE source_id LIKE 'research-%' AND status='succeeded' AND parser_version='research-1'
        GROUP BY 1,2`),
      db.query(`SELECT s.name, coalesce(r.status,'pending') AS status,r.completed_at AS updated,
        s.source_id AS id FROM source_catalogue s LEFT JOIN LATERAL
        (SELECT status,completed_at FROM collection_runs WHERE source_id=s.source_id ORDER BY started_at DESC LIMIT 1) r
        ON true WHERE s.source_id LIKE 'research-%' ORDER BY s.name`),
    ]);
    return NextResponse.json({bars:prices.rows,reports:events.rows,coverage:buckets.rows,sources:status.rows},
      {headers:{'Cache-Control':'private, max-age=30'}});
  } catch {
    return NextResponse.json({error:'Research database unavailable. Check migration 0029 and the research worker.'},{status:503});
  }
}
