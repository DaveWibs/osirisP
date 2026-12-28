// The research archive is a reconstruction, never a substitute for the first-seen feed.
export const markets = ['BTC-USD', 'ETH-USD', 'SP500', 'NASDAQCOM'] as const;
export type Market = typeof markets[number];
export const groups = ['cyber','ransomware','breach','outage','weather','quake'] as const;
export type Group = typeof groups[number];
export const sectors = ['All','Finance','Crypto','Technology','Health','Transport','Energy','Other'] as const;
export const hour = 3600000;
const day = 24*hour;
export function hourly(market: Market) { return market.endsWith('-USD'); }
export function horizons(market: Market) {
  return hourly(market) ? [1,4,24,168,720] : [1,5,21];
}
export function duration(market: Market, h: number) {
  if (!hourly(market)) return h===1 ? '1 session' : h+' sessions';
  return h>=24 ? h/24+'d' : h+'h';
}

export type Bar = { t:number; close:number };
export type Report = { t:number; title:string; category:string; sector:string; subtype:string; region:string; reference:string };
export type Coverage = { tag:string; start:number; end:number };
export type History = { bars:Bar[]; reports:Report[]; coverage:Coverage[] };
export type Selection = { market:Market; horizon:number; group:Group; sector:string; cost:number; year:number; region?:string };
export type Frame = Bar & { matches:Report[]; counts:number[]; covered:boolean };
export type Trial = { t:number; end:number; actual:number; price:number; other:number; full:number; trees:number; momentum:number; flat:number };
export type Pair = { t:number; end:number; controlTime:number; actual:number; control:number; delta:number; item:Report; count:number };

const terms=['cyberattack','ransomware','data breach'];
export function highImpact(title:string) {
  return /\b(?:M\s*[789](?:\.\d+)?\b|tornado|hurricane|flash flood|tsunami)\b/i.test(title) || /\b(halt\w*|shut\w*|crippl\w*|disrupt\w*|stolen|millions?|outage\w*)\b/i.test(title);
}
export function recovery(title:string) {
  return /\b(restor\w*|resum\w*|recover\w*|back online|resolved|reopen\w*|back up)\b/i.test(title);
}
const linkFormat = /^https:\/\/(?:news\.ycombinator\.com\/item\?id=\d+$|earthquake\.usgs\.gov\/earthquakes\/eventpage\/|mesonet\.agron\.iastate\.edu\/vtec\/)/;
function inGroup(r:Report, options:Selection) {
  if (options.group==='breach' && r.subtype!=='Data breach') return false;
  if (options.group==='ransomware' && r.subtype!=='Ransomware') return false;
  const category=['breach','ransomware'].includes(options.group) ? 'cyber' : options.group;
  return r.category===category && (!options.region || options.region==='All' || options.region===r.region) && (options.sector==='All' || r.sector===options.sector);
}

