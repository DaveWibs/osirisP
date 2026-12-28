// Shared by the live read-only route and the offline exporter for pre-0028 databases.
// History is keyed by receipt, NOT raw_observation_id (a mutable latest snapshot).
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
    AND (p.source_id = 'coingecko-simple-price' OR $1 IN ('BTC-USD','ETH-USD')
      OR (extract(isodow FROM (cutoff - interval '1 minute') AT TIME ZONE 'America/New_York') <= 5
        AND (cutoff AT TIME ZONE 'America/New_York')::time BETWEEN time '10:00' AND time '16:00'))
  ORDER BY cutoff, p.observed_at DESC, r.completed_at DESC
), signals AS (
  SELECT cutoff,
    sum(added) FILTER (WHERE source_id='bbc-world-rss')::integer AS news,
    sum(added) FILTER (WHERE source_id='usgs-earthquakes')::integer AS quakes,
    sum(added) FILTER (WHERE source_id='noaa-nws-alerts')::integer AS weather
  FROM runs GROUP BY cutoff
)
SELECT (extract(epoch FROM cutoff) * 1000)::float8 AS t, price, news, quakes, weather
FROM closes JOIN signals USING (cutoff) ORDER BY cutoff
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
