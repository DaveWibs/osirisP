import { z } from 'zod';

export const begin = Date.UTC(2024,0,1);
const hour = 3600000;
const day = 24 * hour;
export const terms = ['cyberattack', 'ransomware', 'data breach', 'outage'];
export type Source = 'research-hn' | 'research-usgs' | 'research-iem' | 'research-coinbase' | 'research-fred' | 'research-hourly';
export type Job = { source: Source; url: string; bucket: string; start: number; end: number; refresh: number; tag: string };
export interface HistoryRow { symbol: string; cutoff: number; close: number; ohlcv: number[] | null }
export interface EventRow {
  external: string; category: 'cyber' | 'outage' | 'weather' | 'quake'; published: number;
  title: string; subtype: string; sector: string; region: string; reference: string;
}
export type Batch = { prices: HistoryRow[]; events: EventRow[] };
const iso = (t: number) => new Date(t).toISOString();
export function plan(now: number) {
  const stop = Math.floor(now/hour)*hour;
  const tasks: Job[] = [];
  function add(source: Source, prefix: string, params: Record<string,string>, tag: string,
    start: number, end: number, refresh: number) {
    tasks.push({source, url: prefix+'?'+new URLSearchParams(params).toString(),
      bucket: tag+'-'+start, start, end, refresh, tag});
  }
  add('research-fred','https://fred.stlouisfed.org/graph/fredgraph.csv',
    {id:'SP500,NASDAQCOM',cosd:'2024-01-01'},'indices',begin,stop,day);
  add('research-usgs','https://earthquake.usgs.gov/fdsnws/event/1/query',
    {format:'geojson',starttime:'2024-01-01',minmagnitude:'6'},'global',begin,stop,day);
  for (let year = new Date(now).getUTCFullYear(); year >= 2024; year--) {
    const first = Date.UTC(year,0,1);
    const next = Date.UTC(year+1,0,1);
    add('research-iem','https://mesonet.agron.iastate.edu/json/vtec_events.py',
      {wfo:'HGX', year:String(year)},'HGX',first,Math.min(next,stop),next <= stop ? Infinity : day);
    for (let month = 9; month >= 0; month -= 3) {
      const start = Date.UTC(year,month,1);
      if (start >= stop) continue;
      const until = Date.UTC(year,month+3,1);
      const end = Math.min(stop,until);
      for (const term of terms) {
        add('research-hn','https://hn.algolia.com/api/v1/search_by_date',{
          query:term, tags:'story', numericFilters:'created_at_i>='+start/1000+',created_at_i<'+end/1000,
          restrictSearchableAttributes:'title',typoTolerance:'false',hitsPerPage:'1000',
          attributesToRetrieve:'title,url,created_at_i,objectID',attributesToHighlight:'none',
        },term,start,end,until<=stop ? Infinity : 6*hour);
      }
    }
  }
  const width = 12*day;
  for (let start = begin+Math.floor((stop-1-begin)/width)*width; start>=begin; start-=width) {
    const end = Math.min(start+width,stop);
    for (const symbol of ['BTC-USD','ETH-USD']) {
      add('research-coinbase','https://api.exchange.coinbase.com/products/'+symbol+'/candles',
        {granularity:'3600',start:iso(start),end:iso(end)},symbol,start,end,end===start+width ? Infinity : hour);
    }
  }
  // Coinbase already provides BTC and ETH. Keep these jobs independent so
  // an unavailable quote never interrupts the existing research sources.
  for (const symbol of ['GC=F','CL=F','BZ=F','NG=F','AUDUSD=X','EURUSD=X','GBPUSD=X',
    'JPY=X','CAD=X','CHF=X','NZDUSD=X','SI=F','HG=F','SOL-USD','ES=F','NQ=F','ZC=F','ZW=F',
    'BA','GD','LMT','NOC','PLTR','RTX']) {
    add('research-hourly','http://yfinance-proxy:8321/history/hourly',
      {symbol,period:'1y'},symbol,begin,stop,6*hour);
  }
  return tasks;
}

const post = z.object({objectID:z.string().regex(/^\d+$/),title:z.string().nullish(),url:z.string().nullish(),created_at_i:z.number().int()});
export function classify(hit: z.infer<typeof post>): EventRow | null {
  if (!hit.url || !hit.title) return null;
  let origin: URL;
  try { origin = new URL(hit.url); } catch { return null; }
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password) return null;
  const title = hit.title.trim().replace(/\s+/g,' ').slice(0,250);
  if (/^(?:ask hn|show hn|tell hn)|\?|\b(how to|tips|guide|survey|podcast|webinar|prevention|preventing|protect against|simulation|tutorial|forecast|predictions?|explained|could|might)\b/i.test(title)) return null;
  const cyber = /\b(cyber[ -]?attacks?|ransomware|data breach(?:es)?)\b/i.test(title);
  if (!cyber && !/\boutages?\b/i.test(title)) return null;
  if (cyber && !/\b(hit|attacked|suffer\w*|target\w*|affect\w*|disrupt\w*|claim\w*|shut\w*|leak\w*|stolen|steal\w*|expos\w*|disclos\w*|victim\w*|report\w*|cripple\w*|confirm\w*|impact\w*|down|halt\w*|following|after|at|on|million|users|patients|customers)\b/i.test(title)) return null;
  const sector = /\b(banks?|financial|payment\w*|insurance)\b/i.test(title) ? 'Finance'
    : /\b(health\w*|hospitals?|patients?|medical|pharma\w*)\b/i.test(title) ? 'Health'
    : /\b(crypto\w*|bitcoin|ethereum|coinbase|wallets?)\b/i.test(title) ? 'Crypto'
    : /\b(oil|gas|pipeline\w*|grid|power|energy)\b/i.test(title) ? 'Energy'
    : /\b(airport\w*|airline\w*|rail\w*|shipping|logistics|transport\w*)\b/i.test(title) ? 'Transport'
    : /\b(microsoft|google|apple|cloud|aws|telecom\w*|software|internet|amazon|meta)\b/i.test(title) ? 'Technology' : 'Other';
  const region = title.match(/\b(US|UK|EU|Canada|China|India|Australia|Japan|Europe|Ukraine|Russia|France|Germany)\b/)?.[0] ?? 'Unspecified';
  return { external:hit.objectID, category:cyber?'cyber':'outage', title, published:hit.created_at_i*1000,
    reference:'https://news.ycombinator.com/item?id='+hit.objectID, sector,region,
    subtype:!cyber?'Service outage':/ransomware/i.test(title)?'Ransomware':/data breach/i.test(title)?'Data breach':'Cyberattack' };
}

