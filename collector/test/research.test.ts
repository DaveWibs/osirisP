import { describe, it, expect } from 'vitest';
import { begin, plan, parse, classify } from '../src/research/feeds.js';
import { due } from '../src/research/store.js';

describe('historical research',()=>{
  const now=Date.UTC(2026,11,28,12);
  const jobs=plan(now);
  it('stores completed candle closes, never the opening label or trailing partial candle',()=>{
    const j=jobs.find(j=>j.tag==='BTC-USD')!;
    const parsed=parse(j,JSON.stringify([[j.start/1000,1,4,2,3,11],[j.end/1000,1,4,2,4,12]]));
    expect(parsed.prices.map(p=>p.cutoff)).toEqual([j.start+3600000]);
    expect(parsed.prices[0]?.ohlcv).toEqual([2,4,1,3,11]);
    expect(j.end-j.start).toBeLessThanOrEqual(300*3600000);
  });
  it('closes windows that were only partially populated before rollover',()=>{
    const j=jobs.find(j=>j.tag==='BTC-USD' && j.start===begin)!;
    expect(due(j,{collected:now,end:j.end-1},now)).toBe(true);
    expect(due(j,{collected:now,end:j.end},now)).toBe(false);
  });
  it('uses submission time and labels media coverage, with no direct links to untrusted sites',()=>{
    const hit={objectID:'123',created_at_i:begin/1000,title:'Hospital hit by ransomware',url:'https://example.org/news'};
    expect(classify(hit)).toMatchObject({published:begin,sector:'Health',subtype:'Ransomware',reference:'https://news.ycombinator.com/item?id=123'});
    expect(classify({...hit,title:'How to prevent ransomware attacks on hospitals'})).toBeNull();
    expect(classify({...hit,url:'javascript:alert(1)'})).toBeNull();
    expect(()=>parse(jobs.find(j=>j.source==='research-hn')!,JSON.stringify({hits:[],nbPages:2,nbHits:5000}))).toThrow();
  });
  it('does not substitute missing prices or use the wrong DST close',()=>{
    const raw='observation_date,SP500,NASDAQCOM\n2024-01-08,4000,\n2024-06-03,,5600';
    expect(parse(jobs[0]!,raw).prices.map(p=>new Date(p.cutoff).getUTCHours())).toEqual([21,20]);
  });
});
