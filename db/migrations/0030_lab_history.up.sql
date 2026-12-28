-- Public historical candles are separate from first-observed prices and the
-- four-series research archive. No changes to previous captures or credentials.
INSERT INTO source_catalogue
(source_id,name,provider,description,access_method,cost_class,licence,terms_url,documentation_url,status,metadata)
VALUES ('research-hourly','Historical market candles','Yahoo Finance',
  'Reconstructed hourly prices for FX, futures, US shares and SOL via the existing quote service.',
  'https_json','free','Personal research only. Provider terms apply. No redistribution.',
  'https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html',
  'https://finance.yahoo.com/markets/','active','{"min_interval_ms":2200,"refresh_hours":6}');

CREATE TABLE lab_candles (
  symbol text NOT NULL CHECK (symbol ~ '^[A-Z0-9=-]{1,12}$'),
  cutoff timestamptz NOT NULL,
  close float8 NOT NULL CHECK (close > 0 AND close < 'Infinity'::float8),
  source_id text NOT NULL REFERENCES source_catalogue CHECK(source_id='research-hourly'),
  run_id uuid NOT NULL,
  classification text NOT NULL DEFAULT 'observed' CHECK(classification='observed'),
  PRIMARY KEY (symbol,cutoff),
  FOREIGN KEY (run_id,source_id) REFERENCES collection_runs(id,source_id)
);
