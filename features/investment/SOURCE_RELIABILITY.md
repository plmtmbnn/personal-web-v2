# Investment Compass source reliability, model 4.1.0

Factor score thresholds remain unchanged. Decision and risk-base corrections
are listed below. The 100-point factor budget is established before data availability is checked. Missing macro
carry no longer increases the weights of surviving local factors. Carry coverage
also reflects the coverage of its upstream Global regime.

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
and crypto-flow caches use `:v4` keys and the aggregate Next cache uses a new
version. Historical snapshots are retained; score comparisons require matching
model versions.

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

## Decision corrections, model 4.1.0

New swing permissions use the evidence-limited trend gate. Confirmed Global
stress blocks new swings, including altcoins, while exits and reductions stay
available. Fresh VIX at or above the configured panic threshold produces a
warning; it has no separate lock or sizing cap. Its macro score contribution
remains. The final mandate feeds playbooks, the IDX bridge, paper checks and
notification summaries. Instrument setup checks remain separate from the market
trend gate.

Tactical risk is a percentage of the allocated trading bucket. With the current
15% allocation, 1% risk means 0.15% of total investable equity, and 0.5% means
0.075%. Exposure caps remain percentages of total investable equity and do not
change that risk denominator. Account equity excludes emergency reserves. Core
paper sizing retains its prior independent risk calculation and 45% capacity.
The 40/45/15 allocation is a baseline pending validation, not an optimized result.

Bitcoin MVRV determines Bitcoin valuation; Fear & Greed remains sentiment.
Missing, non-finite or non-positive MVRV makes valuation unavailable; it cannot
create a valuation buy or accelerate an independently authorized core schedule. Bitcoin implied valuation bands do not value
ETH or other tokens. DCA labels, statuses and pace agree, including conditional
tranches and valuation pauses. Valuation never reopens a closed swing gate.

Assessment time comes from the snapshot, including seasonality, halving-cycle
weights and calendar alerts. Model and calendar versions are saved in the output.
Use saved historical outputs for historical review rather than relabeling them
with the new model. Old records and realized P&L are not migrated. The aggregate
Next cache key is versioned independently from source caches.

New paper entries and exposure increases require model 4.1.0, an assessment no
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
