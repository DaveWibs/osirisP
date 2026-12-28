# Market lab

Open **/market-lab** or follow the link in **/worldstate**. The page reads World-State every five minutes. Select an instrument and 7, 30, 90 or 365 days. Save preserves the hourly observations as JSON. Export scored hours downloads forecast and realized returns as CSV.

## First run

Use the existing World-State Compose stack with migrations through 0028. For a lightweight research deployment set COLLECTOR_SOURCES to `coingecko-simple-price,bbc-world-rss,usgs-earthquakes,noaa-nws-alerts,yahoo-finance-market-quotes`. The standard stack still supports all its other feeds. Keep the database and raw archive on persistent storage. Back up both along with the database credential. Limit access to a trusted network.

An empty dashboard needs at least 52 consecutive closed hours for a first scored BTC example. Missing quotes or signals extend this. A fresh install with an intermittent source can have fewer samples than elapsed hours. Check the last successful feed time and the per-source diagnostics in /worldstate. A feed success does not guarantee every ticker was returned. Storage is the PostgreSQL database size plus a separate estimate of compressed archives from collector logs. Track actual dataset growth separately for snapshots and backups.

## Test design

- The target is the next hourly percentage return. Use the last positive snapshot received in the last 20 minutes of a UTC hour, normalized and successfully collected before that cutoff. Exclude quote timestamps older than 30 minutes. These are sampled prices, not exchange candles. Yahoo proxy times can reflect fetch time. Restrict non-crypto symbols to closes from 10 through 16 New York time on weekdays. The screen does not implement a holiday calendar, split adjustments or continuous futures rolls.
- Add counts of newly inserted BBC world articles, USGS earthquakes and NOAA US weather alerts, grouped by successful run completion time. These measure what OSIRIS received. The first collection may include a backlog. Feed gaps remain null. Exclude hours missing every signal. Never join a price across a missing hour.
- Fit a ridge regression (penalty 10, unpenalized intercept) on two lagged returns and log(1+count) signals. Center, scale and mean-impute missing signals with training data only. Train on 48 to 720 previously resolved examples. Compare on the same forecast hours to an identical fit with just the lagged returns and a constant zero return.
- Lower mean absolute error (MAE) and root mean squared error (RMSE) are better. Both use percentage points. Direction is the fraction with matching sign among non-flat outcomes. A zero prediction counts as a miss on a non-flat outcome.
- This is a rolling historical replay, recomputed for the selected window. An estimate at the newest cutoff is unscored. For an independent check, freeze the symbol, model and dates before testing on new observations. These results omit execution costs and do not establish an investable edge.

## Replay old history

From a checkout with root dependencies installed, connect to a read-only copy of the old OSIRIS database with standard PostgreSQL environment variables or DATABASE_URL. The database needs the history tables from migration 0023 and collector run metrics. No schema upgrade is needed on the old copy.

```sh
node tools/export-market-lab.mjs BTC btc.json
# Or select up to 365 days ending at a historical UTC cutoff
node tools/export-market-lab.mjs CL=F crude.json 2026-08-01T00:00:00Z
```

Open **Import** in Market lab and choose the JSON. The replay stays in that browser tab and does not change the live database. **Back to live** discards it. This imports research data only. Retain the old raw archive and database backups separately.

## Ask OSIRIS

Configure OSIRIS_OPENAI_KEY_FILE as a server-readable secret file or OSIRIS_OPENAI_API_KEY in the server environment. OSIRIS_OPENAI_MODEL defaults to gpt-4.1-mini. Never expose the service publicly without access controls. Anyone who can access the dashboard can incur API charges when enabled. The app sends only the question and a compact dashboard summary (including up to five scored examples) to OpenAI on submission. No database credentials, raw archive, trade execution, arbitrary SQL or model tools are provided. Questions are independent. Imported snapshots are user-supplied, and AI responses can be wrong.
