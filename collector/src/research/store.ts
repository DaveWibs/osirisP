import type { PoolClient } from 'pg';
import type { Batch, Job } from './feeds.js';

export const version = 'research-1';
export async function persist(client: Pick<PoolClient,'query'>, job: Job, batch: Batch, run: string, archive: Record<string, unknown>) {
  await client.query('BEGIN');
  try {
    if (job.source==='research-hourly') await client.query(
      `INSERT INTO lab_candles(symbol,cutoff,close,source_id,run_id)
       SELECT symbol,to_timestamp(cutoff/1000.0),close,$2,$3
       FROM jsonb_to_recordset($1::jsonb) AS b(symbol text,cutoff bigint,close float8)
       ON CONFLICT (symbol,cutoff) DO NOTHING`,[JSON.stringify(batch.prices),job.source,run]);
    else if (batch.prices.length) await client.query(
      `INSERT INTO research_bars(symbol,cutoff,close,ohlcv,source_id,run_id)
       SELECT symbol,to_timestamp(cutoff/1000.0),close,ohlcv,$2,$3
       FROM jsonb_to_recordset($1::jsonb) AS b(symbol text, cutoff bigint, close float8, ohlcv jsonb)
       ON CONFLICT (symbol,cutoff) DO NOTHING`,[JSON.stringify(batch.prices),job.source,run]);
    if (batch.events.length) await client.query(
      `INSERT INTO research_events(source_id,external_id,published,category,title,sector,region,subtype,reference,run_id)
       SELECT $2,external,to_timestamp(published/1000.0),category,title,sector,region,subtype,reference,$3
       FROM jsonb_to_recordset($1::jsonb) AS e(external text,published bigint,category text,title text,
         sector text,region text,subtype text,reference text)
       ON CONFLICT (source_id,external_id) DO NOTHING`,[JSON.stringify(batch.events),job.source,run]);
    const done=await client.query(
      `UPDATE collection_runs SET completed_at=greatest(response_received_at,clock_timestamp()),status='succeeded',
       record_count=$2,parser_version=$3,metrics=$4::jsonb
       WHERE id=$1 AND status='running' AND archive_path IS NOT NULL AND http_status=200 RETURNING id`,
      [run,batch.events.length+batch.prices.length,version,JSON.stringify({...archive,
        bucket:job.bucket,start:job.start,end:job.end,tag:job.tag})]);
    if (done.rows.length!==1) throw new Error('Unarchived or incomplete research run');
    await client.query('COMMIT');
  } catch(error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export function due(job:Job, previous: {end:number; collected:number} | undefined, now:number) {
  if (!previous) return true;
  if (job.refresh===Infinity) return previous.end < job.end;
  return now-previous.collected>=job.refresh;
}
