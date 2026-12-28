'use client';

import { useState } from 'react';
import { ArrowUpRight, Download, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { measuredEvidence } from '@/lib/market-lab/evidence';
import { suggestedStudy } from '@/lib/market-lab/question';
import { errorReduction, horizonLabel } from '@/lib/market-lab/comparison';
import { groups, highImpact, horizons, hourly, recovery, sectors, type Group, type Market, type Selection, type Study } from '@/lib/market-lab/study';
import { Ask } from '../market-lab/Ask';
import { InstrumentPicker } from '../market-lab/InstrumentPicker';
import { researchCatalogue } from '@/lib/market-lab/instruments';
import { Dashboard } from '../market-lab/Dashboard';
import { useStudies, type Archive } from './useStudies';
import { Comparison, count, Outcome } from './Returns';
import './research.css';

const labels={cyber:'Cyber incidents',ransomware:'Ransomware',breach:'Data breaches',outage:'Service outages',weather:'Houston weather warnings',quake:'M6+ earthquake updates'};
const names=Object.fromEntries(researchCatalogue.map(item=>[item.symbol,item.name]));
const iso=(t:number)=>new Date(t).toISOString();
const stamp=(t:number)=>iso(t).slice(0,16).replace('T',' ');
const defaults={sector:'All',region:'All',year:2024,cost:10};
const initial:Selection={market:'BTC-USD',group:'cyber',horizon:4,...defaults};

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

function Question({result,initialQuestion,onRun}:{result:Study;initialQuestion:string;onRun:(s:Selection,q:string)=>void}) {
  const {selection:s,stats,pairs,models,reports,trials}=result;
  const gain=errorReduction(result);
  const h=horizonLabel(s.market,s.horizon);
  const prompt={
    symbol:s.market,scored:trials.length,source:'Historical reconstruction, exploratory comparisons',
    from:result.from?iso(result.from):null,through:result.until?iso(result.until):null,
    horizon:h,signal:labels[s.group],sector:s.sector,region:s.region??'All',reports:reports.length,matchedPairs:pairs.length,
    measuredResults:measuredEvidence(result),
    comparison:'Start at the first close after reporting. Subtract an earlier matched weekday return with no selected reports at its start. Percentage points. Interval is approximate 95%, clustered by event month.',
    models,paperCostBps:s.cost,modelGainInMae:gain,modelNote:'Positive gain means lower mean absolute error. Non-overlapping test windows. Simulated long or cash only, round trip costs.',
    examples:pairs.slice(-3).map(p=>({start:iso(p.t),type:p.item.subtype,sector:p.item.sector,returnPct:p.actual,controlPct:p.control})),
  };
  return <Ask summary={prompt} magnitude={stats?.absoluteDifference} initialQuestion={initialQuestion} description={names[s.market]+' · '+labels[s.group]+' · '+h+' · from '+s.year} suggest={q=>{
    const next=suggestedStudy(q,s);
    return next ? <div className="research-note">
      <p>Switch studies before asking OpenAI?</p>
      <button type="button" className="prompt" onClick={()=>onRun(next,q)}>
        Apply {names[next.market]} · {labels[next.group]} · {horizonLabel(next.market,next.horizon)} · from {next.year}
      </button>
    </div> : !q ? <p>Try “How did Bitcoin move 4 hours after ransomware reports since 2025?” Apply suggested filters to run a different study.</p> : null;
  }}/>;
}

function Evidence({result,archive}:{result:Study;archive:Archive}) {
  const [shown,show]=useState(8);
  const {models,stats,selection:s,reports}=result;
  return <div className="evidence">
    <div className="lab-row exports">
      <span>Export {names[s.market]} · {labels[s.group]} · {horizonLabel(s.market,s.horizon)}</span>
      <div className="lab-actions">
        <button disabled={!stats} onClick={()=>download(result,true)}><Download size={15}/> Matched pairs</button>
        <button disabled={!models.length} onClick={()=>download(result,false)}><Download size={15}/> Forecasts</button>
      </div>
    </div>
    <details>
      <summary>Forecast accuracy and paper simulation · {s.cost} bp per round trip</summary>
      {models.length ? <>
        <p>Direction excludes unchanged prices. The simulation buys for one horizon if the forecast exceeds round-trip costs. Otherwise it holds cash. It assumes immediate execution at the displayed close. Index levels are illustrative. No orders are placed.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Forecast accuracy and simulation">
          <table>
            <thead><tr><th>Model</th><th>MAE (pp)</th><th>RMSE (pp)</th><th>Direction</th><th>Trades</th><th>Net</th><th>Drawdown</th></tr></thead>
            <tbody>{models.map(m=><tr key={m.key}><td>{m.name}</td><td>{m.mae.toFixed(5)}</td><td>{m.rmse.toFixed(5)}</td>
              <td>{m.direction==null?'—':m.direction.toFixed(1)+'%'}</td><td>{count(m.trades)}</td><td>{m.net.toFixed(2)}%</td><td>{m.drawdown.toFixed(2)}%</td></tr>)}</tbody>
          </table>
        </div>
      </> : <p>No completed forecasts are available for this simulation.</p>}
    </details>
    <details><summary>Report log · {count(reports.length)} records</summary>
      {reports.length===0 ? <p>No reports match the selected period and filters.</p>:<>
        <p>Latest first. Headline keywords suggest the sector, geography and potential impact. Each entry links to its source record.</p>
        {reports.slice(-shown).reverse().map(r=><article key={r.reference}>
          <small>{stamp(r.t)} UTC · {r.subtype} · {r.sector} · {r.region}{highImpact(r.title)?' · Impact language':''}{recovery(r.title)?' · Recovery language':''}</small>
          <a href={r.reference} target="_blank" rel="noreferrer">{r.title} <ArrowUpRight size={14}/></a>
        </article>)}
        {reports.length>shown && <button className="text-button" onClick={()=>show(shown+20)}>Show more reports</button>}
      </>}
    </details>
    <details><summary>Archive coverage and sources</summary>
      <p>{result.from && result.until ? stamp(result.from)+' to '+stamp(result.until)+' UTC':'No overlapping signal and price coverage yet.'} · {count(result.covered)} covered {hourly(s.market)?'hours':'sessions'} · {count(result.bars)} prices before filtering.</p>
      <p>Each status covers the latest request. Earlier periods can still be incomplete.</p>
      <div className="table-wrap"><table><thead><tr><th>Archive</th><th>Last update (UTC)</th><th>Status</th></tr></thead>
        <tbody>{archive.sources.map(src=><tr key={src.id}><td>{src.name}</td><td>{src.updated?stamp(Date.parse(src.updated)):'—'}</td><td>{src.status}</td></tr>)}</tbody>
      </table></div>
      <p>Hacker News submissions from Algolia supply timestamps for linked cyber and outage reports. Posts can change. Several headlines may cover a single incident. The study measures reporting activity and cannot verify individual attacks.</p>
      <p>Weather uses warning issue times from Iowa Environmental Mesonet for Houston / Galveston. Earthquakes use the update timestamp of USGS M6+ records.</p>
      <p>Coinbase hours end in UTC. FRED daily closes use 4 pm New York time, including early-close days. Data can be revised. This reconstructed history is separate from live OSIRIS observations.</p>
    </details>
    <details><summary>How the comparison works</summary>
      {stats && <p>Median paired difference <b>{stats.median.toFixed(3)} pp</b>. The mean change in absolute movement was {stats.absoluteDifference.toFixed(3)} pp.</p>}
      <p>Events enter at the first close strictly after the recorded report. Each return is compared with an earlier window on the same weekday and, for crypto, the same UTC hour. Controls start without the selected signal and must finish by the report cutoff. The search looks back up to 12 weeks and never reuses overlapping windows.</p>
      <p>Differences measure association. They cannot isolate immediate impact or prove cause. Intervals group pairs by event month and require 30 pairs over at least 12 months. They are unadjusted for testing different markets, signals and horizons.</p>
      <p>Two previous returns form the price baseline. The other models add counts of service outages, weather warnings, earthquakes and cyber coverage. One ridge fit omits the selected signal family. The full fit adds the selected count, impact and recovery language and repeats within seven days of the same subtype, sector and region.</p>
      <p>Ridge regressions use 48 to {hourly(s.market)?'2,160':'252'} resolved examples. Each forecast uses only outcomes already observable at that cutoff. Earlier history can seed the fit. Training windows may overlap. Scored windows never overlap. The boosted model fits up to 12 one-split trees to successive errors, refreshing every {hourly(s.market)?'168 hours':'5 sessions'}. Last return uses the most recent single price change.</p>
    </details>
  </div>;
}

export default function Research() {
  const [selection,choose]=useState(initial);
  const [horizon,pick]=useState(initial.horizon);
  const [revision,refresh]=useState(0);
  const [question,prefill]=useState('');
  const {archive,results,error}=useStudies(selection,revision);
  const result=results[horizon];
  const s=selection;
  const group=s.group==='breach'||s.group==='ransomware'?'cyber':s.group;
  const regions=Array.from(new Set(archive?.reports.filter(r=>r.category===group).map(r=>r.region))).sort();
  const limitations=[s.sector!=='All' && s.sector,s.region!=='All' && s.region,s.year!==defaults.year && 'From '+s.year,s.cost!==defaults.cost && s.cost+' bp'].filter(Boolean);
  function run(next:Selection,q='') {
    choose(next);
    pick(next.horizon);
    prefill(q);
  }
  function change(update: Partial<Selection>) { run({...s,horizon,...update}); }
  function select(h:number) { pick(h); prefill(''); }
  const dateRange=result?.from && result.until ? iso(result.from).slice(0,10)+' — '+iso(result.until).slice(0,10)+' UTC' : '';
  const key=JSON.stringify(result?.selection);
  const ready=result && archive;
  return <Dashboard current="Research"
    ask={result && <Question key={key} result={result} initialQuestion={question} onRun={run}/>}
    status={<button aria-label="Refresh archive" title="Refresh archive" onClick={()=>{refresh(n=>n+1);prefill('');}}><RefreshCw size={15}/> Refresh archive</button>}>
    <div className="lab-title lab-row">
      <h1>Market response to reports</h1>
      <div className="selectors">
        <InstrumentPicker label="Market" items={researchCatalogue} symbol={s.market} onPick={symbol=>{
          const market=symbol as Market;
          change({market,horizon:horizons(market).includes(horizon)?horizon:1});
        }}/>
        <label>Report type<select value={s.group} onChange={e=>change({group:e.target.value as Group,sector:'All',region:'All'})}>
          {groups.map(g=><option key={g} value={g}>{labels[g]}</option>)}
        </select></label>
      </div>
    </div>
    <details className="filters">
      <summary><SlidersHorizontal size={15}/> Filters and costs <span>{limitations.length?limitations.join(' · '):'All sectors · All regions · From 2024 · 10 bp'}</span></summary>
      <div className="selectors">
        <label>Sector<select disabled={group==='weather'||group==='quake'} value={s.sector} onChange={e=>change({sector:e.target.value})}>{sectors.map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Region<select value={s.region??'All'} disabled={!archive} onChange={e=>change({region:e.target.value})}>{['All',...regions].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Score from<select value={s.year} onChange={e=>change({year:+e.target.value})}>{Array.from({length:new Date().getUTCFullYear()-2023},(_,i)=>2024+i).map(y=><option key={y}>{y}</option>)}</select></label>
        <label>Paper costs<select value={s.cost} onChange={e=>change({cost:+e.target.value})}>{[0,5,10,20,50].map(n=><option key={n} value={n}>{n} bp</option>)}</select></label>
        <button className="text-button" onClick={()=>change(defaults)}>Reset filters</button>
      </div>
    </details>
    <div className="periods" role="group" aria-label="Time after report">
      <strong>Time after report</strong>
      {horizons(s.market).map(h=><button key={h} aria-pressed={horizon===h} onClick={()=>select(h)}>{horizonLabel(s.market,h)}</button>)}
      {result && <small>{dateRange && dateRange+' · '}{count(result.reports.length)} {group==='cyber'||group==='outage'?'headlines':'reports'}</small>}
    </div>
    {error ? <div role="alert">{error} <button className="text-button" onClick={()=>refresh(r=>r+1)}>Retry</button></div> :
      <>
        {ready ? <Outcome key={'outcome-'+key} result={result}/> : <div className="loading-study" role="status">{archive?'Calculating returns and forecast accuracy…':'Reading the historical archive…'}</div>}
        {archive && <Comparison market={s.market} selected={horizon} results={results} onPick={select}/>}
        {ready && <Evidence key={'evidence-'+key} result={result} archive={archive}/>}
      </>}
  </Dashboard>;
}
