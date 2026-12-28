import { describe, expect, it } from 'vitest';
import { bySymbol, catalogue, findInstruments, formatPrice, instruments, researchCatalogue, shortcuts } from './instruments';
import { evaluate, parseSnapshot } from './model';
import { context } from './context';
import { markets } from './study';

describe('Market lab instrument directory', () => {
  it('covers all selectable symbols and keeps historical sources separate', () => {
    expect(new Set(instruments).size).toBe(28);
    expect(instruments).toHaveLength(28);
    expect(researchCatalogue.map(item=>item.symbol)).toEqual([...markets]);
    for(const item of [...catalogue,...researchCatalogue]) {
      expect(item.name).toBeTruthy();
      expect(item.source).toBeTruthy();
      expect(item.description.length).toBeGreaterThan(35);
    }
    for(const key of shortcuts) expect(bySymbol[key].symbol).toBe(key);
    expect(bySymbol['BTC-USD'].source).toBe('Yahoo Finance');
    expect(researchCatalogue[0].source).toBe('Coinbase');
  });
  it('finds markets by name, currency convention, ticker, category and description', () => {
    const find = (q:string) => findInstruments(catalogue,q).map(item=>item.symbol);
    expect(find('currencies')).toHaveLength(7);
    expect(find('AUDUSD')).toEqual(['AUDUSD=X']);
    expect(find('usd / jpy')).toEqual(['JPY=X']);
    expect(find('pound')).toContain('GBPUSD=X');
    expect(find('oil')).toEqual(['CL=F','BZ=F']);
    expect(find('henry hub')).toEqual(['NG=F']);
    expect(find('GC=F')).toContain('GC=F');
    expect(find('gold')).toEqual(['GC=F']);
    expect(find('nonexistent')).toEqual([]);
  });
  it('preserves raw prices, isolates quotes from imports and names currencies in Ask OSIRIS', () => {
    const symbol='AUDUSD=X';
    const rows=[{t:Date.UTC(2024,5,1),price:0.633571,news:2,quakes:1,weather:null}];
    const data=parseSnapshot({version:1,symbol,rows,quotes:[{symbol:'BTC',price:1}],canForecast:true});
    expect(data).toEqual({version:1,symbol,rows});
    const summary=context(data,evaluate(data.rows),true);
    expect(summary.instrument).toBe('AUD/USD');
    expect(summary.lastPrice).toBe(0.633571);
    expect(formatPrice(symbol,rows[0].price)).toBe('0.63357');
    expect(formatPrice('NG=F',3.284)).toBe('3.284');
    expect(()=>parseSnapshot({...data,symbol:'FAKE=X'})).toThrow();
  });
});
