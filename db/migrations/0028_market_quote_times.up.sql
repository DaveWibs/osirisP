-- Provider timestamps precede receipt for delayed quotes. Keep both clocks:
-- updated_at is the quote time, observed_at is the collector's receipt time.
ALTER TABLE market_quote_observations
    DROP CONSTRAINT market_quote_observations_updated_check;
ALTER TABLE market_quote_history
    DROP CONSTRAINT market_quote_history_updated_check;
