# Market lab

Open **/market-lab** or follow the link in **/worldstate**. The page reads World-State every five minutes. Select an instrument and 7, 30, 90 or 365 days. Save preserves the hourly observations as JSON. Export scored hours downloads forecast and realized returns as CSV.

## Reading the dashboards

The home route **/** opens the original map. Use **Market research** on the map to open **/research**. The shared navigation in Research and Market lab leads back to Map, to the other dashboard, and to the source diagnostics. The theme button changes these two dashboards and saves the choice in the current browser. **Ask OSIRIS** opens a panel for the current selection. Opening it does not make a model request.

Research starts with four-hour Bitcoin returns after public cyber reports. Select a market and report type. **Filters and costs** contains sector, region, starting year and round-trip paper costs. Choose a horizon above the chart or from the comparison table. The browser calculates the selected horizon first and fills in the other rows as they finish. Crypto horizons are 1 hour, 4 hours, 24 hours, 7 days and 30 days. Daily indices use 1, 5 and 21 observed sessions.

The chart compares returns after reports to matched controls. Use the pointer, touch or arrow keys to inspect a month. A blank month has no pairs. The forecast table measures whether adding the signal improves prediction accuracy. A positive return difference can coincide with higher forecast error. The CSV downloads below the horizon table follow the selected horizon. Expand the sections underneath for simulations, linked reports, archive status and methodology.

### Choosing an instrument

The instrument menu searches names, symbols, categories and descriptions. Hover or focus a row to check its units, provider and quote receipt time before choosing. On touch screens each description appears under its name. Use the arrow keys to move through results, Enter to choose and Escape to cancel. The address keeps the selection, for example `/market-lab?symbol=AUDUSD%3DX` or `/market-lab?symbol=GC%3DF`.

The 28 live instruments cover seven FX pairs (AUD/USD, EUR/USD, GBP/USD, NZD/USD, USD/JPY, USD/CAD and USD/CHF), energy, metals, crops, index futures, US shares and crypto. BTC, ETH and SOL come from CoinGecko. The separate BTC-USD and ETH-USD listings use Yahoo Finance. The upper price strip shows the latest stored snapshots, which can be delayed or stale during closures. Times are collection times. Only completed eligible hours enter training and exports. A missing price is shown as a dash. The historical Research menu stays limited to its four independently archived series.

The existing Yahoo Finance source now requests 25 symbols per batch at the existing frequency, subject to [provider terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html). A custom YAHOO_MARKET_QUOTES_URL remains authoritative. The v2 parser retains fractional quotes. Earlier rows retain their original precision.

### Historical replay and live collection

The lab opens the historical replay while there is insufficient first-seen data to score a live model. Both tabs show their own number of observations. The replay never seeds live training or creates a live forecast. Save and Import preserve the replay flag. Older unlabelled v1 exports remain first-seen replays.

Migration 0030 adds a separate lab_candles table. BTC and ETH use the existing Coinbase archive for historical testing, including the alternate ticker choices. SOL uses SOL-USD. The other series use the existing internal Yahoo Finance service. The worker requests a year of hourly bars on first run and five recent days every six hours after that, with a full refresh after an extended gap. It archives each service response before normalization and keeps the first value per market and cutoff. A custom deployment must make the internal yfinance-proxy reachable to the research worker. Never expose that port publicly.

These bars are reconstructions at the provider’s sampling times. The label is shifted forward by one hour from the bar open. Equity cutoffs can land on the half-hour. Short final equity bars starting at 15:30 New York are excluded. Half-days, delays, missing bars, futures rolls and revisions can affect historical results. Historical features use linked cyber and outage posts, USGS M6+ update times and Houston-area warning issues. A zero requires coverage of that hour from the corresponding archives. Gaps remain missing. The regular live experiment continues using the first-seen signals below.

## First run

Use the existing World-State Compose stack with migrations through 0030. For a lightweight research deployment set COLLECTOR_SOURCES to `coingecko-simple-price,bbc-world-rss,usgs-earthquakes,noaa-nws-alerts,yahoo-finance-market-quotes`. The standard stack still supports all its other feeds. Keep the database and raw archive on persistent storage. Back up both along with the database credential. Limit access to a trusted network.

An empty dashboard needs at least 52 consecutive closed hours for a first scored BTC example. Missing quotes or signals extend this. A fresh install with an intermittent source can have fewer samples than elapsed hours. Check the last successful feed time and the per-source diagnostics in /worldstate. A feed success does not guarantee every ticker was returned. Storage is the PostgreSQL database size plus a separate estimate of compressed archives from collector logs. Track actual dataset growth separately for snapshots and backups.

## Test design