export function parse(job: Job, raw: string): Batch {
  const prices: HistoryRow[] = [], events: EventRow[] = [];
  const include = (t:number) => t>=job.start && t<job.end;
  if (job.source === 'research-hourly') {
    const payload=z.object({symbol:z.literal(job.tag),frame:z.object({
      columns:z.array(z.string()),index:z.array(z.number().int().positive()).max(9000),
      data:z.array(z.array(z.number().nullable())).max(9000),
    })}).parse(JSON.parse(raw));
    const {columns,index,data}=payload.frame;
    const closeColumn=columns.indexOf('Close');
    if(closeColumn<0 || data.length!==index.length) throw new Error('Invalid candle frame');
    const seen=new Set<number>();
    for(const [i,start] of index.entries()) {
      const close=data[i]?.[closeColumn];
      const cutoff=start+hour;
      // Stock bars can start on the half-hour. Use the actual end of a
      // complete interval, skipping abbreviated final regular-session bars.
      if(!include(start)||cutoff>job.end||start%(hour/2)!==0||!close||close<=0||seen.has(cutoff))continue;
      if(!job.tag.includes('=') && !job.tag.includes('-')) {
        const local=Number(new Date(start).toLocaleString('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'}));
        if(local<9||local>=15)continue;
      }
      seen.add(cutoff);
      prices.push({symbol:job.tag,cutoff,close,ohlcv:null});
    }
    if(!prices.length)throw new Error('No completed hourly candles');
  } else if (job.source === 'research-fred') {
    const [header,...rows] = raw.trim().split(/\r?\n/);
    if (header !== 'observation_date,SP500,NASDAQCOM') throw new Error('Unexpected FRED columns');
    for (const line of rows) {
      const [date,sp,nasdaq] = line.split(',');
      // US close using the DST offset on that date. Early closes are delayed to regular close.
      const noon = Date.parse(date+'T12:00:00Z');
      if (!Number.isFinite(noon) || noon<begin) continue;
      const local = Number(new Date(noon).toLocaleString('en-US',{hour:'2-digit',timeZone:'America/New_York',hourCycle:'h23'}));
      const cutoff = noon+(16-local)*hour;
      if (cutoff>job.end) continue;
      for (const [symbol,value] of [['SP500',sp],['NASDAQCOM',nasdaq]] as const) {
        if (value && Number(value)>0 && Number.isFinite(Number(value))) prices.push({symbol,cutoff,close:Number(value),ohlcv:null});
      }
    }
  } else if (job.source === 'research-coinbase') {
    const candle = z.tuple([z.number().int(),z.number(),z.number(),z.number(),z.number().positive(),z.number().nonnegative()]);
    for (const [start,low,high,open,close,volume] of z.array(candle).parse(JSON.parse(raw))) {
      if (include(start*1000) && start%3600===0) prices.push({symbol:job.tag,cutoff:start*1000+hour,close,ohlcv:[open,high,low,close,volume]});
    }
  } else if (job.source === 'research-hn') {
    const page=z.object({hits:z.array(post),nbHits:z.number(),nbPages:z.number()}).parse(JSON.parse(raw));
    if (page.nbPages>1 || page.nbHits>page.hits.length) throw new Error('Truncated news interval');
    for (const hit of page.hits) {
      const event=classify(hit);
      if (event && include(event.published)) events.push(event);
    }
  } else if (job.source === 'research-iem') {
    const schema=z.object({wfo:z.literal('HGX'),events:z.array(z.object({product_issue:z.string().nullable(),significance:z.string(),
      ph_name:z.string(),eventid:z.number(),url:z.string(),phenomena:z.string()}))});
    for (const w of schema.parse(JSON.parse(raw)).events) {
      const published=Date.parse(w.product_issue ?? '');
      if (w.significance!=='W' || !include(published) || !w.url.startsWith('https://mesonet.agron.iastate.edu/vtec/')) continue;
      events.push({external:w.url,category:'weather',title:w.ph_name+' warning #'+w.eventid,published,
        sector:'Weather',region:'Houston / Galveston',subtype:w.ph_name,reference:w.url});
    }
  } else {
    const schema=z.object({features:z.array(z.object({id:z.string(),properties:z.object({mag:z.number(),updated:z.number(),title:z.string()})}))});
    for (const q of schema.parse(JSON.parse(raw)).features) {
      const {mag,updated,title}=q.properties;
      if (mag>=6 && include(updated)) events.push({external:q.id,category:'quake',title,published:updated,region:'Global',
        sector:'Seismic', subtype:mag>=7?'M7+':'M6–6.9',reference:'https://earthquake.usgs.gov/earthquakes/eventpage/'+encodeURIComponent(q.id)});
    }
  }
  if (['research-coinbase','research-fred'].includes(job.source) && prices.length===0) throw new Error('Empty price response');
  return {prices,events};
}
