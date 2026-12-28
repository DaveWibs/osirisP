'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, Download, RefreshCw } from 'lucide-react';
import { measuredEvidence } from '@/lib/market-lab/evidence';
import { suggestedStudy } from '@/lib/market-lab/question';
import { Ask } from '../market-lab/Ask';
import { duration, groups, highImpact, horizons, hourly, markets, recovery, sectors, study, type Group, type History, type Market, type Pair, type Selection, type Study } from '@/lib/market-lab/study';
import '../market-lab/lab.css';
import './research.css';

const labels={cyber:'Cyber incident reports',ransomware:'Ransomware reports',breach:'Data breach reports',outage:'Service outage reports',weather:'Houston weather warnings',quake:'M6+ earthquake updates'};
const names={'BTC-USD':'Bitcoin / USD','ETH-USD':'Ethereum / USD',NASDAQCOM:'Nasdaq Composite',SP500:'S&P 500'};
const iso=(t:number)=>new Date(t).toISOString();
const stamp=(t:number)=>iso(t).slice(0,16).replace('T',' ');
const signed=(n:number,unit=' pp')=>(n>0?'+':'')+n.toFixed(3)+unit;
type Archive=History & {sources:{id:string;name:string;status:string;updated:string|null}[]};
const initial:Selection={market:'NASDAQCOM',group:'cyber',sector:'All',year:2024,cost:10,horizon:1};

function download(result:Study, paired:boolean) {
  const rows=paired ? ['event_start_utc,end_utc,control_start_utc,return_pct,control_pct,difference_pp,report_count,first_report',
    ...result.pairs.map(p=>[iso(p.t),iso(p.end),iso(p.controlTime),p.actual,p.control,p.delta,p.count,p.item.reference].join(','))]
    : ['start_utc,end_utc,actual_pct,full_pct,without_signal_pct,price_only_pct,momentum_pct,flat_pct,boosted_pct',
      ...result.trials.map(p=>[iso(p.t),iso(p.end),p.actual,p.full,p.other,p.price,p.momentum,p.flat,p.trees].join(','))];
  const a=document.createElement('a');
  const {market,group,horizon,year,sector}=result.selection;
  a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));
  a.download=[market,group,sector,result.selection.region??'All',year,horizon,paired?'pairs':'replay'].join('-')+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

