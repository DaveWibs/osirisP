export const instruments = ['BTC', 'ETH', 'SOL', 'ES=F', 'NQ=F', 'CL=F', 'BZ=F', 'GC=F', 'SI=F', 'HG=F', 'NG=F', 'ZW=F', 'ZC=F', 'RTX', 'LMT', 'NOC', 'GD', 'BA', 'PLTR', 'BTC-USD', 'ETH-USD'];
export const hour = 3_600_000;
export const minimum = 48;
export const features = ['news', 'quakes', 'weather'] as const;
export type Bar = { t: number; price: number; news: number | null; quakes: number | null; weather: number | null };
export type Snapshot = { version: 1; symbol: string; rows: Bar[] };
export type Storage = { databaseBytes: number; archiveBytes: number; archiveDay: number; lastFeed: string | null };

export function parseSnapshot(input: unknown): Snapshot {
  const data = input as Snapshot;
  if (data?.version !== 1 || !instruments.includes(data.symbol) || !Array.isArray(data.rows) || data.rows.length > 8784)
    throw new Error('Expected an OSIRIS v1 export with a supported symbol and at most one year of hourly rows.');
  let last = 0;
  const rows = data.rows.map(row => {
    if (!row || !Number.isSafeInteger(row.t) || row.t % hour || row.t <= last || row.t > Date.now()
      || !Number.isFinite(row.price) || row.price < 0.000001 || row.price > 1e12
      || features.some(key => row[key] !== null && (!Number.isSafeInteger(row[key]) || row[key] < 0))) {
      throw new Error('Invalid data. Check chronological UTC hours, positive prices and nullable event counts.');
    }
    last = row.t;
    const { t, price, news, quakes, weather } = row;
    return { t, price, news, quakes, weather };
  });
  return { version: 1, symbol: data.symbol, rows };
}

type Vector = (number | null)[];
type Example = { x: Vector; y: number };
export type Prediction = { t: number; price: number; model: number; priceOnly: number; actual: number | null };

// Center and scale only on the preceding training window. Missing counts are
// imputed to the training mean, so a missing feed doesn't imply zero events.
function ridge(train: Example[], next: Vector, dimensions: number) {
  const mean = Array(dimensions).fill(0) as number[];
  const n = mean.slice(), sd = mean.slice();
  let baseline = 0;
  for (const { x, y } of train) {
    baseline += y;
    for (let j = 0; j < dimensions; j++) {
      const v = x[j];
      if (v !== null) { mean[j] += v; n[j]++; }
    }
  }
  baseline /= train.length;
  for (let j = 0; j < dimensions; j++) mean[j] /= n[j] || 1;
  for (const { x } of train) for (let j = 0; j < dimensions; j++)
    sd[j] += ((x[j] ?? mean[j]) - mean[j]) ** 2;
  for (let j = 0; j < dimensions; j++) sd[j] = Math.sqrt(sd[j] / n[j]) || 1;
  const standard = (x: Vector, j: number) => ((x[j] ?? mean[j]) - mean[j]) / sd[j];
  const a: number[][] = Array.from({ length: dimensions }, (_, i) =>
    Array.from({ length: dimensions + 1 }, (_, j) => i === j ? 10 : 0));
  for (const { x, y } of train) {
    for (let i = 0; i < dimensions; i++) {
      const v = standard(x, i);
      for (let j = 0; j < dimensions; j++) a[i][j] += v * standard(x, j);
      a[i][dimensions] += v * (y - baseline);
    }
  }
  // X'X + 10I is positive definite. Intercept is unpenalized.
  for (let i = 0; i < dimensions; i++) {
    const pivot = a[i][i];
    for (let j = i; j <= dimensions; j++) a[i][j] /= pivot;
    for (let k = 0; k < dimensions; k++) if (k !== i) {
      const factor = a[k][i];
      for (let j = i; j <= dimensions; j++) a[k][j] -= factor * a[i][j];
    }
  }
  return a.reduce((value, row, j) => value + row[dimensions] * standard(next, j), baseline);
}

export function evaluate(rows: Bar[]) {
  const train: Example[] = [];
  const scored: Prediction[] = [];
  let pending: Prediction | null = null;
  let eligible = 0;
  const change = (a: Bar, b: Bar) => 100 * (b.price / a.price - 1);
  for (let i = 2; i < rows.length; i++) {
    const now = rows[i], prev = rows[i-1], earlier = rows[i-2];
    if (now.t - prev.t !== hour || prev.t - earlier.t !== hour || features.every(k => now[k] === null)) continue;
    const x = [change(prev, now), change(earlier, prev), ...features.map(k => now[k] === null ? null : Math.log1p(now[k]))];
    const future = rows[i+1];
    const actual = future?.t === now.t + hour ? change(now, future) : null;
    // Never add the target until BOTH forecasts for this cutoff have been made.
    if (train.length >= minimum) {
      const prediction = { t: now.t, price: now.price, model: ridge(train, x, x.length), priceOnly: ridge(train, x, 2), actual };
      if (actual !== null) scored.push(prediction);
      else if (!future) pending = prediction;
    }
    if (actual !== null) {
      eligible++;
      train.push({ x, y: actual });
      if (train.length > 720) train.shift();
    }
  }
  function metrics(key: 'model' | 'priceOnly' | 'flat') {
    let absolute = 0, squared = 0, correct = 0, moving = 0;
    for (const row of scored) {
      const estimate = key === 'flat' ? 0 : row[key];
      const y = row.actual!;
      absolute += Math.abs(y - estimate);
      squared += (y - estimate) ** 2;
      if (y !== 0) {
        moving++;
        if (Math.sign(y) === Math.sign(estimate)) correct++;
      }
    }
    return scored.length ? { mae: absolute / scored.length, rmse: Math.sqrt(squared / scored.length),
      direction: moving && key !== 'flat' ? 100 * correct / moving : null, moving } : null;
  }
  return { scored, pending, eligible, model: metrics('model'), priceOnly: metrics('priceOnly'), flat: metrics('flat') };
}
export type Evaluation = ReturnType<typeof evaluate>;
