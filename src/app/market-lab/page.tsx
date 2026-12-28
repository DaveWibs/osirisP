'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Dashboard } from './Dashboard';
import { InstrumentPicker, QuoteStrip, type Quotes } from './InstrumentPicker';
import { bySymbol, catalogue, formatPrice, type Quote } from '@/lib/market-lab/instruments';
import { ArrowUpRight, Download, RefreshCw, Upload } from 'lucide-react';
import { evaluate, features, hour, instruments, minimum, parseSnapshot, type Prediction, type Snapshot, type Storage } from '@/lib/market-lab/model';
import { context } from '@/lib/market-lab/context';
import { Ask } from './Ask';

const date = (t: number) => new Date(t).toISOString().slice(0,16).replace('T',' ');
const pct = (n?: number | null) => n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(3) + '%';
const bytes = (n: number) => n < 1e9 ? (n/1e6).toFixed(1)+' MB' : (n/1e9).toFixed(2)+' GB';
const replayLabels = { news: 'Cyber & outage posts', quakes: 'USGS M6+ updates', weather: 'Houston warnings' };
const labels = { news: 'BBC world news', quakes: 'USGS earthquakes', weather: 'US weather alerts' };

function save(text: string, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Chart({ scores }: { scores: Prediction[] }) {
  const slice = scores.slice(-100);
  const bound = Math.max(0.001, ...slice.flatMap(s => [Math.abs(s.model), Math.abs(s.actual!)]));
  const x = (i: number) => (i + 0.5) * 720 / slice.length;
  const y = (n: number) => 85 - 79*n/bound;
  return <>
    <div className="lab-row"><h2>Last {slice.length} scored hours</h2><small><span className="aqua">● Forecast</span>　● Observed</small></div>
    <svg className="live-chart" viewBox="0 0 720 170" role="img" aria-label="Observed returns as bars and forecast returns as dots, centered at zero">
      {[6,45,85,125,164].map(v => <path key={v} d={'M0 '+v+' H720'} stroke={v===85 ? 'var(--muted)' : 'var(--line)'} />)}
      {slice.map((s,i) => <g key={s.t}>
        <title>{date(s.t)} UTC · Forecast {pct(s.model)} · Observed {pct(s.actual)}</title>
        <path d={'M'+x(i)+' 85 V'+y(s.actual!)} stroke="var(--muted)" strokeWidth={Math.min(15,430/slice.length)} />
        <circle cx={x(i)} cy={y(s.model)} r="2.8" fill="var(--positive)" />
      </g>)}
    </svg>
    <div className="lab-row"><small>{date(slice[0].t)}</small><small>±{bound.toFixed(3)}% · UTC</small><small>{date(slice.at(-1)!.t)}</small></div>
  </>;
}

export default function MarketLab() {
  return <Suspense fallback={<Dashboard current="Market lab" ask={null}>
    <h1>Hourly market forecasts</h1><p role="status">Reading instruments…</p>
  </Dashboard>}><HourlyLab/></Suspense>;
}

function HourlyLab() {
  const params = useSearchParams();
  const requested = params.get('symbol') ?? '';
  const [quotes,setQuotes] = useState<Quotes>({});
  const [canForecast,setCanForecast] = useState(false);
  const [days,setDays] = useState(30);
  const [archive,setArchive] = useState<Snapshot|null>(null);
  const [mode,chooseMode] = useState<'auto'|'archive'|'live'>('auto');
  const [loaded,setSnapshot] = useState<Snapshot | null>(null);
  const [storage,setStorage] = useState<Storage | null>(null);
  const [error,setError] = useState('');
  const [imported,setImported] = useState(false);
  const symbol = imported && loaded ? loaded.symbol : instruments.includes(requested) ? requested : 'BTC';
  const captured = loaded?.symbol===symbol ? loaded : null;
  const history = archive?.symbol===symbol ? archive : null;
  const liveResult=useMemo(()=>evaluate(captured?.rows??[]),[captured]);
  const showHistory=!imported && !!history?.rows.length && (mode==='archive'||(mode==='auto'&&!liveResult.model));
  const snapshot = showHistory ? history : captured;
  const replay = !!snapshot?.replay;
  const provider = ['BTC','ETH','BTC-USD','ETH-USD'].includes(symbol) ? 'Coinbase' : 'Yahoo Finance';
  const item = bySymbol[symbol];
  const quote = quotes[symbol];
  const [generation,refresh] = useState(0);
  const [loadedAt,setLoadedAt] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if (imported) return;
    const ctrl = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/v1/markets/lab?symbol='+encodeURIComponent(symbol)+'&days='+days, { signal:ctrl.signal });
        const payload = await response.json();
        if (ctrl.signal.aborted) return;
        if (!response.ok) throw new Error(payload.error);
        const data = parseSnapshot(payload);
        if(data.symbol!==symbol) throw new Error('Quote response did not match this instrument.');
        const past=payload.archive ? parseSnapshot(payload.archive) : null;
        if(past && (past.symbol!==symbol || !past.replay)) throw new Error('Unexpected archive response.');
        setArchive(past);
        setSnapshot(data);
        setCanForecast(payload.canForecast===true);
        setQuotes(Object.fromEntries((payload.quotes as Quote[]).map(q=>[q.symbol,q])));
        setStorage(payload.storage);
        setLoadedAt(Date.now());
        setError('');
      } catch (e) {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Data unavailable.');
      }
    }
    void load();
    const timer = setInterval(load,300000);
    return ()=>{ctrl.abort(); clearInterval(timer);};
  },[symbol,days,imported,generation]);

  async function openExport(f:File) {
    try {
      if (f.size > 2_000_000) throw new Error('Export is larger than 2 MB.');
      const data = parseSnapshot(JSON.parse(await f.text()));
      setImported(true); setArchive(null); setSnapshot(data); setQuotes({}); setStorage(null); setError(''); setLoadedAt(Date.now());
    } catch (e) { setError(e instanceof Error ? e.message : 'Cannot open file.'); }
  }
  const result = useMemo(()=>showHistory ? evaluate(history?.rows ?? []) : liveResult,[showHistory,history,liveResult]);
  const { model, priceOnly, flat, scored, eligible, pending } = result;
  const rows = snapshot?.rows ?? [];
  const latest = rows.at(-1);
  const live = pending && !replay && !imported && canForecast && loadedAt < pending.t+hour;
  const schedule = item.group==='Crypto' ? 'Every hour, including weekends'
    : item.group==='Currencies' ? 'Sunday 17:00 to Friday 17:00 New York time'
    : ['Energy','Metals'].includes(item.group) ? 'Sunday 18:00 to Friday 17:00 New York time, excluding the daily 17:00–18:00 break'
    : 'Weekday closes from 10:00 to 16:00 New York time';
  const diff = model && priceOnly ? priceOnly.mae - model.mae : null;
  function reset() {setArchive(null);setLoadedAt(0);setSnapshot(null);setStorage(null);setError('');setImported(false);refresh(n=>n+1);}
  function choose(next:string) {
    if(next===symbol) return;
    const url = new URL(window.location.href);
    url.searchParams.set('symbol',next);
    window.history.replaceState(null,'',url);
    chooseMode('auto');
    reset();
  }
  return <Dashboard current="Market lab"
    ask={snapshot && <Ask key={symbol+':'+days+':'+imported+':'+replay+':'+latest?.t} description={item.name+' · '+symbol+(replay?' · Historical replay':' · Hourly forecast')} summary={context(snapshot,result,imported)}/>}>
    <div className="lab-row lab-title">
      <h1>Hourly market forecasts</h1>
      <div className="selectors">
        <InstrumentPicker label="Instrument" items={catalogue} symbol={symbol} quotes={quotes} disabled={imported} onPick={choose}/>
        {!imported && <label>Lookback<select value={days} onChange={e=>{setDays(+e.target.value);reset();}}>
          {[7,30,90,365].map(d=><option key={d} value={d}>{d} days</option>)}
        </select></label>}
        <div className="lab-actions">
          <button onClick={reset}><RefreshCw size={15}/>{imported?'Back to live':'Refresh'}</button>
        <button onClick={()=>file.current?.click()}><Upload size={15}/>Import</button>
        <input ref={file} hidden type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0]; if(f) void openExport(f);e.target.value='';}}/>
        <button disabled={!rows.length} onClick={()=>save(JSON.stringify(snapshot),symbol+(replay?'-replay':'')+'-osiris.json')}><Download size={15}/>Save</button>
        </div>
      </div>
    </div>
    {!imported && <>
      <div className="quote-caption">
        <small>Latest collected quotes · Select a market</small>
        <small>Prices may be delayed<span className="hover-hint"> · Hover for details</span></small>
      </div>
      <QuoteStrip symbol={symbol} quotes={quotes} onPick={choose}/>
    </>}
    <div className="instrument-note" aria-live="polite">
      <strong>{item.name} · {symbol}</strong>
      <span>{item.description}</span>
      {!imported && <span>{item.source} · {quote ? formatPrice(symbol,quote.price)+' collected '+date(quote.observed)+' UTC' : error ? 'Quotes unavailable' : !snapshot ? 'Reading quotes…' : 'Awaiting first quote'}</span>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!imported && captured && <div className="lab-source">
      <div role="group" aria-label="Data for forecasts">
        <button aria-pressed={showHistory} disabled={!history?.rows.length} onClick={()=>chooseMode('archive')}>Historical replay · {history?.rows.length.toLocaleString()??'—'}</button>
        <button aria-pressed={!showHistory} onClick={()=>chooseMode('live')}>Live collection · {captured.rows.length.toLocaleString()}</button>
      </div>
      <small>{showHistory ? provider+' · Reconstructed hours · '+date(rows[0].t)+' to '+date(latest!.t)+' UTC'
        : !history?.rows.length ? history?'Waiting for the first archive batch. The page refreshes automatically.':'History unavailable. Live collection is separate.'
        : 'First-seen hours only · '+liveResult.eligible+' eligible training examples'}</small>
    </div>}
    {replay && imported && <p>Imported historical replay · Reconstructed event times</p>}
    {!snapshot && !error && <p role="status">Reading the latest price observations…</p>}
    {snapshot && <>
      <dl className="lab-stats">
        <div><dt>{symbol} · last hourly close</dt><dd>{latest ? formatPrice(symbol,latest.price) : '—'}</dd><small>{latest ? date(latest.t)+' UTC' : 'Waiting for a closed hour'}</small></div>
        {replay ? <div><dt>Last scored estimate</dt><dd>{pct(scored.at(-1)?.model)}</dd>
          <small>{scored.length?'Observed '+pct(scored.at(-1)?.actual):'More history needed'}</small></div> :
          <div><dt>Next hour · estimate</dt><dd>{live ? pct(pending.model):'—'}</dd><small>{live ? 'Until '+date(pending.t+hour)+' UTC' : imported?'Imported observations':'Needs fresh, consecutive data'}</small></div>}
        <div><dt>Scored forecasts</dt><dd>{scored.length.toLocaleString()}</dd><small>{rows.length} hourly observation{rows.length===1?'':'s'}</small></div>
        <div><dt>Direction accuracy</dt><dd>{model?.direction == null?'—':model.direction.toFixed(1)+'%'}</dd><small>{model?.moving ?? 0} non-flat outcomes</small></div>
      </dl>
      <div className="lab-grid">
        <div>
      {scored.length>0 && <section className="lab-card"><Chart scores={scored}/>
        <button className="outlined" onClick={()=>save(['cutoff_utc,close,forecast_pct,price_only_pct,actual_pct',...scored.map(s=>[new Date(s.t).toISOString(),s.price,s.model,s.priceOnly,s.actual].join(','))].join('\n'),symbol+(replay?'-replay':'')+'-scores.csv')}><Download size={15}/>Export scored hours</button>
      </section>}
      <section className="lab-card">
        <h2>{!model ? replay?'Limited historical coverage':'Collecting training history' : 'Forecast error'}</h2>
        {replay && <p>Historical test only. Each estimate uses earlier completed hours. Prices and report timestamps may have been revised. The live model trains on fresh observations separately.</p>}
        {!model ? <>
          {!imported && !replay && <p><b>Sampling window</b> · {schedule}. {quote && !latest && 'The collected quote above has no eligible completed hour yet.'}</p>}
          <p>{Math.min(eligible,minimum)} of {minimum} training examples. Scoring starts with the next eligible outcome. {item.group==='Crypto' ? 'Allow at least 52 hours with uninterrupted data.' : 'Session breaks and missing observations extend training time.'}</p>
          <progress value={Math.min(eligible,minimum)} max={minimum}/>
          <p>Each example needs four consecutive hourly closes and at least one observed event feed at forecast time. You can also import a previous OSIRIS export.</p>
        </> : <>
          <p>{diff === 0 ? 'Equal mean absolute error to price alone.' : 'World-State has '+Math.abs(diff!).toFixed(4)+' percentage points '+(diff!>0?'less':'more')+' mean absolute error than price alone.'} {scored.length<100 && 'Small sample. Treat this as preliminary.'}</p>
          <div className="table-wrap"><table><thead><tr><th>Model</th><th>MAE</th><th>RMSE</th><th>Direction</th></tr></thead>
          <tbody>{[model,priceOnly!,flat!].map((m,i)=><tr key={i}><td>{['Price + World-State','Price only','No change'][i]}</td><td>{m.mae.toFixed(4)}</td><td>{m.rmse.toFixed(4)}</td><td>{m.direction==null?'—':m.direction.toFixed(1)+'%'}</td></tr>)}</tbody></table></div>
          <p>Lower errors are better. Both error measures use percentage points of return.</p>
        </>}
        <details><summary>How this test works</summary><p>We predict the next hourly return from the previous two returns. World-State adds log counts of {replay?'archived reports dated in the preceding hour':'new records first collected in that hour'}. A missing count uses the training mean. Each ridge regression fits only the previous 48–720 resolved examples. No gaps are bridged.</p>
          <p>{replay ? 'The replay uses historical price bars, Hacker News submissions linking to cyber or outage reports, earthquake revisions and Houston-area warning issue times. A zero requires archive coverage.' : 'Closes use quotes collected near the end of each hour. '+schedule+'. Collection time can differ from trade time.'} Delayed prices, holidays and contract rolls can distort results. These are replays without fees, spreads or execution. They do not establish profitability or causation.</p></details>
      </section>
        </div>
        <div className="lab-side">
      <section className="lab-card"><h2>Signals at each cutoff</h2><p>{replay?'Archived reports dated in the last price hour.':'New records in the latest closed price hour.'} A dash means no reading.</p>
        <div className="table-wrap"><table><thead><tr><th>Signal</th><th>New</th><th>Hours covered</th></tr></thead><tbody>
          {features.map(k=><tr key={k}><td>{(replay?replayLabels:labels)[k]}</td><td>{latest?.[k]??'—'}</td><td>{rows.filter(r=>r[k]!==null).length} / {rows.length}</td></tr>)}
        </tbody></table></div></section>
      {storage && <section className="lab-card"><h2>Storage &amp; collection</h2>
        <p>Last successful price feed<br/>{storage.lastFeed ? date(Date.parse(storage.lastFeed))+' UTC' : 'No successful run yet'}</p>
        <div className="lab-row">PostgreSQL <b>{bytes(storage.databaseBytes)}</b></div>
        <div className="lab-row">Archive logged <b>{bytes(storage.archiveBytes)}</b></div>
        <div className="lab-row">Archived in 24h <b>{bytes(storage.archiveDay)}</b></div>
        <p>Archive totals use collector write logs. Filesystem overhead and backups are excluded.</p>
        <Link href="/worldstate" className="storage-link">Inspect collector health <ArrowUpRight size={15}/></Link>
      </section>}
        </div>
      </div>
      <footer className="lab-row ruled">
        <small>{imported?'Imported snapshot · stays in this tab':'Last read '+date(loadedAt)+' UTC · Refreshes every five minutes'}</small>
        <Link href="/research" className="storage-link">Study historical reports <ArrowUpRight size={15}/></Link>
      </footer>
    </>}
  </Dashboard>;
}
