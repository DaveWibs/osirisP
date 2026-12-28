// Shared by the live read-only route and the offline exporter for pre-0028 databases.
// History is keyed by receipt, NOT raw_observation_id (a mutable latest snapshot).
// Shift 17:00 New York to midnight so the FX week begins Sunday evening.
// For futures, also omit the hour ending at 18:00 (the daily break).
// Use the same sampling window to suppress estimates crossing a scheduled gap.
const samplingWindow = local => `CASE
  WHEN $1 IN ('BTC','ETH','SOL','BTC-USD','ETH-USD') THEN true
  WHEN right($1, 2) = '=X' OR $1 IN ('CL=F','BZ=F','NG=F','GC=F','SI=F','HG=F')
    THEN extract(isodow FROM (${local} + interval '6 hours 59 minutes')) <= 5
      AND (right($1, 2) = '=X' OR ${local}::time <> time '18:00')
  ELSE extract(isodow FROM ${local}) <= 5
    AND ${local}::time BETWEEN time '10:00' AND time '16:00'
END`;

export const historySql = `
WITH bounds AS (
  SELECT date_trunc('hour', $2::timestamptz, 'UTC') AS stop
), runs AS (
  SELECT r.source_id, r.response_received_at, r.completed_at,
    date_trunc('hour', r.completed_at, 'UTC') + interval '1 hour' AS cutoff,
    (r.metrics->>'records_inserted')::integer AS added
  FROM collection_runs r CROSS JOIN bounds
  WHERE r.status = 'succeeded' AND NOT r.legacy_provenance_incomplete
    AND r.source_id IN ('coingecko-simple-price','yahoo-finance-market-quotes',
                        'bbc-world-rss','usgs-earthquakes','noaa-nws-alerts')
    AND r.completed_at >= stop - $3::int * interval '24 hours' AND r.completed_at < stop
), prices AS (
  SELECT source_id, observed_at, normalised_at, updated_at, price FROM crypto_price_history, bounds
  WHERE symbol = $1 AND observed_at >= stop - $3::int * interval '24 hours' AND observed_at < stop
  UNION ALL
  SELECT source_id, observed_at, normalised_at, updated_at, price FROM market_quote_history, bounds
  WHERE symbol = $1 AND observed_at >= stop - $3::int * interval '24 hours' AND observed_at < stop
), closes AS (
  SELECT DISTINCT ON (cutoff) cutoff, price
  FROM prices p JOIN runs r ON r.source_id = p.source_id AND r.response_received_at = p.observed_at
  WHERE price > 0 AND price < 'Infinity'::float8
    AND p.normalised_at < cutoff AND p.observed_at >= cutoff - interval '20 minutes'
    AND p.updated_at >= cutoff - interval '30 minutes' AND p.updated_at < cutoff
    AND ${samplingWindow("(cutoff AT TIME ZONE 'America/New_York')")}
  ORDER BY cutoff, p.observed_at DESC, r.completed_at DESC
), signals AS (
  SELECT cutoff,
    sum(added) FILTER (WHERE source_id='bbc-world-rss')::integer AS news,
    sum(added) FILTER (WHERE source_id='usgs-earthquakes')::integer AS quakes,
    sum(added) FILTER (WHERE source_id='noaa-nws-alerts')::integer AS weather
  FROM runs GROUP BY cutoff
)
SELECT (extract(epoch FROM cutoff) * 1000)::float8 AS t, price, news, quakes, weather,
  ${samplingWindow("((cutoff + interval '1 hour') AT TIME ZONE 'America/New_York')")} AS "canForecast"
FROM closes JOIN signals USING (cutoff) ORDER BY cutoff
`;

// Current snapshots are for browsing only. They never enter a replay or an export.
export const quotesSql = `
  SELECT symbol, price, (extract(epoch FROM observed_at) * 1000)::float8 AS observed
  FROM (
    SELECT symbol, price, observed_at FROM crypto_price_observations
    UNION ALL
    SELECT symbol, price, observed_at FROM market_quote_observations
  ) AS collected
  WHERE symbol = ANY($1::text[]) AND price > 0 AND price < 'Infinity'::float8
`;

export const storageSql = `
 SELECT pg_database_size(current_database())::float8 AS "databaseBytes",
    coalesce(sum((metrics->>'compressed_bytes')::bigint)
      FILTER (WHERE metrics->>'archive_created' = 'true'),0)::float8 AS "archiveBytes",
    coalesce(sum((metrics->>'compressed_bytes')::bigint)
      FILTER (WHERE metrics->>'archive_created' = 'true' AND started_at >= now()-interval '24 hours'),0)::float8 AS "archiveDay",
    max(completed_at) FILTER (WHERE status='succeeded' AND record_count>0
      AND source_id=CASE WHEN $1 IN ('BTC','ETH','SOL') THEN 'coingecko-simple-price' ELSE 'yahoo-finance-market-quotes' END)
      AS "lastFeed"
 FROM collection_runs
`;
