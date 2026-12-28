import { hourly, horizons, type Group, type Market, type Selection } from './study';

// Offer an explicit filter preview. A question alone never changes the study
// or sends a second question to OpenAI.
export function suggestedStudy(text:string, current:Selection):Selection|null {
  const q=text.toLowerCase();
  const assets:[RegExp,Market][]=[
    [/\b(?:bitcoin|btc)\b/,'BTC-USD'],[/\b(?:ethereum|eth|ether)\b/,'ETH-USD'],
    [/\bnasdaq(?:com)?\b/,'NASDAQCOM'],[/\bs\s*&?\s*p\s*500\b/,'SP500'],
  ];
  const signals:[RegExp,Group][]=[
    [/\bransomware\b/,'ransomware'],[/\b(?:data )?breach(?:es)?\b/,'breach'],
    [/\boutages?\b/,'outage'],[/\b(?:weather|tornadoes|hurricanes?)\b/,'weather'],
    [/\b(?:earth)?quakes?\b/,'quake'],[/\bcyber\w*\b/,'cyber'],
  ];
  const assetsFound=assets.filter(([re])=>re.test(q));
  const signalsFound=signals.filter(([re])=>re.test(q));
  if (assetsFound.length>1 || signalsFound.length>1) return null;
  const market=assetsFound[0]?.[1]??current.market;
  const group=signalsFound[0]?.[1]??current.group;
  const dates=[...q.matchAll(/\b(20\d\d)\b/g)];
  if (dates.length>1 || (dates.length===1 && !/\b(?:since|from|starting in)\s+20\d\d\b/.test(q))) return null;
  const year=Number(dates[0]?.[1]??current.year);
  if(year<2024||year>new Date().getUTCFullYear())return null;
  const times=[...q.matchAll(/\b(\d+|one|four|seven|thirty)[ -]?(hours?|h|hr?s?|days?|d|weeks?|sessions?)\b/g)];
  if(times.length>1)return null;
  let horizon=hourly(market)===hourly(current.market)?current.horizon:1;
  if(times.length) {
    const [,value,unit]=times[0];
    const number:Record<string,number>={one:1,four:4,seven:7,thirty:30};
    const n=number[value]??Number(value);
    if(hourly(market)===unit.startsWith('s'))return null;
    horizon=n*(unit.startsWith('w')?168:unit.startsWith('d')?24:1);
    if(!horizons(market).includes(horizon))return null;
  }
  const next:Selection={...current,market,group,year,horizon};
  if(group!==current.group) {next.sector='All';next.region='All';}
  if (market===current.market && group===current.group && year===current.year && horizon===current.horizon)return null;
  return next;
}