// Only count an interval as observed if the archive requests for the
// corresponding source succeeded. Do not turn missing history into zero events.
export function frames(history:History, selection:Selection) {
  const ranges=new Map<string,Coverage[]>();
  for (const r of history.coverage.toSorted((a,b)=>a.start-b.start)) {
    const list=ranges.get(r.tag) ?? [];
    const last=list.at(-1);
    if(last && r.start<=last.end) last.end=Math.max(last.end,r.end);
    else list.push({...r});
    ranges.set(r.tag,list);
  }
  const buckets=['cyber','outage','weather','quake'];
  const chosen=['breach','ransomware'].includes(selection.group)?0:buckets.indexOf(selection.group);
  const seen=new Set<string>();
  const recent=new Map<string,number>();
  let j=0;
  const rows:Frame[]=[];
  for(const bar of history.bars) {
    const prev=rows.at(-1)?.t ?? bar.t-(hourly(selection.market)?hour:day);
    const coverage=(tag:string)=>ranges.get(tag)?.some(r=>r.start<=prev && r.end>=bar.t) ?? false;
    const available=[terms.every(coverage),coverage('outage'),coverage('HGX'),coverage('global')];
    const counts=[0,0,0,0];
    const matches:Report[]=[];
    let recurring=0;
    while(j<history.reports.length && history.reports[j].t < bar.t) {
      const report=history.reports[j++];
      if(!linkFormat.test(report.reference)) continue;
      if(report.category==='cyber' && /\b(prevent|tracking data|advises|warns? of|would|trends?|in case of|vulnerabilities|risk of|insurance policies|resilience|exercise|drill)\b/i.test(report.title)) continue;
      const id=report.category==='cyber'||report.category==='outage'
        ? report.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'') : report.reference;
      if(!id || seen.has(id)) continue;
      seen.add(id);
      if(report.t<prev) continue;
      const k=buckets.indexOf(report.category);
      if(k===chosen) {
        if(inGroup(report,selection)) {
          const tag=[report.subtype,report.sector,report.region].join('/');
          if(report.t-(recent.get(tag)??-Infinity)<7*day) recurring++;
          recent.set(tag,report.t);
          matches.push(report);
        }
      } else if(k>=0 && available[k]) counts[k]++;
    }
    // Model non-selected signals with an explicit missing-feed indicator.
    const others=counts.flatMap((v,i)=>i===chosen?[]:[Math.log1p(v),Number(!available[i])]);
    const severe=matches.filter(m=>highImpact(m.title)).length;
    const covered=available[chosen] && (hourly(selection.market)?bar.t-prev===hour:bar.t-prev<=5*day);
    rows.push({...bar,covered,matches,counts:[...others,Math.log1p(matches.length),Math.log1p(severe),
      Math.log1p(recurring),Math.log1p(matches.filter(m=>recovery(m.title)).length)]});
  }
  return rows;
}

const percent = (a:Bar,b:Bar) => (b.close/a.close-1)*100;
const average=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length;

// Sufficient statistics for rolling, standardized ridge. Submodels are
// leading columns of the SAME training matrix and share the same intercept.
class RollingFit {
  n=0;
  private gram:number[][];
  constructor(private dimensions:number) {
    this.gram=Array.from({length:dimensions+2},()=>Array<number>(dimensions+2).fill(0));
  }
  add(x:number[],y:number,sign:number) {
    const r=[1,...x,y];
    this.n+=sign;
    for(let i=0;i<r.length;i++) for(let j=0;j<r.length;j++) this.gram[i][j]+=sign*r[i]*r[j];
  }
  predict(x:number[],width:number) {
    const g=this.gram;
    const mean=(i:number)=>g[0][i]/this.n;
    const cov=(i:number,j:number)=>g[i][j]-this.n*mean(i)*mean(j);
    const sd=Array.from({length:width},(_,i)=>Math.sqrt(Math.max(0,cov(i+1,i+1)/this.n))||1);
    const target=this.dimensions+1;
    const a=Array.from({length:width},(_,i)=>[
      ...sd.map((s,j)=>cov(i+1,j+1)/sd[i]/s+(i===j?10:0)),cov(i+1,target)/sd[i],
    ]);
    for(let i=0;i<width;i++){
      const pivot=a[i][i];
      for(let j=i;j<=width;j++) a[i][j]/=pivot;
      for(let k=0;k<width;k++) if(k!==i) {
        const factor=a[k][i];
        for(let j=i;j<=width;j++) a[k][j]-=factor*a[i][j];
      }
    }
    return a.reduce((p,row,j)=>p+row[width]*(x[j]-mean(j+1))/sd[j],mean(target));
  }
}

