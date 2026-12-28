'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Download, RefreshCw, Send, Upload } from 'lucide-react';
import { evaluate, features, hour, instruments, minimum, parseSnapshot, type Prediction, type Snapshot, type Storage } from '@/lib/market-lab/model';
import { context } from '@/lib/market-lab/context';
import './lab.css';

const date = (t: number) => new Date(t).toISOString().slice(0,16).replace('T',' ');
const pct = (n?: number | null) => n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(3) + '%';
const bytes = (n: number) => n < 1e9 ? (n/1e6).toFixed(1)+' MB' : (n/1e9).toFixed(2)+' GB';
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
    <svg viewBox="0 0 720 170" role="img" aria-label="Observed returns as bars and forecast returns as dots, centered at zero">
      {[6,45,85,125,164].map(v => <path key={v} d={'M0 '+v+' H720'} stroke={v===85 ? '#657986' : '#23313c'} />)}
      {slice.map((s,i) => <g key={s.t}>
        <title>{date(s.t)} UTC · Forecast {pct(s.model)} · Observed {pct(s.actual)}</title>
        <path d={'M'+x(i)+' 85 V'+y(s.actual!)} stroke="#8898ac" strokeWidth={Math.min(15,430/slice.length)} />
        <circle cx={x(i)} cy={y(s.model)} r="2.8" fill="#52e1d0" />
      </g>)}
    </svg>
    <div className="lab-row"><small>{date(slice[0].t)}</small><small>±{bound.toFixed(3)}% · UTC</small><small>{date(slice.at(-1)!.t)}</small></div>
  </>;
}

function Ask({ summary }: { summary: ReturnType<typeof context> }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [sending, setSending] = useState(false);
  async function ask() {
    setSending(true);
    try {
      const response = await fetch('/api/v1/markets/ask', {method:'POST',
        headers:{'content-type':'application/json','x-osiris-lab':'1'},body:JSON.stringify({question,summary})});
      const data = await response.json();
      setAnswer(data.answer ?? data.error);
    } catch { setAnswer('Could not reach Ask OSIRIS. Please try again.'); }
    finally { setSending(false); }
  }
  return <section className="lab-card">
    <div className="lab-row"><h2>Ask OSIRIS</h2><small>OpenAI</small></div>
    <p>Ask about this {summary.symbol} run. Only your question and a summary of the selected results go to OpenAI.</p>
    <button className="prompt" onClick={()=>setQuestion(summary.scored ? 'Does World-State improve on both baselines? Explain the evidence and limits.' : 'What data do I still need to test this forecast?')}>
      {summary.scored ? 'Does World-State help?' : 'What data is still missing?'} <ArrowUpRight size={14}/>
    </button>
    <form onSubmit={event=>{event.preventDefault();void ask();}}>
      <textarea aria-label="Question about the results" placeholder="Ask about accuracy, signals or coverage…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={800} required rows={3}/>
      <button className="accent" disabled={sending || !question.trim()}><Send size={15}/>{sending?'Asking…':'Ask about this run'}</button>
    </form>
    <p aria-live="polite" className="reply">{answer}</p>
  </section>;
}