function Months({pairs}:{pairs:Pair[]}) {
  const grouped=new Map<string,number[]>();
  for(const p of pairs) {
    const month=iso(p.t).slice(0,7);
    grouped.set(month,[...(grouped.get(month)??[]),p.delta]);
  }
  const first=new Date(pairs[0].t);
  const months=[];
  for(let t=Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),1); t<=pairs.at(-1)!.t; ) {
    const name=iso(t).slice(0,7);
    const v=grouped.get(name)??[];
    months.push({name,n:v.length,value:v.length?v.reduce((a,b)=>a+b,0)/v.length:0});
    const d=new Date(t);
    t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);
  }
  const max=Math.max(.001,...months.map(m=>Math.abs(m.value)));
  const w=610/months.length;
  return <>
    <div className="lab-row"><h2>Monthly return difference</h2><small>Report minus control · pp</small></div>
    <svg viewBox="0 0 680 184" role="img" aria-label="Average difference in returns for each event month. Green above zero and orange below.">
      {[-1,0,1].map(i=><g key={i}>
        <text x="1" y={91-70*i} fill="#99aec3" fontSize={12}>{(max*i).toFixed(2)}</text>
        <path d={'M58 '+(87-70*i)+' H672'} stroke={i?'#28394a':'#668199'} strokeDasharray={i?'4 5':'0'}/></g>)}
      {months.map(({name,n,value},i)=>{
        const height=Math.abs(value)/max*70;
        return <g key={name}>
          <title>{name} · {n ? signed(value)+' · '+n+' pairs':'No matches'}</title>
          <rect x={58+w*i+w*.13} width={w*.74} height={Math.max(1,height)} y={87-(value>0?height:0)}
            fill={n===0?'#475564':value>=0?'#54ddc8':'#ffad72'} />
        </g>;
      })}
      <text x="58" y="181" fill="#aebdd3" fontSize={12}>{months[0].name}</text>
      <text x="668" y="181" textAnchor="end" fill="#aebdd3" fontSize={12}>{months.length>1?months.at(-1)!.name:''}</text>
    </svg>
  </>;
}
function Results({result,archive,initialQuestion,onRun}:{result:Study;archive:Archive;initialQuestion:string;onRun:(s:Selection,question:string)=>void}) {
  const {selection:s,stats,pairs,models,reports,trials}=result;
  const h=duration(s.market,s.horizon);
  const [show,setShow]=useState(8);
  const hasModel=models.length>0;
  const gain=hasModel?models[1].mae-models[0].mae:null;
  const prompt={
    symbol:s.market,scored:trials.length,source:'Historical reconstruction, exploratory comparisons',
    from:result.from?iso(result.from):null,through:result.until?iso(result.until):null,
    horizon:h,signal:labels[s.group],sector:s.sector,region:s.region??'All',reports:reports.length,matchedPairs:pairs.length,
    measuredResults:measuredEvidence(result),
    comparison:'Start at the first close after reporting. Subtract an earlier matched weekday return with no selected reports at its start. Percentage points. Interval is approximate 95%, clustered by event month.',
    models,paperCostBps:s.cost,modelGainInMae:gain,modelNote:'Positive gain means lower mean absolute error. Non-overlapping test windows. Simulated long or cash only, round trip costs.',
    examples:pairs.slice(-3).map(p=>({start:iso(p.t),type:p.item.subtype,sector:p.item.sector,returnPct:p.actual,controlPct:p.control})),
  };
  return <>
    <div className="lab-stats">
      <div><small>Reports in scope</small><strong>{reports.length.toLocaleString()}</strong><p>{result.covered.toLocaleString()} covered {hourly(s.market)?'hours':'sessions'}</p></div>
      <div><small>Matched windows</small><strong>{pairs.length}</strong><p>{h} · no overlap</p></div>
      <div><small>Mean difference</small><strong className="aqua">{stats?signed(stats.mean):'—'}</strong><p>Versus matched controls</p></div>
      <div><small>Forecast error reduction</small><strong>{gain==null?'—':(gain>0?'+':'')+gain.toFixed(5)+' pp'}</strong><p>Positive means lower error</p></div>
    </div>
    <div className="lab-grid">
      <div className="lab-stack">
        <section className="lab-card">
          <div className="lab-row"><h2>After a report</h2><button disabled={!stats} onClick={()=>download(result,true)}><Download size={14}/>Matched pairs</button></div>
          {stats ? <>
            <p>{names[s.market]} averaged <b>{signed(stats.event,'%')}</b> over the following {h}, versus <b>{signed(stats.control,'%')}</b> in paired windows. The median paired difference was {signed(stats.median)}. The mean change in absolute movement was {signed(stats.absoluteDifference)}.</p>
            <div className="research-note">{stats.interval ? <>Approximate 95% interval <b>{signed(stats.interval[0])} to {signed(stats.interval[1])}</b>. {stats.interval[0]<=0 && stats.interval[1]>=0?'This range includes zero.':'This is one of many comparisons. Validate on new data.'}</>:'Too few pairs or months for an uncertainty interval.'}</div>
            <Months pairs={pairs}/>
            <p>Each bar shows the average difference in percentage points (pp). Blank months have no matches. Reports can coincide with other news.</p>
          </> : <p>No eligible pairs yet. Check source coverage or choose another signal.</p>}
          <details><summary>How the comparison works</summary>
            <p>Events enter at the first price cutoff strictly after their recorded timestamp. Each window is compared with an earlier window on the same weekday and, for crypto, the same UTC hour. Controls start without the selected signal and must have finished by the report cutoff. We search back up to 12 weeks and never reuse overlapping windows.</p>
            <p>Differences measure association. They cannot isolate immediate impact or prove cause. Intervals group pairs by event month and require 30 pairs over at least 12 months. They are unadjusted for testing different markets, signals and horizons.</p>
          </details>
        </section>
        <section className="lab-card">
          <div className="lab-row"><h2>Forecast replay</h2><button disabled={!hasModel} onClick={()=>download(result,false)}><Download size={14}/>Forecasts</button></div>
          {hasModel ? <>
            <p>Across {trials.length.toLocaleString()} successive {h} tests, including the signal {gain!>0?'reduced':gain!<0?'increased':'did not change'} mean absolute error{gain!==0?' by '+Math.abs(gain!).toFixed(5)+' pp':''}.</p>
            <div className="scroll-table"><table><thead><tr><th>Model</th><th>MAE</th><th>RMSE</th><th>Direction</th></tr></thead><tbody>
              {models.map(m=><tr key={m.key}><td>{m.name}</td><td>{m.mae.toFixed(4)}</td><td>{m.rmse.toFixed(4)}</td><td>{m.direction==null?'—':m.direction.toFixed(1)+'%'}</td></tr>)}
            </tbody></table></div>
            <p>Lower errors are better. Direction excludes unchanged prices.</p>
            <details><summary>How the models learn</summary>
              <p>Two previous returns form the price baseline. The other models add counts of service outages, weather warnings, earthquakes and cyber coverage. We withhold the selected category from one fit. The full fit adds the selected count, mentions of disruption or severe hazards, recovery language, and repeats of a topic within seven days. A topic shares a subtype, sector and region. These are rough indicators based on headlines.</p>
              <p>Ridge regressions train on up to {hourly(s.market)?'2,160':'252'} resolved examples, with a minimum of 48. Each prediction uses only outcomes already observable at that cutoff. Available pre-period history can seed the fit. Training windows may overlap, scored windows do not. A separate boosted model fits 12 one-split trees to successive errors, refreshing every {hourly(s.market)?'168 hours':'5 sessions'}. Last return uses the most recent one-bar move.</p>
            </details>
            <details><summary>Paper simulation · {s.cost} bp per round trip</summary>
              <p>Hypothetical long exposure for one horizon when the forecast beats costs. Otherwise hold cash. Assumes immediate execution at the displayed closes. Index levels are illustrative. No orders are placed.</p>
              <div className="scroll-table"><table><thead><tr><th>Model</th><th>Trades</th><th>Net</th><th>Drawdown</th></tr></thead><tbody>
                {models.map(m=><tr key={m.key}><td>{m.name}</td><td>{m.trades}</td><td>{m.net.toFixed(2)}%</td><td>{m.drawdown.toFixed(2)}%</td></tr>)}
              </tbody></table></div>
            </details>
          </> : <p>At least 48 resolved training outcomes and one later outcome are required.</p>}
        </section>
        <section className="lab-card">
          <h2>Report log</h2>
          <p>Latest entries first. Each row links to the report record. Sector, geography and potential impact come from headline keywords.</p>
          {reports.slice(-show).reverse().map(r=><article key={r.reference}>
            <small>{stamp(r.t)} UTC · {r.subtype} · {r.sector} · {r.region}{highImpact(r.title)?' · Impact language':''}{recovery(r.title)?' · Recovery language':''}</small>
            <a href={r.reference} target="_blank" rel="noreferrer">{r.title} ↗</a>
          </article>)}
          {reports.length>show && <button onClick={()=>setShow(show+20)}>Show more</button>}
        </section>
      </div>
      <div className="lab-stack">
        <Ask summary={prompt} magnitude={stats?.absoluteDifference} initialQuestion={initialQuestion} suggest={question=>{
          const next=suggestedStudy(question,s);
          return next ? <div className="research-note">
            <p>Run a different study before asking OpenAI?</p>
            <button type="button" className="prompt" onClick={()=>onRun(next,question)}>Apply {names[next.market]} · {labels[next.group]} · {duration(next.market,next.horizon)} · from {next.year} ↗</button>
          </div> : !question ? <p>Try “How did Bitcoin move 4 hours after ransomware reports since 2025?” Apply suggested filters to run a new study. Ask sends only the current results.</p> : null;
        }}/>
        <section className="lab-card">
          <h2>Archive coverage</h2>
          <p>{result.from && result.until ? stamp(result.from)+' to '+stamp(result.until)+' UTC':'No overlapping signal and price coverage yet.'}</p>
          <p>{result.bars.toLocaleString()} price observations before filtering. Blank periods can reflect missing or incomplete source windows.</p>
          {archive.sources.map(src=><div className="lab-row" key={src.id}><span>{src.name}</span><small className={src.status==='succeeded'?'aqua':''}>{src.status}</small></div>)}
          <p>Each status describes the latest request. Earlier windows can still be filling.</p>
        </section>
        <section className="lab-card">
          <h2>What counts as an event?</h2>
          <p>Cyber and outage signals use timestamps of Hacker News submissions from Algolia. We count distinct matching headlines. Multiple articles can cover one incident. Posts are unverified and may be edited.</p>
          <p>Weather uses warning issue times from Iowa Environmental Mesonet for Houston / Galveston. Earthquakes use the update timestamp of USGS M6+ records.</p>
          <p>Coinbase hours end in UTC. FRED daily closes use 4 pm New York time, including on early-close days. Data can be revised. This research is separate from live OSIRIS observations.</p>
        </section>
      </div>
    </div>
  </>;
}

