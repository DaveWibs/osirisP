import { bySymbol } from './instruments';
import { features, minimum, type Evaluation, type Snapshot } from './model';

export function context(data: Snapshot, result: Evaluation, imported: boolean) {
  const rows = data.rows;
  const latest = rows.at(-1);
  const at = (t?: number) => t ? new Date(t).toISOString() : null;
  const prediction = (p: Evaluation['pending']) => p && {
    fromUTC: at(p.t), returnPct: p.model, priceOnlyPct: p.priceOnly, actualPct: p.actual,
  };
  return {
    symbol: data.symbol, instrument: bySymbol[data.symbol].name, description: bySymbol[data.symbol].description,
    source: (imported ? 'User-supplied file. ' : '') + (data.replay
      ? 'Historical price replay. Publisher times can be revised. News counts cyber and outage posts, quakes are USGS M6+ updates and weather is Houston-area warnings. No live prediction.'
      : 'OSIRIS first-seen observations.'),
    startUTC: at(rows[0]?.t), lastClosedHourUTC: at(latest?.t), lastPrice: latest?.price ?? null,
    observations: rows.length, eligible: result.eligible, minimumTrainingExamples: minimum,
    method: 'Next-hour return in percent. Rolling ridge on two hourly returns, with and without new event counts. Last 720 eligible training examples. Zero-change baseline. Direction excludes flat outcomes.',
    eventCounts: features.map(k => ({ name: k, latest: latest?.[k] ?? null, hoursCovered: rows.filter(r => r[k] !== null).length })),
    scored: result.scored.length, worldState: result.model, priceOnly: result.priceOnly, noChange: result.flat,
    unscoredAtEndOfData: data.replay ? null : prediction(result.pending), lastFive: result.scored.slice(-5).map(prediction),
  };
}
