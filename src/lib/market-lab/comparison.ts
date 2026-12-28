import { duration, horizons, type Market, type Pair, type Study } from './study';

export function horizonLabel(market: Market, value: number) {
  return duration(market, value) === '1d' ? '24h' : duration(market, value);
}

export function priority(market: Market, first: number) {
  const choices = horizons(market);
  return choices.includes(first) ? [first, ...choices.filter(h => h !== first)] : choices;
}

export function errorReduction(result: Pick<Study, 'models'>) {
  const withSignal = result.models.find(m => m.key === 'full');
  const without = result.models.find(m => m.key === 'other');
  return withSignal && without ? without.mae - withSignal.mae : null;
}

// Keep the date axis fixed across horizons, even when long windows have few matches.
export function byMonth(pairs: Pick<Pair, 't' | 'delta'>[], start: number, end: number) {
  function index(t: number) {
    const date = new Date(t);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  }
  const first = index(start);
  const months = Array.from({length:index(end) - first + 1}, (_, i) => ({
    t: Date.UTC(Math.floor((first+i)/12), (first+i)%12, 1), n:0, total:0,
  }));
  for (const pair of pairs) {
    const month = months[index(pair.t)-first];
    if (!month) continue;
    month.n++;
    month.total += pair.delta;
  }
  return months.map(({t,n,total})=>({ t, n, value: n ? total/n : null }));
}