export default function Research() {
  const [s,choose]=useState<Selection>(initial);
  const [question,prefill]=useState('');
  function set(next:Selection, q='') {
    if(next.market!==s.market) reset();
    choose(next);
    prefill(q);
  }
  const [data,setData]=useState<Archive|null>(null);
  const [error,setError]=useState('');
  const [refresh,reload]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();
    async function load() {
      try{
        const r=await fetch('/api/v1/markets/research?market='+s.market,{signal:ctrl.signal,cache:'no-store'});
        if(!r.ok) throw new Error('Research unavailable. Please check the archive worker and database.');
        const archive=await r.json();
        if(!ctrl.signal.aborted) setData(archive);
      }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Archive unavailable');}
    }
    void load();
    return ()=>ctrl.abort();
  },[s.market,refresh]);
  const result=useMemo(()=>data ? study(data,s):null,[s,data]);
  function reset(){setData(null);setError('');reload(i=>i+1);}
  return <main className="lab study"><div className="lab-wrap">
    <nav className="lab-row"><Link href="/"><Activity size={20}/> OSIRIS　/　Map</Link><Link href="/market-lab">Market lab</Link><Link href="/worldstate">World-State <ArrowUpRight size={15}/></Link></nav>
    <div className="lab-row lab-title"><div><h1>Event research</h1><p>Compare market moves after public reports and test whether the signal improves forecasts.</p></div>
      <button onClick={reset}><RefreshCw size={15}/>Refresh archive</button></div>
    <div className="lab-actions study-controls">
      <label>Market<select value={s.market} onChange={e=>{set({...s,market:e.target.value as Market,horizon:1});}}>{markets.map(m=><option key={m} value={m}>{names[m]}</option>)}</select></label>
      <label>Signal<select value={s.group} onChange={e=>set({...s,group:e.target.value as Group,sector:'All',region:'All'})}>{groups.map(g=><option key={g} value={g}>{labels[g]}</option>)}</select></label>
      <label>Sector<select disabled={s.group==='weather'||s.group==='quake'} value={s.sector} onChange={e=>set({...s,sector:e.target.value})}>{sectors.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Region<select value={s.region??'All'} disabled={!data} onChange={e=>set({...s,region:e.target.value})}>{['All',...Array.from(new Set(data?.reports.filter(r=>r.category===(s.group==='breach'||s.group==='ransomware'?'cyber':s.group)).map(r=>r.region))).sort()].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Horizon<select value={s.horizon} onChange={e=>set({...s,horizon:+e.target.value})}>{horizons(s.market).map(h=><option key={h} value={h}>{duration(s.market,h)}</option>)}</select></label>
      <label>Score from<select value={s.year} onChange={e=>set({...s,year:+e.target.value})}>{Array.from({length:new Date().getUTCFullYear()-2023},(_,i)=>2024+i).map(y=><option key={y}>{y}</option>)}</select></label>
      <label>Paper costs<select value={s.cost} onChange={e=>set({...s,cost:+e.target.value})}>{[0,5,10,20,50].map(n=><option key={n} value={n}>{n} bp</option>)}</select></label>
    </div>
    {error?<p role="alert">{error}</p>:result && data?<Results result={result} archive={data} onRun={set} initialQuestion={question} key={JSON.stringify(s)}/> : <p role="status">Reading the historical archive…</p>}
  </div></main>;
}
