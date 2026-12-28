import {expect,describe,it} from 'vitest';
import {includeMagnitude,measuredEvidence} from './evidence';
import {suggestedStudy} from './question';
import {boosted,compare,frames,hour,replay,score,study,summarize,type Frame,type History,type Selection} from './study';

const t0=Date.UTC(2024,0,1);
const opt:Selection={market:'BTC-USD',group:'cyber',sector:'All',cost:10,year:2024,horizon:4};
const event={t:t0+4*hour,title:'Hospital hit by ransomware',category:'cyber',sector:'Health',region:'US',subtype:'Ransomware',reference:'https://news.ycombinator.com/item?id=1'};
function inputs(n=910):History {
  return {bars:Array.from({length:n},(_,i)=>({t:t0+i*hour,close:100+Math.sin(i/9)})),
    reports:[event,{...event,t:event.t+hour}],coverage:['cyberattack','ransomware','data breach','outage','global','HGX'].map(tag=>({tag,start:t0,end:t0+n*hour}))};
}
describe('research time alignment',()=>{
  it('offers only supported one-market studies, with explicit calendar and horizon units',()=>{
    const q='How did Bitcoin move 4 hours after ransomware reports since 2025?';
    expect(suggestedStudy(q,{...opt,market:'SP500',horizon:1})).toMatchObject({market:'BTC-USD',horizon:4,group:'ransomware',year:2025});
    expect(suggestedStudy('Nasdaq 4 hours',opt)).toBeNull();
    expect(suggestedStudy('S&P 500 five hours vs ETH',opt)).toBeNull();
    expect(suggestedStudy('Bitcoin vs ETH',opt)).toBeNull();
    expect(suggestedStudy('ETH 7 days after outages',opt)).toMatchObject({market:'ETH-USD',group:'outage',horizon:168});
    expect(suggestedStudy('Nasdaq 5 sessions',opt)).toMatchObject({market:'NASDAQCOM',horizon:5});
  });
  it('keeps signed return differences distinct from changes in movement size',()=>{
    const stats={event:.105,control:-.056,mean:.161,absoluteDifference:.026,n:673,months:36,median:.103,interval:[.037,.285]};
    const text=measuredEvidence({selection:opt,stats,models:[],trials:[]});
    expect(text).toContain('Mean return difference +0.161 pp');
    expect(text).toContain('+0.037 pp to +0.285 pp');
    expect(text).not.toContain('0.026');
    expect(includeMagnitude('How did Bitcoin move after reports?')).toBe(false);
    expect(includeMagnitude('What changed in the size of the moves?')).toBe(true);
  });
  it('waits until after the post and deduplicates exact headlines',()=>{
    const f=frames(inputs(),opt);
    expect(f[4].matches).toHaveLength(0);
    expect(f[5].matches).toHaveLength(1);
    expect(f[6].matches).toHaveLength(0);
    expect(frames(inputs(),{...opt,sector:'Crypto'})[5].matches).toHaveLength(0);
  });
  it('does not interpret an incomplete archive as quiet markets',()=>{
    const h=inputs();h.coverage.shift();
    expect(study(h,opt).covered).toBe(0);
    expect(study(h,opt).models).toEqual([]);
  });
  it('purges unresolved training targets and skips overlapping trials',()=>{
    const f=frames(inputs(),opt);
    const before=replay(f,opt);
    const k=(before[0].t-t0)/hour;
    const shocked=f.map((r,i)=>({...r,close:r.close*(i>k?2:1)}));
    const later=replay(shocked,opt)[0];
    expect(later.actual).toBeGreaterThan(90);
    expect(later.full).toBe(before[0].full);
    expect(later.other).toBe(before[0].other);
    expect(later.trees).toBe(before[0].trees);
    expect(before.every((p,i)=>i===0||p.t>=before[i-1].end)).toBe(true);
  });
  it('pairs with past, unused comparable weekdays and hours and rejects gaps',()=>{
    const f:Frame[]=frames(inputs(),opt);
    f[500].matches=[event];f[501].matches=[event];
    const pairs=compare(f,opt);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].controlTime).toBe(f[332].t);
    expect(summarize(pairs)?.interval).toBeNull();
    f.splice(503,1);
    expect(compare(f,opt)).toHaveLength(0);
  });
  it('charges round-trip basis points once for each non-overlapping long simulation',()=>{
    const result=score([{t:t0,end:t0+hour,price:1,trees:1,actual:1,other:0,full:0.5,flat:0,momentum:-1}],10);
    expect(result[0].net).toBeCloseTo(.9);
    expect(result[1].trades).toBe(0);
  });
  it('fits non-linear splits and falls back to the mean with too few examples',()=>{
    const rows=Array.from({length:80},(_,i)=>({x:[i%2 ? 1:-1],y:i%2 ? .8:-.8}));
    const fit=boosted(rows);
    expect(fit([1])).toBeGreaterThan(.4);
    expect(fit([-1])).toBeLessThan(-.4);
    expect(boosted(rows.slice(0,10))([1])).toBeCloseTo(0);
  });
  it('fits a flat price history without numerical errors',()=>{
    const h=inputs(150);
    h.reports=[];
    h.bars.forEach(b=>b.close=100);
    const r=frames(h,opt);
    const fit=replay(r,opt)[0];
    expect(fit.full).toBeCloseTo(0);
    expect(fit.other).toBeCloseTo(0);
  });
});
