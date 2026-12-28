import { useMemo, useState } from 'react';
import { byMonth, errorReduction, horizonLabel } from '@/lib/market-lab/comparison';
import { horizons, type Market, type Study } from '@/lib/market-lab/study';
import type { Results } from './useStudies';

const signed = (n:number,precision=3) => (n>0 ? '+' : '')+n.toFixed(precision);
const tint = (n:number) => n>0?'positive':n<0?'negative':'';
const range = (interval:number[]) => signed(interval[0])+' to '+signed(interval[1]);
const monthName = new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
export const count = (n:number) => n.toLocaleString('en-US');

function MonthlyPlot({result}:{result:Study}) {
  const months = useMemo(()=>byMonth(result.pairs,result.from!,result.until!),[result]);
  const [active,select] = useState<number|null>(null);
  const selected = active===null ? undefined : months[active];
  const peak = Math.max(.001, ...months.map(m=>Math.abs(m.value??0)));
  const unit = Math.pow(10,Math.floor(Math.log10(peak))-1);
  const max = Math.ceil(peak/unit)*unit;
  const limit = max.toFixed(Math.max(0,Math.min(4,-Math.round(Math.log10(unit)))));
  const message = selected ? monthName.format(selected.t)+' · '+(selected.value==null?
    'No matched pairs':signed(selected.value)+' pp · '+selected.n+(selected.n===1?' pair':' pairs')) : '';
  return <figure className="monthly">
    <div className="axis" aria-hidden="true"><span>{limit}</span><span>0</span><span>−{limit}</span></div>
    <div className="plot" role="slider" aria-orientation="horizontal" tabIndex={0} aria-label="Monthly return difference in percentage points"
      aria-valuemin={1} aria-valuemax={months.length} aria-valuenow={(active??0)+1}
      aria-valuetext={message || 'Use the arrow keys to inspect individual months'}
      onFocus={()=>select(i=>i??0)} onBlur={()=>select(null)}
      onPointerLeave={e=>{if(e.pointerType==='mouse' && !e.currentTarget.matches(':focus')) select(null);}}
      onKeyDown={e=>{
        if (['ArrowLeft','ArrowDown','ArrowUp','ArrowRight','Home','End'].includes(e.key)) {
          e.preventDefault();
          const next = (active??0)+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1);
          select(e.key==='Home'?0:e.key==='End'?months.length-1:Math.min(months.length-1,Math.max(0,next)));
        }
      }}>
      {months.map(({t,value},i)=>{
        const year=new Date(t).getUTCFullYear();
        const label=i===0 || (new Date(t).getUTCMonth()===0 && i/months.length>=.16 && (months.length-i)/months.length>=.15);
        return <div key={t} aria-hidden="true" className={'month'+(i===active?' inspected':'')+(label?' january':'')}
          onPointerEnter={()=>select(i)} onPointerDown={()=>select(i)}>
          {label && <span>{year}</span>}
          {value!=null && <i className={tint(value)} style={{
            height:Math.abs(value)/max*50+'%', [value<0?'top':'bottom']:'50%',
          }}/>}
        </div>;
      })}
    </div>
    <figcaption>{message || 'Monthly difference in percentage points (pp). Blank months have no matched periods.'}</figcaption>
  </figure>;
}

export function Outcome({result}:{result:Study}) {
  const {stats,models,trials} = result;
  const gain=errorReduction(result);
  return <div className="lab-grid">
    <section>
      <div className="lab-row"><h2>Returns after reports</h2><small>{count(result.pairs.length)} matched pairs</small></div>
      {stats ? <>
        <dl className="readings">
          <div><dt>Mean difference</dt><dd className={tint(stats.mean)}>{signed(stats.mean)} pp</dd></div>
          <div><dt>After reports</dt><dd>{signed(stats.event)}%</dd></div>
          <div><dt>Control</dt><dd>{signed(stats.control)}%</dd></div>
        </dl>
        <MonthlyPlot result={result}/>
        <p className="interval">{stats.interval ? <>Approximate 95% range from <strong>{range(stats.interval)} pp</strong>. {stats.interval[0]<=0 && stats.interval[1]>=0?'The range includes zero.':'Other news could explain the difference.'} This range is unadjusted for multiple comparisons.</> :
          'Too few pairs or months for a reliable range. Try a shorter horizon or broader filters.'}</p>
      </> : <div className="empty-study"><h3>No matching periods</h3>
        <p>{result.reports.length?'No unused control period matched these reports. Select a shorter horizon or expand the time period.':'No reports match these filters. Try all regions and sectors, or check archive coverage below.'}</p>
      </div>}
    </section>
    <section className="lab-side">
      <h2>Did forecasts improve?</h2>
      {gain!=null ? <>
        <p className={'verdict '+tint(gain)}>{gain>0?'Yes, in this sample.':gain<0?'No. Error increased.':'Error was unchanged.'}</p>
        <p>Adding this signal {gain===0?'did not change mean absolute error':(gain>0?'lowered':'raised')+' mean absolute error by '+Math.abs(gain).toFixed(5)+' pp'} across {count(trials.length)} forecasts.</p>
        <table aria-label="Mean absolute error by model">
          <thead><tr><th>Model</th><th>MAE (pp)</th></tr></thead>
          <tbody>{models.map(m=><tr key={m.key}><td>{m.name}</td><td>{m.mae.toFixed(5)}</td></tr>)}</tbody>
        </table>
        <p className="note">Lower error is better. Compare the first two ridge models to isolate the selected signal.</p>
      </> : <p>Scoring needs 48 resolved training examples and at least one later outcome. Try another scoring period.</p>}
    </section>
  </div>;
}

export function Comparison({market,selected,results,onPick}:{market:Market;selected:number;results:Results;onPick:(h:number)=>void}) {
  return <section className="comparison ruled">
    <div className="lab-row"><h2>Across time horizons</h2><small>Positive error reduction means a better forecast.</small></div>
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Compare time horizons">
      <table>
        <thead><tr><th>Horizon</th><th>Pairs</th><th>After reports</th><th>Control</th><th>Difference (pp)</th><th>Approx. 95% range</th><th>Forecasts</th><th>Error reduction (pp)</th></tr></thead>
        <tbody>{horizons(market).map(h=>{
          const r=results[h], stats=r?.stats, gain=r && errorReduction(r);
          return <tr key={h} className={h===selected?'chosen':''} onClick={()=>onPick(h)}>
            <th scope="row"><button aria-pressed={h===selected} onClick={event=>{event.stopPropagation();onPick(h);}}>{horizonLabel(market,h)}</button></th>
            {r ? <>
              <td>{count(r.pairs.length)}</td><td>{stats?signed(stats.event)+'%':'—'}</td>
              <td>{stats?signed(stats.control)+'%':'—'}</td><td>{stats?signed(stats.mean):'—'}</td>
              <td>{stats?.interval?range(stats.interval):stats?'Small sample':'—'}</td>
              <td>{count(r.trials.length)}</td><td className={gain==null?'':tint(gain)}>{gain==null?'—':signed(gain,5)}</td>
            </>:<td colSpan={7}>Calculating…</td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