- The target is the next hourly percentage return. Use the last positive snapshot received in the last 20 minutes of a UTC hour, normalized and successfully collected before that cutoff. Exclude quote timestamps older than 30 minutes. These are sampled prices, not exchange candles. Yahoo proxy times can reflect fetch time. Use approximate New York sampling windows. Currency hours run from Sunday 17:00 to Friday 17:00. Energy and metals futures run Sunday 18:00 to Friday 17:00, excluding each 17:00–18:00 break. For context see [WTI](https://www.cmegroup.com/markets/energy/crude-oil/light-sweet-crude/overview) and [gold](https://www.cmegroup.com/markets/metals/precious/gold/specs) contract hours. Stocks, index futures and crops retain weekday 10:00–16:00 close cutoffs. Crypto uses every hour. The screen does not implement a holiday calendar, split adjustments or continuous futures rolls.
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

## Historical event research

Open **/research** from Market lab. The original live and imported hourly experiments still work separately. Upgrade the same database through migration 0030. To opt in, run one copy of `node collector/dist/research/worker.js` after the collector build with the same PostgreSQL environment (PGHOST, PGUSER, PGPASSWORD, PGDATABASE and optionally PGPORT) and writable RAW_ARCHIVE_PATH as the collector. The worker needs outbound HTTPS. Do not put credentials in the image. It persists the responses before parsing and resumes from successful collection windows. On TrueNAS the OSIRIS stack starts the worker automatically. An independent fresh checkout needs the worker for historical results.

Data starts in January 2024. Separate research_bars and research_events tables keep first inserts by symbol and cutoff or by source and event ID. The collection run links back to the archived response. This reconstructs history using publicly available records that can be revised or removed. It cannot recover what an observer actually saw at the time. Check source rights in the catalogue before sharing. Use the live collector to validate any hypotheses on fresh data.

- Coinbase Exchange provides completed BTC-USD and ETH-USD hourly candles. The study uses closing prices. It skips windows crossing missing hours. FRED provides daily S&P 500 and Nasdaq Composite closes. Index horizons count observed sessions, with 4 pm New York cutoffs even on early closes. A missing day may look like a holiday. Index levels exclude dividends and are illustrative.
- Hacker News via Algolia provides linked story titles and submission times. The worker searches for cyberattack, ransomware, data breach and outage. It filters non-incident language, accepts only linked stories, rejects truncated pages and groups repeated story IDs. The replay collapses identical normalized headlines and excludes further hypothetical or prevention language. Many posts can still describe one incident. Headline keywords can miss or mislabel location, industry, impact and recovery. Public posting activity may lag the actual incident by days. There is no independent verification of a breach.
- The Iowa Environmental Mesonet provides Houston / Galveston office warning issue times. USGS provides global M6+ catalogue records using their update timestamps. This is a limited regional weather sample and a revised seismic history.
- Completed historical windows are reused. The worker checks for new work every 15 minutes, with hourly crypto, six-hourly current-quarter news and daily index, warning and earthquake refreshes. A successful latest request does not guarantee full coverage. Look at the coverage dates and counts. A news research window requires all three cyber queries to have succeeded for the period. Other missing feeds have separate flags. Never interpret an absent selected feed as a zero count.

### Two different tests

1. **Market response.** Start with the first close strictly after the reported time. Subtract the same-horizon return from an earlier window on the same weekday, matching UTC hour for crypto. Search backwards one to twelve weeks for a covered period with no selected report at the starting close. Never reuse overlapping return intervals. Later reports can still occur during either window. Each result describes a group of reports between closes. The uncertainty range is a normal approximation using residual sums clustered by event month, shown for 30 or more pairs spanning at least 12 event months. Matching cannot control for all news, changes in volatility or market regimes. These figures exclude immediate moves before the first close and do not estimate a causal effect.
2. **Forecast value.** At each test cutoff use only training targets ending by then. The rolling window contains at least 48 and up to 2,160 hourly or 252 daily examples. Scored periods never overlap. Training labels may overlap and the selected scoring year can use earlier training history. Compare a constant zero, the previous single-bar return, price-only ridge, ridge with other event categories, ridge adding the selected signal, and shallow gradient-boosted trees. Ridge uses training-only standardization, an unpenalized intercept and a penalty of 10. The full model adds log-transformed selected report counts, impact and recovery wording, and repeats of the same subtype, region and sector within seven days. For a specific cyber subtype or filtered study, the comparison fit omits the whole selected family. The tree benchmark fits up to twelve stumps with a learning rate of 0.1 and at least twelve examples per leaf. It refits every 168 hourly or five daily bars. Positive MAE reduction means the selected signal helped the matched ridge model.

Paper results invest for one window when the forecast exceeds round-trip costs, otherwise holding cash. The simulation compounds simple returns after costs. Drawdown uses settled trades. There is no order routing, financing, dividend credit, execution delay or intraperiod risk model. No adjustments are made for trying many filters or horizons. Repeat promising comparisons on untouched future data.

Enter a question such as “How did Bitcoin move 4 hours after ransomware reports since 2025?” in Ask OSIRIS. A local parser can suggest supported market, signal, start year and horizon changes. Review and apply the suggestion, check all remaining filters and submit to get an explanation of the displayed study. OpenAI receives a compact summary only on submission and cannot run SQL. Download pairs and forecasts separately for review.

## Ask OSIRIS

Configure OSIRIS_OPENAI_KEY_FILE as a server-readable secret file or OSIRIS_OPENAI_API_KEY in the server environment. OSIRIS_OPENAI_MODEL defaults to gpt-4.1-mini. Never expose the service publicly without access controls. Anyone who can access the dashboard can incur API charges when enabled. The app sends only the question and a compact dashboard summary (including up to five scored examples) to OpenAI on submission. No database credentials, raw archive, trade execution, arbitrary SQL or model tools are provided. Questions are independent. Imported snapshots are user-supplied, and AI responses can be wrong.