// Fit a small deterministic gradient-boosted regression model. Each round
// chooses one fixed threshold and fits the remaining error on either side.
// Include the zero predictor as the fallback when a split lacks support.
type Example={x:number[];y:number};
export function boosted(rows: Example[]) {
  const intercept=average(rows.map(r=>r.y));
  const residual=rows.map(r=>r.y-intercept);
  const splits=rows[0].x.flatMap((_,j)=>{
    const thresholds=j<2 ? [-1,-.25,0,.25,1] : [0,Math.log(2)];
    return thresholds.map(cut=>{
      const left:number[]=[];
      for(let i=0;i<rows.length;i++) if(rows[i].x[j]<=cut) left.push(i);
      return {j,cut,left};
    }).filter(a=>a.left.length>=12 && rows.length-a.left.length>=12);
  });
  const trees:{j:number;cut:number;low:number;high:number}[]=[];
  for(let k=0;k<12;k++){
    let gain=0;
    let tree;
    const sum=residual.reduce((a,b)=>a+b,0);
    for(const {j,cut,left} of splits) {
      let l=0;
      for(const i of left) l+=residual[i];
      const r=sum-l;
      const low=l/left.length, high=r/(rows.length-left.length);
      const improvement=l*low+r*high-sum*sum/rows.length;
      if(improvement>gain) {
        gain=improvement;
        tree={j,cut,low:.1*low,high:.1*high};
      }
    }
    if(!tree) break;
    trees.push(tree);
    for(let i=0;i<rows.length;i++) residual[i]-=rows[i].x[tree.j]<=tree.cut ? tree.low : tree.high;
  }
  return (x:number[])=>trees.reduce((y,t)=>y+(x[t.j]<=t.cut?t.low:t.high),intercept);
}

function aligned(rows:Frame[],i:number,h:number,crypto:boolean) {
  if(!rows[i+h]) return false;
  const gap=rows[i+h].t-rows[i].t;
  return crypto?gap===h*hour:gap<=(h*2+4)*day;
}
export function replay(rows:Frame[],selection:Selection) {
  const {horizon:h,market}=selection;
  const crypto=hourly(market);
  const limit=crypto?2160:252;
  const fit=new RollingFit(12);
  const queue:Example[]=[];
  let trees:ReturnType<typeof boosted>|undefined;
  let nextRefit=0;
  const trials:Trial[]=[];
  let next=0;
  const inputs=(i:number)=>{
    const r=rows[i];
    if(i<2 || !r.covered || !aligned(rows,i-2,2,crypto)) return null;
    return [percent(rows[i-1],r),percent(rows[i-2],rows[i-1]),...r.counts];
  };
  for(let i=2;i+h<rows.length;i++){
    // At i, the latest target available for training began at i-h.
    const train=inputs(i-h);
    if(train && aligned(rows,i-h,h,crypto)){
      const y=percent(rows[i-h],rows[i]);
      queue.push({x:train,y});
      fit.add(train,y,1);
      if(queue.length>limit) {const first=queue.shift()!;fit.add(first.x,first.y,-1);}
    }
    const x=inputs(i);
    if(!x || fit.n<48 || i<next || !aligned(rows,i,h,crypto) || rows[i].t<Date.UTC(selection.year,0,1))continue;
    const price=fit.predict(x,2),other=fit.predict(x,8),full=fit.predict(x,12);
    if(!trees || i>=nextRefit) {
      trees=boosted(queue);
      nextRefit=i+(crypto?168:5);
    }
    const end=rows[i+h];
    trials.push({t:rows[i].t,end:end.t,actual:percent(rows[i],end),price,other,full,trees:trees(x),flat:0,momentum:x[0]});
    next=i+h;
  }
  return trials;
}

