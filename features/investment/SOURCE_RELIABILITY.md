# Investment Compass source reliability, model 5.1.0

Model `5.1.0` refines `5.0.0` orthogonal 100-point factor budgets before checking data availability.
Missing factors do not redistribute weight into surviving factors. Carry coverage reflects
both upstream Global evidence and local observations, and missing core observations restrict permissions.

Coverage below 50% or missing core price/trend evidence pauses new entries,
including DCA. Between 50% and 70%, permissions cannot exceed Selective. Missing
BI policy rate, IDX flow, or crypto stablecoin liquidity also caps the affected
market at Selective. Existing stricter stress and defensive restrictions apply.

## Source mappings

- Quote health uses the current instrument registry. Retired backup entries are
  removed on the next quote cache write. CNBC observations with invalid or stale
  dates trigger Yahoo fallback. Yahoo retains full quote timestamps.
- FRED retains its nine US series. Empty observations are failed reads. The five
  monthly series use calendar period end for their 75-day freshness window while
  retaining FRED's original period-start labels. Daily series retain seven-day
  freshness windows. Cached frequency labels do not override the source registry.
- `BI_POLICY_RATE` uses Bank Indonesia's dated BI-rate chart or table. BIS daily
  policy rates are a fallback only within seven days of observation. The BIS
  comparison uses the prior month's last rate and the latest rate.
- `ID_CPI_YOY` uses Bank Indonesia's published YoY percentage without another
  transformation. Monthly dates remain period starts; freshness uses the period
  end with a 75-day limit.
- The FRED mappings `IRSTCB01IDM156N`, `IRLTLT01IDM156N`, and `IDNCPIALLMINMEI`
  are retired. The optional Indonesian sovereign yield-spread adjustment is
  disabled. The terminal displays BI policy rate and real BI policy rate instead.
- Stablecoin supply uses USD-valued USD-pegged circulation. Unix-second strings
  are parsed numerically. The 30-day baseline must be at or before the target
  date and no more than two days earlier.
- Stablecoin and derivatives refreshes preserve the other feed's last valid
  values, observation timestamps, provider, and retrieval timestamps.
- IDX refreshes summaries that trail the latest completed trading session.
  Completed summaries are stored separately from intraday summaries. In-flight
  refreshes are shared within a server instance; separate instances may fetch
  concurrently. Session dates and numeric fields are validated before caching.

## Deployment and verification

No database migration, paid subscription, or new credential is required. Macro
and crypto-flow caches use `:v5` keys (alongside the 14D BTC open interest ring buffer `compass:crypto:oi:v5`), and the aggregate Next cache uses `investment-compass-data-v5.1`. Historical snapshots are retained; score comparisons require matching
model versions. Run the external snapshot cron after deployment so Stock Explorer paper gating observes `MODEL_VERSION = "5.1.0"`.

Before production rollout, check BI, BIS, DefiLlama, and the IDX endpoint from
the hosting region. BI pages are public HTML and their markup can change; the
parser fails closed if neither chart nor dated table is usable. The panel shows
Current, Partial, Stale, or Unavailable with observation and retrieval metadata.
Do not extend freshness windows to conceal a provider outage.

Verification commands:

```powershell
pnpm test
pnpm typecheck
pnpm run check
```

Unit and component fixtures cover source parsing, provider fallbacks, retired
entries, missing evidence, partial refreshes, IDX session rollover, coverage
boundaries, and permission restrictions. Local live adapter checks on
2026-11-18 confirmed BI policy rate, CPI, and stablecoin observations.

## Decision rules, model 5.1.0

Model `5.1.0` builds on `5.0.0` orthogonal scoring with these risk and calibration fixes:

1. **Global Liquidity (`global.ts`)**: `growth_gate` takes the minimum of Sahm and NFCI scores so mild unemployment upticks do not mask credit stress; `net_liquidity` scales its window label and threshold dynamically when fewer than 14 observations exist.
2. **IHSG (`ihsg.ts`)**: Eliminates `BBCA.JK` double-counting across bank and sector baskets, blends verified `readIdxResearch()` full-market IDX breadth when available, includes `bi_carry` in `dualAxis.trendState`, and enforces a `±1%` 200D MA score deadband.
3. **Crypto (`crypto.ts`)**: Decouples `crypto_mvrv` (`weight: 0`) from the 100-point trend/liquidity composite (`btc_trend` 35, `stablecoin_supply` 25, `btc_derivatives` 20, `crypto_macro_carry` 20) while keeping MVRV active for `dualAxis.valuationState`, `asymmetryZone`, and implied price bands.
4. **Permissions & Alerts (`permissions.ts`, `alerts.ts`)**: Caps altcoins at `Selective (1.5%)` when `ETH/BTC < 50D MA`, recalibrates `downsideRealizedVol` caps to `16%` (IHSG) and `36%` (BTC), and passes live quote `changePct` into `returnZScore` alerts.

New paper entries and exposure increases require model `5.1.0`, an assessment no
older than 24 hours and current matching IDX session evidence. Missing data,
closed permissions, invalid stops, risk excess and capacity excess cannot be
overridden. Existing documented paper exceptions remain available for liquidity
and net reward-to-risk. New version 2 decision records include their model,
capital base and risk budget; version 1 records remain readable.

Calendar version `2026-12-01` uses the Federal Reserve's published 2026 and 2027
rate-decision schedule. Only explicitly listed meetings are included; future
dates remain subject to revision. Recurrences for other releases are labeled
estimates and cannot create critical pre-alerts or notification catalysts.
The December 2026 decision is December 9 at 19:00 UTC, December 10 at 02:00 WIB.
Sources: [FOMC calendars](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)
and [December 2026 releases](https://www.federalreserve.gov/newsevents/2026-December.htm).
Refresh this versioned schedule when official dates change; preserve saved
calendar outputs for historical review.

This stage adds no broker execution, database migration, credential, dependency,
cron job or schedule change. Performance validation and allocation/US-equity
expansion remain later stages. Software regression tests do not establish
investment returns or a trading edge.
