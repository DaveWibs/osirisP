import { describe, expect, it } from 'vitest';
import { byMonth, errorReduction, horizonLabel, priority } from './comparison';
import { score } from './study';

describe('dashboard comparisons', () => {
  it('keeps empty months distinct from a measured zero across UTC year boundaries', () => {
    const dec=Date.UTC(2024,11,31,23), feb=Date.UTC(2025,1,1);
    const months=byMonth([{t:dec,delta:1},{t:dec,delta:-1},{t:feb,delta:.2}],dec,Date.UTC(2025,2,1));
    expect(months.map(m=>[m.n,m.value])).toEqual([[2,0],[0,null],[1,.2],[0,null]]);
    expect(months[2].t).toBe(feb);
  });
  it('prioritises one row without changing the allowed set of horizons', () => {
    expect(priority('BTC-USD',4)).toEqual([4,1,24,168,720]);
    expect(priority('SP500',4)).toEqual([1,5,21]);
    expect(priority('NASDAQCOM',21)).toEqual([21,1,5]);
    expect(horizonLabel('ETH-USD',24)).toBe('24h');
    expect(horizonLabel('NASDAQCOM',1)).toBe('1 session');
  });
  it('uses the matched ridge fits even if the rows are reordered or incomplete', () => {
    const models=score([{t:0,end:1,price:2,actual:1,trees:.5,other:.5,full:0,flat:0,momentum:1}],10);
    expect(errorReduction({models:models.toReversed()})).toBe(-.5);
    expect(errorReduction({models:models.slice(1)})).toBeNull();
    expect(errorReduction({models:[]})).toBeNull();
  });
});