export default function MarketLab() {
  const [symbol,setSymbol] = useState('BTC');
  const [days,setDays] = useState(30);
  const [snapshot,setSnapshot] = useState<Snapshot | null>(null);
  const [storage,setStorage] = useState<Storage | null>(null);
  const [error,setError] = useState('');
  const [imported,setImported] = useState(false);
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
        setSnapshot(parseSnapshot(payload));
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
      setImported(true); setSnapshot(data); setSymbol(data.symbol); setStorage(null); setError(''); setLoadedAt(Date.now());
    } catch (e) { setError(e instanceof Error ? e.message : 'Cannot open file.'); }
  }
  const result = useMemo(()=>evaluate(snapshot?.rows ?? []),[snapshot]);
  const { model, priceOnly, flat, scored, eligible, pending } = result;
  const rows = snapshot?.rows ?? [];
  const latest = rows.at(-1);
  const live = pending && !imported && loadedAt < pending.t+hour && (['BTC','ETH','SOL','BTC-USD','ETH-USD'].includes(symbol)
    || new Date(pending.t).toLocaleString('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'}) !== '16');
  const diff = model && priceOnly ? priceOnly.mae - model.mae : null;
  function reset() {setSnapshot(null);setStorage(null);setError('');setImported(false);refresh(n=>n+1);}
  return <main className="lab"><div className="lab-wrap">
    <nav className="lab-row"><Link href="/worldstate"><Activity size={20}/> OSIRIS　/　World-State</Link>
      <small>{imported?'Imported snapshot':loadedAt?'Last read '+date(loadedAt)+' UTC':'Connecting to World-State'}</small></nav>
    <div className="lab-row lab-title"><div><h1>Market lab</h1><p>Can world events improve a one-hour price forecast?</p></div>
      <div className="lab-actions">
        <select aria-label="Instrument" value={symbol} disabled={imported} onChange={e=>{setSymbol(e.target.value);reset();}}>{instruments.map(s=><option key={s}>{s}</option>)}</select>
        {!imported && <select aria-label="Lookback" value={days} onChange={e=>{setDays(+e.target.value);reset();}}>{[7,30,90,365].map(d=><option key={d} value={d}>{d} days</option>)}</select>}
        <button onClick={reset}><RefreshCw size={15}/>{imported?'Back to live':'Refresh'}</button>
        <button onClick={()=>file.current?.click()}><Upload size={15}/>Import</button>
        <input ref={file} hidden type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0]; if(f) void openExport(f);e.target.value='';}}/>
        <button disabled={!rows.length} onClick={()=>save(JSON.stringify(snapshot),symbol+'-osiris.json')}><Download size={15}/>Save</button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {snapshot && <>
    <div className="lab-stats">
      <div><small>{symbol} · last close</small><strong>{latest ? latest.price.toLocaleString('en-US',{maximumFractionDigits:5}) : '—'}</strong><p>{latest ? date(latest.t)+' UTC' : 'Waiting for a closed hour'}</p></div>
      <div><small>Next hour · inferred</small><strong className="aqua">{live ? pct(pending.model):'—'}</strong><p>{live ? 'Until '+date(pending.t+hour)+' UTC' : imported?'Historical replay':'Needs fresh, consecutive data'}</p></div>
      <div><small>Scored forecasts</small><strong>{scored.length.toLocaleString()}</strong><p>{rows.length} hourly observations</p></div>
      <div><small>Direction accuracy</small><strong>{model?.direction == null?'—':model.direction.toFixed(1)+'%'}</strong><p>{model?.moving ?? 0} non-flat outcomes</p></div>
    </div>
    <div className="lab-grid"><div className="lab-stack">
      <section className="lab-card">
        <h2>{!model ? 'Collecting training history' : 'Forecast error'}</h2>
        {!model ? <>
          <p>{Math.min(eligible,minimum)} of {minimum} training examples. Scoring starts with the next eligible outcome. With continuous quotes, allow about 52 hours from a fresh start.</p>
          <progress value={Math.min(eligible,minimum)} max={minimum}/>
          <p>Each example needs four consecutive hourly closes and at least one observed event feed at forecast time. You can also import a previous OSIRIS export.</p>
        </> : <>
          <p>{diff === 0 ? 'Equal mean absolute error to price alone.' : 'World-State has '+Math.abs(diff!).toFixed(4)+' percentage points '+(diff!>0?'less':'more')+' mean absolute error than price alone.'} {scored.length<100 && 'Small sample. Treat this as preliminary.'}</p>
          <table><thead><tr><th>Model</th><th>MAE</th><th>RMSE</th><th>Direction</th></tr></thead>
          <tbody>{[model,priceOnly!,flat!].map((m,i)=><tr key={i}><td>{['Price + World-State','Price only','No change'][i]}</td><td>{m.mae.toFixed(4)}</td><td>{m.rmse.toFixed(4)}</td><td>{m.direction==null?'—':m.direction.toFixed(1)+'%'}</td></tr>)}</tbody></table>
          <p>Lower errors are better. Both error measures use percentage points of return.</p>
        </>}
        <details><summary>How this test works</summary><p>At each UTC hour, we predict the next return from the previous two returns. World-State adds log counts of new records first collected in that hour. A missing count uses the training mean. Each ridge regression fits only the previous 48–720 resolved examples. No gaps are bridged.</p>
          <p>Closes are recent collected quotes. Equities and futures use weekday US daytime hours only. Delayed prices, holidays and contract rolls can distort results. These are replays without fees, spreads or execution. They do not establish profitability or causation.</p></details>
      </section>
      {scored.length>0 && <section className="lab-card"><Chart scores={scored}/>
        <button onClick={()=>save(['cutoff_utc,close,forecast_pct,price_only_pct,actual_pct',...scored.map(s=>[new Date(s.t).toISOString(),s.price,s.model,s.priceOnly,s.actual].join(','))].join('\n'),symbol+'-scores.csv')}><Download size={15}/>Export scored hours</button>
      </section>}
      <section className="lab-card"><h2>Signals available at each cutoff</h2><p>New records in the latest closed price hour. A dash means no reading.</p>
        <table><thead><tr><th>Signal</th><th>New</th><th>Hours covered</th></tr></thead><tbody>
          {features.map(k=><tr key={k}><td>{labels[k]}</td><td>{latest?.[k]??'—'}</td><td>{rows.filter(r=>r[k]!==null).length} / {rows.length}</td></tr>)}
        </tbody></table></section>
    </div><div className="lab-stack">
      <Ask key={symbol+':'+days+':'+imported+':'+latest?.t} summary={context(snapshot,result,imported)}/>
      {storage && <section className="lab-card"><h2>Storage &amp; collection</h2>
        <p>Last successful price feed<br/>{storage.lastFeed ? date(Date.parse(storage.lastFeed))+' UTC' : 'No successful run yet'}</p>
        <div className="lab-row">PostgreSQL <b>{bytes(storage.databaseBytes)}</b></div>
        <div className="lab-row">Archive logged <b>{bytes(storage.archiveBytes)}</b></div>
        <div className="lab-row">Archived in 24h <b>{bytes(storage.archiveDay)}</b></div>
        <p>Archive totals use collector write logs. Filesystem overhead and backups are excluded.</p>
        <Link href="/worldstate">Inspect collector health <ArrowUpRight size={15}/></Link>
      </section>}
    </div></div>
    </>}
  </div></main>;
}
