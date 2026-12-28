// Replays use event publication times in the hour ending at the bar close.
// A zero requires a successfully archived source window. Missing stays null.
export const archiveSql = `
WITH prices AS (
  SELECT cutoff,close FROM research_bars WHERE symbol=$1 AND source_id='research-coinbase'
  UNION ALL
  SELECT cutoff,close FROM lab_candles WHERE symbol=$1
), bars AS (
  SELECT cutoff,close FROM prices
  WHERE cutoff <= $2::timestamptz AND cutoff > $2::timestamptz - $3::int * interval '24 hours'
), spans AS (
  SELECT metrics->>'tag' AS tag,
    range_agg(tstzrange(to_timestamp((metrics->>'start')::float8/1000),
                        to_timestamp((metrics->>'end')::float8/1000),'[)')) AS span
  FROM collection_runs
  WHERE status='succeeded' AND parser_version='research-1'
    AND source_id IN ('research-hn','research-usgs','research-iem')
  GROUP BY 1
), windows AS (
  SELECT cutoff,close,tstzrange(cutoff-interval '1 hour',cutoff,'[)') AS period FROM bars
)
SELECT (extract(epoch FROM cutoff)*1000)::float8 AS t,close AS price,
  CASE WHEN (SELECT count(*) FROM spans WHERE tag IN ('cyberattack','ransomware','data breach','outage')
    AND span @> period)=4 THEN reports END AS news,
  CASE WHEN EXISTS(SELECT FROM spans WHERE tag='global' AND span @> period) THEN seismic END AS quakes,
  CASE WHEN EXISTS(SELECT FROM spans WHERE tag='HGX' AND span @> period) THEN warnings END AS weather
FROM windows CROSS JOIN LATERAL (
  SELECT count(*) FILTER (WHERE category IN ('cyber','outage'))::int AS reports,
    count(*) FILTER (WHERE category='quake')::int AS seismic,
    count(*) FILTER (WHERE category='weather')::int AS warnings
  FROM research_events WHERE published>=cutoff-interval '1 hour' AND published<cutoff
) counts ORDER BY cutoff`;

export function archiveSymbol(symbol) {
  if(symbol==='BTC'||symbol==='ETH'||symbol==='SOL') return symbol+'-USD';
  return symbol;
}
