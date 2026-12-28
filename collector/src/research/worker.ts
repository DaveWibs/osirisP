import { setDefaultResultOrder } from 'node:dns';
import { setDefaultAutoSelectFamily } from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Pool } from 'pg';
import { ArchiveWriter } from '../storage/archive-writer.js';
import { PostgresStore } from '../storage/postgres-store.js';
import { BoundedHttpFetcher } from '../framework/http-fetcher.js';
import { parse, plan, type Job } from './feeds.js';
import { due, persist, version } from './store.js';

setDefaultResultOrder('ipv4first');
setDefaultAutoSelectFamily(false);
const pool = new Pool({max:6,connectionTimeoutMillis:10000,statement_timeout:30000});
const log = new PostgresStore(pool);
const archive = new ArchiveWriter(process.env.RAW_ARCHIVE_PATH ?? '/archive');
const fetcher = new BoundedHttpFetcher({timeoutMs:35000, maxBodyBytes:8000000});
const stop = new AbortController();
for (const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>stop.abort());

async function collect(job:Job) {
  for (let attempt=0;attempt<3 && !stop.signal.aborted;attempt++) {
    const runId=randomUUID();
    const sourceId=job.source;
    await log.beginRun({runId,sourceId,startedAt:new Date(),endpoint:job.url,collectorVersion:version});
    let retry=false;
    let stage='download';
    const metrics:Record<string,unknown>={bucket:job.bucket};
    try {
      const raw=await fetcher.fetch(job.url,stop.signal,{'User-Agent':'OSIRIS-Research/1.0 (+https://github.com/DaveWibs/osirisP)'});
      stage='archive';
      await log.recordResponseMetadata({runId,sourceId,raw});
      const file=await archive.write({sourceId,body:raw.body,timestamp:raw.responseReceivedAt,
        extension:job.source==='research-fred'?'csv':'json'});
      Object.assign(metrics,{compressed_bytes:file.compressedBytes,archive_created:file.created});
      await log.recordPublishedArchive({runId,sourceId,archive:file});
      if(raw.status!==200) {
        retry=raw.status>=500 || raw.status===408 || (raw.status===429 && !raw.headers['retry-after']);
        throw new Error('HTTP '+raw.status);
      }
      stage='parse';
      const batch=parse(job,raw.body.toString('utf8'));
      stage='database';
      const client=await pool.connect();
      try { await persist(client,job,batch,runId,metrics); } finally {client.release();}
      console.log('Stored',job.bucket,batch.events.length+batch.prices.length);
      return true;
    } catch(error) {
      retry ||= stage==='download' && (error instanceof TypeError || (error instanceof Error && error.name==='TimeoutError'));
      await log.failRun({runId,sourceId,completedAt:new Date(),parserVersion:version,
        error:new Error(error instanceof Error ? error.message.slice(0,180) : 'Research failed'),metrics:{...metrics,stage}});
      console.warn('Research fetch failed',sourceId,job.bucket,stage);
      if (!retry || stop.signal.aborted || attempt===2) return false;
      await sleep(3000*2**attempt+Math.random()*1000);
    }
  }
  return false;
}

async function cycle(){
  const now=Date.now();
  const jobs=plan(now);
  const cached=await pool.query<{source_id:string;bucket:string;end:number;collected:number}>(`
    SELECT DISTINCT ON(source_id,metrics->>'bucket') source_id, metrics->>'bucket' AS bucket,
      (metrics->>'end')::float8 AS "end", extract(epoch from completed_at)::float8*1000 as collected
    FROM collection_runs WHERE source_id LIKE 'research-%' AND status='succeeded' AND parser_version=$1
    ORDER BY source_id,metrics->>'bucket',completed_at DESC`,[version]);
  const known=new Map(cached.rows.map(r=>[r.source_id+r.bucket,r]));
  const sources=new Set(jobs.map(j=>j.source));
  const outcomes=await Promise.allSettled(Array.from(sources,async source=>{
    await log.recoverStaleRuns(source,new Date(now-900000));
    let errors=0;
    for (const job of jobs) {
      if(stop.signal.aborted || errors>=3) break;
      if(job.source!==source || !due(job,known.get(job.source+job.bucket),now)) continue;
      const last=known.get(job.source+job.bucket);
      const request=source==='research-hourly' && last && now-last.collected<4*86400000
        ? {...job,url:job.url.replace('period=1y','period=5d'),start:now-5*86400000} : job;
      if(await collect(request)) errors=0;
      else errors++;
      await sleep(source==='research-coinbase'?450:source==='research-hn'?1100:2200);
    }
  }));
  if(outcomes.some(r=>r.status==='rejected')) console.warn('Research source interrupted. Retrying next cycle.');
}

try {
  while(!stop.signal.aborted) {
    try { await cycle(); } catch { console.error('Research database unavailable. Retrying next cycle.'); }
    if(!stop.signal.aborted) await sleep(900000,undefined,{signal:stop.signal}).catch(()=>undefined);
  }
} finally {await pool.end();}
