import { describe, expect, it } from 'vitest';
import { evaluate, hour, minimum, parseSnapshot } from './model';
import { context } from './context';

const fixture = (n: number) => Array.from({length:n}, (_,i) => ({
  t: Date.UTC(2025,1,1) + i*hour, price: 100 + Math.sin(i/3), news:i%3, quakes:i%2, weather:0,
}));
describe('hourly replay', () => {
  it('preserves half-hour equity cutoffs only in a labelled archive, separate from live training',()=>{
    const bars=fixture(80).map(row=>({...row,t:row.t+hour/2}));
    const data={version:1,symbol:'BA',rows:bars};
    expect(()=>parseSnapshot(data)).toThrow();
    const archive=parseSnapshot({...data,replay:true});
    expect(archive.replay).toBe(true);
    const report=context(archive,evaluate(archive.rows),false);
    expect(report.source).toContain('Historical');
    expect(report.unscoredAtEndOfData).toBe(null);
    expect(report.scored).toBeGreaterThan(0);
  });
  it('requires completed training labels before issuing the first estimate', () => {
    expect(evaluate(fixture(minimum+2)).pending).toBeNull();
    const first = evaluate(fixture(minimum+3));
    expect(first.scored).toEqual([]);
    expect(first.pending?.t).toBe(fixture(minimum+3).at(-1)?.t);
  });
  it('a future shock changes the realized outcome but cannot change the forecast', () => {
    const rows = fixture(90);
    const before = evaluate(rows.slice(0, 79)).pending!;
    rows[79].price *= 1.4;
    const after = evaluate(rows).scored.find(p => p.t === before.t)!;
    expect(after.actual).toBeGreaterThan(30);
    expect(after.model).toBe(before.model);
    expect(after.priceOnly).toBe(before.priceOnly);
  });
  it('never crosses missing hours or treats missing data as quiet activity', () => {
    const rows = fixture(90);
    const missing = rows.splice(61,1)[0];
    expect(evaluate(rows).scored.some(p => p.t >= missing.t-hour && p.t <= missing.t+2*hour)).toBe(false);
    expect(evaluate(rows.map(row => ({...row, news:null,quakes:null,weather:null}))).eligible).toBe(0);
  });
  it('supports flat prices and scores all methods on identical samples', () => {
    const rows = fixture(100).map(r => ({...r, price:22, quakes:null}));
    const test = evaluate(rows);
    expect(test.model).toEqual({mae:0,rmse:0,direction:null,moving:0});
    expect(test.flat).toEqual(test.priceOnly);
    expect(test.scored).toHaveLength(100-3-minimum);
    expect(context({version:1,symbol:'BTC',rows}, test, true).lastFive).toHaveLength(5);
  });
  it('detects a controlled lagged effect that price history cannot explain', () => {
    const rows = fixture(230);
    let seed = 1;
    rows.forEach((r,i) => {
      seed = seed * 16807 % 2147483647;
      r.news = seed % 2;
      if (i) r.price = rows[i-1].price * (rows[i-1].news ? 1.01 : 0.99);
    });
    const result = evaluate(rows);
    expect(result.model!.mae).toBeLessThan(result.priceOnly!.mae * 0.3);
  });
  it('strips extra fields and rejects invalid, duplicated or out of order imports', () => {
    const a = { ...fixture(1)[0], private:'irrelevant' };
    const parse = (rows: unknown[]) => parseSnapshot({version:1,symbol:'BTC',rows});
    expect(parse([a]).rows[0]).not.toHaveProperty('private');
    for (const rows of [[a,a], fixture(2).reverse(), [{...a,price:0}], [{...a,weather:-1}], [{...a,t:a.t+1}]])
      expect(() => parse(rows)).toThrow();
  });
});