// Compare each eligible event window with one earlier, unused control
// beginning on the same weekday (and UTC hour for crypto). The control
// already ended at the event cutoff. No return is used to select a match.
export function compare(rows:Frame[],s:Selection){
  const h=s.horizon, crypto=hourly(s.market);
  const pairs:Pair[]=[];
  const occupied=new Uint8Array(rows.length);
  const clear=(i:number)=>!occupied.subarray(i,i+h).some(Boolean);
  const byTime=new Map(rows.map((r,i)=>[crypto?r.t:Math.floor(r.t/day),i]));
  for(let i=1;i+h<rows.length;i++){
    const r=rows[i];
    if(!r.covered||!r.matches.length||r.t<Date.UTC(s.year,0,1)||!aligned(rows,i,h,crypto)||!clear(i)) continue;
    for(let weeks=1;weeks<=12;weeks++){
      const at=r.t-weeks*7*day;
      const j=byTime.get(crypto?at:Math.floor(at/day));
      if(j===undefined||j===0||j+h>i||!rows[j].covered||rows[j].matches.length||!aligned(rows,j,h,crypto)||!clear(j)) continue;
      const actual=percent(r,rows[i+h]),control=percent(rows[j],rows[j+h]);
      pairs.push({t:r.t,end:rows[i+h].t,controlTime:rows[j].t,actual,control,delta:actual-control,item:r.matches[0],count:r.matches.length});
      occupied.fill(1,j,j+h);
      occupied.fill(1,i,i+h);
      break;
    }
  }
  return pairs;
}

export function summarize(pairs:Pair[]) {
  if (!pairs.length) return null;
  const diff=pairs.map(p=>p.delta).sort((a,b)=>a-b);
  const mean=average(diff);
  const months=new Map<string,number>();
  for(const p of pairs) {
    const month=new Date(p.t).toISOString().slice(0,7);
    months.set(month,(months.get(month)??0)+p.delta-mean);
  }
  // Descriptive normal interval, clustering the deltas by event month.
  const m=months.size;
  const radius=m<12||pairs.length<30 ? null :
    1.96*Math.sqrt(m/(m-1)*Array.from(months.values()).reduce((sum,v)=>sum+v*v,0))/pairs.length;
  return {n:pairs.length,months:m,mean,median:(diff[Math.floor(diff.length/2)]+diff[Math.floor((diff.length-1)/2)])/2,
    event:average(pairs.map(p=>p.actual)),control:average(pairs.map(p=>p.control)),
    absoluteDifference:average(pairs.map(p=>Math.abs(p.actual)-Math.abs(p.control))),
    interval:radius===null ? null : [mean-radius,mean+radius]};
}

export const methods={full:'Ridge · all signals',other:'Ridge · without selection',price:'Ridge · price only',trees:'Boosted trees',momentum:'Last return',flat:'No change'};
export function score(trials:Trial[],cost:number){
  return (Object.keys(methods) as (keyof typeof methods)[]).map(key=>{
    let error=0,squared=0,moving=0,hits=0,trades=0,equity=1,peak=1,drawdown=0;
    for(const t of trials){
      const diff=t[key]-t.actual;
      error+=Math.abs(diff);squared+=diff*diff;
      if(t.actual!==0){ moving++; if(Math.sign(t.actual)===Math.sign(t[key])) hits++; }
      if(t[key]>cost/100) {
        trades++;
        equity*=Math.max(0,1+t.actual/100-cost/10000);
        peak=Math.max(peak,equity);drawdown=Math.max(drawdown,1-equity/peak);
      }
    }
    return {key,name:methods[key],mae:error/trials.length,rmse:Math.sqrt(squared/trials.length),
      direction:moving && key!=='flat'?100*hits/moving:null,trades,net:100*(equity-1),drawdown:100*drawdown};
  });
}

export function study(history:History, selection:Selection) {
  const rows=frames(history,selection);
  const pairs=compare(rows,selection);
  const trials=replay(rows,selection);
  const start=Date.UTC(selection.year,0,1);
  const relevant=rows.filter(r=>r.t>=start && r.covered);
  return {selection,from:relevant[0]?.t??null,until:relevant.at(-1)?.t??null,bars:history.bars.length,covered:relevant.length,
    reports:relevant.flatMap(r=>r.matches),stats:summarize(pairs),pairs,trials,
    models:trials.length?score(trials,selection.cost):[]};
}
export type Study=ReturnType<typeof study>;
