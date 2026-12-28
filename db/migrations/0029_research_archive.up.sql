-- Reconstructed data is separate from the first-seen World-State observations.
INSERT INTO source_catalogue
(source_id,name,provider,description,access_method,cost_class,licence,terms_url,documentation_url,status,metadata) VALUES
('research-hn','Public reporting archive','Algolia / Hacker News','Timestamped submissions linking to news. Not verified incidents.','https_json','free','Link and title metadata for private research. Publisher rights apply.','https://news.ycombinator.com/newsguidelines.html','https://hn.algolia.com/api','active','{"min_interval_ms":1000}'),
('research-fred','Daily index closes','FRED','S&P 500 and Nasdaq Composite daily closes.','https_csv','free','Third-party rights apply. Private study only, no redistribution.','https://fred.stlouisfed.org/legal/','https://fred.stlouisfed.org/series/SP500','active','{"min_interval_ms":86400000}'),
('research-coinbase','Hourly crypto candles','Coinbase Exchange','USD hourly traded prices and volume.','https_json','free','Coinbase market data terms. Private study only.','https://www.coinbase.com/legal/market-data','https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles','active','{"min_interval_ms":400}'),
('research-usgs','Earthquake catalogue','USGS','M6+ global catalog updates, dated by revision.','https_json','free','US government data. Credit USGS.','https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits','https://earthquake.usgs.gov/fdsnws/event/1/','active','{"min_interval_ms":86400000}'),
('research-iem','Houston weather warnings','Iowa Environmental Mesonet / NWS','VTEC warnings issued by the Houston / Galveston office.','https_json','free','Credit Iowa Environmental Mesonet and NWS.','https://mesonet.agron.iastate.edu/disclaimer.php','https://mesonet.agron.iastate.edu/json/vtec_events.py?help','active','{"min_interval_ms":2000}');

CREATE TABLE research_bars (
  symbol text NOT NULL CHECK (symbol IN ('BTC-USD','ETH-USD','SP500','NASDAQCOM')),
  cutoff timestamptz NOT NULL,
  close float8 NOT NULL CHECK (close > 0 AND close < 'Infinity'::float8),
  ohlcv jsonb,
  source_id text NOT NULL REFERENCES source_catalogue,
  run_id uuid NOT NULL,
  classification text NOT NULL DEFAULT 'observed' CHECK(classification='observed'),
  PRIMARY KEY (symbol,cutoff),
  FOREIGN KEY (run_id,source_id) REFERENCES collection_runs(id,source_id)
);

CREATE TABLE research_events (
  source_id text NOT NULL REFERENCES source_catalogue,
  external_id text NOT NULL,
  published timestamptz NOT NULL,
  category text NOT NULL CHECK (category IN ('cyber','outage','quake','weather')),
  title text NOT NULL,
  sector text NOT NULL,
  region text NOT NULL,
  subtype text NOT NULL,
  reference text NOT NULL,
  run_id uuid NOT NULL,
  classification text NOT NULL DEFAULT 'reported' CHECK(classification='reported'),
  PRIMARY KEY(source_id,external_id),
  FOREIGN KEY (run_id,source_id) REFERENCES collection_runs(id,source_id)
);
CREATE INDEX research_events_time ON research_events(published);
CREATE INDEX research_fetch_history ON collection_runs(source_id,started_at DESC)
  WHERE source_id LIKE 'research-%' AND status='succeeded';
