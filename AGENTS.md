<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AI Agent Instructions for Personal Web V2

This repository contains the personal web portfolio, adventures hub, investment compass, and productivity utilities for Polma Tambunan built with Next.js (App Router), React, TypeScript, Tailwind CSS, and Upstash Redis.

The comprehensive project context, architectural invariants, design systems, and agent mandates are defined in:
- **[`.agents/AGENTS.md`](.agents/AGENTS.md)** (Full architectural context, tech stack, feature inventory, and mandates)
- **[`.agents/ui-ux-guideline.md`](.agents/ui-ux-guideline.md)** (Strict UI/UX guidelines and Modern Floating Card standard)

All AI coding assistants (Antigravity, Claude Code, Cursor, Codex, Gemini) must follow the canonical mandates defined in those files.

---

## ⚡ Core Operational Mandates

1. **Strict UI/UX Guideline Compliance**:
   - Modern Floating Card dashboard aesthetic (`bg-white`, `border border-slate-200/80`, `rounded-2xl` / `rounded-3xl` / `rounded-[2rem]`, `shadow-xs` to `shadow-xl`).
   - Clean textured canvas (`bg-slate-50/80`, dot-free) with airy hero layout.
   - Strict Anti-Gradient, Anti-Emoji, Anti-Sparkles, Anti-AI-Slop, Clean Header, Card Action Hygiene, and Metric Anti-Redundancy standards. Zero `Sparkles` icon sitewide forever.
   - Heading & Notice Cascade Rule: `app/globals.css` declares unlayered `h1`/`h2` `clamp(...)` sizes that beat Tailwind v4 `@layer utilities`; use explicit `!` overrides (`text-sm!`, `text-xl!`, `text-2xl!`) on compact card/detail headings instead of modifying `globals.css`. Avoid `border-l-4` rounded-corner stripes (use soft hairline tints like `border-amber-200/80 bg-amber-50/45`) and drop `font-mono` on regular UI numbers (keep `tabular-nums`).
   - Admin Operations Console Standard (`/admin`): 2-group minimalist taxonomy (*Operations & Productivity* and *Market Systems*), clean header breadcrumbs, top-right live telemetry pills, zero redundant capability tags, single primary trigger hygiene, and synchronized structural `AdminSkeleton`.
2. **Mandatory CodeGraph First-Touch**:
   - In repositories indexed by CodeGraph (`.codegraph/`), reach for CodeGraph (`codegraph explore`, `codegraph node`, `codegraph callers`, `codegraph impact`) BEFORE grepping or modifying code.
3. **Mandatory Antislop Skill Suite**:
   - Strictly adhere to antislop filters: zero em dashes in copy or comments, zero decorative box-drawing banners (`// ───`), no obvious element narration.
4. **Mandatory Ponytail Lazy Senior Developer Standard**:
   - Shortest working diff wins. Inspect blast radius before editing: callers, tests, fixtures, config. End responses with 1 to 2 lines on what was skipped or not checked, and any risk.
5. **Turbopack Server Action Hygiene Standard**:
   - Non-action helper functions declared inside `"use server"` action files must be extracted into dedicated domain `utils.ts` modules to permanently prevent Next.js Turbopack compiler crashes.
6. **Strict Git Commit & Push Policy**:
   - NEVER stage, commit, or push changes unless explicitly requested by the user for each occurrence.
7. **Mandatory Test Verification**:
   - Always run and verify all tests before completing any task:
     ```powershell
     pnpm test
     ```
8. **Unified Market API Credentials Standard**:
   - Centralize upstream market provider Base URL and Bearer token in Redis (`admin:market:credentials`).
   - All admin market proxy endpoints (`/api/admin/*`) must resolve credentials via `resolveMarketCredentials` with Redis fallback when omitted in request bodies.
   - Client views must synchronize via `useMarketCredentials()` hook and `MarketCredentialsModal`.
9. **Swing Trade Hub & Market Microstructure Engine (`/admin/swing-trade`)**:
   - 6-tab segmented mode container: Swing Screener, Historical Trade, Market Detector, Trade Book 5M, Running Trade Chart, Broker Distribution.
   - 5-Layer Composite Scoring (0–100) integrated with the FastAPI backend (`POST /api/v1/analyze-swing`).
   - Executive Action Plan Banner with entry/invalidation/targets, Net RRR deducting 0.40% round-trip broker fees, and Deep Dive Workstation.
10. **Investment Compass Model 6.0.0, scheduling, and macro research**
    - Use `GET /api/investment/cron/snapshot` (`maxDuration = 180`) as the single scheduled job (keep its `CRON_SECRET`). Default `GET` schedules `runSnapshotPipeline()` via Next.js `after()` and returns HTTP `202` immediately (pass `?sync=1` for synchronous runs); the pipeline runs `syncIdxStockSummary(true)`, `syncIdxResearch()`, `refreshHostedMacro()`, `getInvestmentCompass(true, true)`, writes `compass:snapshot:{date}` and `compass:regime:history:90d`, invalidates `compass-data`, and calls `runRegimeAlerts(data)`. Standalone `GET /api/investment/cron` (`maxDuration = 60`) reads today's Redis `compass:snapshot:{date}` before falling back to `getCachedInvestmentCompass()` without racing Redis rings. Dead CNN `sentiment.traditional` checks are removed.
    - `MACRO_RESEARCH_ENABLED=1` enables `MacroResearchPanel` (SQLite locally, Supabase on Vercel) and the `usMacroAssessment` cap (`Contraction / recession risk` and `Stagflation risk` cap Global `risk_on` to `selective`). `MODEL_VERSION = "6.0.0"` (`evidence.ts`) applies 120-hour symmetric `+-2` hysteresis across `70 / 45 / 25` (`states.ts`, bypassed on `hardStressLock` or `ScenarioSandbox` `disableHysteresis: true`), verified H-0/H-1 haircuts for `FOMC`, `US CPI`, `BI RDG`, and `Crypto Quarterly Options Expiry` (`events.ts`), and `VERCEL=1` `NFCI` redaction across `MacroResearchPanel`, `MacroLens`, and `global.ts`.
    - Data rings and upstream contracts: `history.ts` fetches OHLCV + `adjclose` under `compass:history:v2:*`. `cnbc.ts` sets `exthrs=0` for regular-session deltas. `indonesia-macro.ts` keeps 36 monthly BIS rows and uses `resolvePolicyTransition` so the 90-day BI cut/hike bonus never sticks on holds. `idx-flows.ts` prefers `peoel-screener-py` `foreign_unit` / `foreign_net_idr` / `non_regular_ratio` with a two-bound fallback, strips crossings from 5D flow sums, and reads `/api/v1/idx/index-summary` (optional override `PEOEL_SCREENER_INDEX_SUMMARY_URL`). `crypto-derivatives.ts` fetches keyless Hyperliquid 3-venue (`HlPerp`, `BinPerp`, `BybitPerp`) `predictedFundings` and mark-oracle basis (`crypto:perp:benchmarks:v1`). `actions.ts` isolates `compass:crypto:oi:v6` by venue (excluding CoinGecko fallback rows), tracks `compass:crypto:btcd:30d`, requires `<= 6h` TTL skew on adjusted `BTC.D`, preserves backup status in `degradedSources`, and reads optional keyless Polymarket Fed rate odds (`services/market-data/polymarket.ts`, `compass:macro:polymarket-fed:v1`).
    - Engine modules and sizing: `market-structure.ts` runs O'Neil distribution/stalling day and Day 4-10 FTD replay on `^GSPC` and `^JKSE` (falling back to `EIDO` volume). `ihsg.ts` caps bank-only breadth to `7 / 20`, scores `idx-research.ts` 8-EMA/200-EMA breadth cycle, Pink Zone, cyclical-vs-defensive spread, and 5D `EIDO` excess return, and separates `trendScore` from extension/drawdown `valuationScore`. `crypto.ts` classifies the 6-state BTC trend stack, `BTC Trend x 30D BTC.D` matrix, and 1Y vol tertiles. `leading.ts` uses orthogonal velocity/acceleration signals. `indicators.ts` fixes `seriesDeltaByDays` anchor-gap checks and computes 16-week ISO-week-aligned correlation and portfolio volatility $\sigma_p = \sqrt{w^\top \Sigma w}$. `permissions.ts` removes dead overwritten switches, applies empirical `s5_20` replay scaling (`idxReplayStats` and `cryptoReplayStats`), `postedExposureTargetPct` (10pp dead-band), `maxConcurrentPositions`, and propagates `effectiveRiskPerTradePct` to `idx-posture.ts`, `crypto-posture.ts`, and `playbooks.ts`. `paper-risk.ts` and `crypto-risk.ts` enforce Tier 1 (`0.5x` risk) and Tier 2 (`paused`) realized-loss circuit breakers. `signal-tracker.ts` evaluates 3-day catalyst reaction failures and thesis state transitions (`active`, `strengthened`, `weakened`, `priced_in`, `falsified`).
    - Freshness, performance, and UI standards: `isIdxMarketSymbol` aligns Indonesian quotes/history to `latestCompletedIdxSession`. `getInvestmentCompass` records `fetchedAt` after `Promise.allSettled` completes, and `marketEvidence` (`provenance.ts`) tolerates up to 5 minutes (`-300_000` ms) of clock skew before marking `invalid`. `FRED` calls use `12s` timeout with 1 retry (`fred.ts`) and `10d`/`18d` freshness windows (`registry.ts`). `/investment` aligns with `getCachedInvestmentCompass` at `revalidate = 900`. `MacroLens.tsx` displays `VIX 10%` and contemporaneous `DGS10 - T10YIE` real yield; `OverviewRegimes.tsx` renders market structure, BTC trend stack, transmission chain, and `tabular-nums` leading score (no `font-mono`); `PermissionsMatrix.tsx` labels `16-week co-movement` and shows `Max open` and `Posted cap` on both desktop and mobile; `MarketPlaybook.tsx` renders 3-phase stop progression; `MarketDataHub.tsx` marks `idxSwingPicks` and `topAlphaPicks` as watchlist-only when trading is locked; `DataSourcesDialog.tsx` manages source health focus and `Escape` dismissal. [Macro setup and deployment](features/investment/MACRO_PILOT.md)
    - Sitewide SEO standards: `SITE.url` is `https://www.polmatambunan.my.id`. `/unauthorized`, `/login` (`app/login/layout.tsx`), and `/utils/stock-explorer/admin` enforce `noIndex: true` via `createMetadata`. `app/sitemap.ts` uses `SITE.url` (no trailing slash) for root and dynamic `lastModified` for `/blog`. `app/feed.xml/route.ts` serves published non-private blog RSS (`revalidate = 3600`, root autodiscovery via `alternates.types`). `createMetadata` keeps `keywords` route-specific (`SEO.baseKeywords` on root only), and `RootLayout` emits `PERSON_SCHEMA` + `WEBSITE_SCHEMA` in `@graph` with stable `@id` (`${SITE.url}/#person`).
11. **IDX Swing Scanner & 260-Session VCP Pipeline (`/utils/stock-explorer`)**:
    - `seriesThrough` (`idx-research.ts`) stitches Yahoo split-adjusted history to IDX observed closes using the latest overlapping anchor within float rounding (`< 0.01`). Yahoo bars clamp OHLC float epsilons and do not mark split dates as discontinuities. `resolveStockForeignNetIdr` lives in client-safe `utils.ts` (re-exported by `idx-flows.ts`) and classifies two-sided IDX share flow via `max(|fb|, |fs|) <= vol * 1.02 && gross <= vol * 2.02` so `useMarketData.ts` never imports Redis.
    - `runIdxResearch` backfills any symbol with `yahoo < 520` or `seriesThrough < 260`, upgrades same-session `market_research_snapshots` when `covered` improves, and keeps `ResearchEvidence.tsx` decluttered with a single partial-history callout when `sessions < 260`.
    - `idx-research.ts` guards `volume50 <= 0`, uses median 10D volume for `volumeDryUp`, aligns `criteria.volumeDryUp <= 1.05` with `confirmed`, lowers locked `-7%` ARB flat-bar checks to `6.8` in `researchOutcome`, extracts `findNearestSwingResistance`, persists optional `resistance`/`resistanceSession` on confirmed entries, and requires `above150And200` plus `sma200Rising` in `trendLeader`. `swing-scanner.ts` reuses `findNearestSwingResistance`, passes `{ remarks: row.Remarks }` to `getIdxAutoRejectionLimits`, caps stops at `10%` (`2.2x ATR14`), and penalizes `negoRatio >= 25%` (`-10`) and `close > sma50 * 1.20` (`-8`). `analyst-verdict.ts` walks `entryHigh` down for `>= 2.0R` net, caps non-shortlist confirmed targets at `research.resistance`, blocks extended confirmed closes, and gates `developing` `isTradableSetup` on `netRr >= 2.0` and `stop <= 10%`. `app/api/utils/stock-data/route.ts` forwards `EMA 8/200`, `inPinkZone`, `breadthDivergence20dPp`, `cyclicalVsDefensivePp`, `^JKSE` 10D `benchmarkReturnPct`, and `throttleApplied` (`winRate < 0.5` over `>= 10` evaluated signals), while excluding `swingTradability === "blocked"` and `< Rp 5B` in fallback `developing` rows (fetching `getStockDataSnapshot()` only when fallback developing rows exist). `opportunityPredicates.ts` requires `Value >= 5B` on `isBreakout`.
    - Risk guardrails, fees & UI standards: `paper-risk.ts` adds `MAX_IDX_PORTFOLIO_HEAT_PCT = 6.0`, `MAX_IDX_SECTOR_PCT = 30.0`, and `evaluateIdxPortfolioGuardrails` (with drawdown circuit breaker). `stockpicks.ts` adds fee-adjusted `netUnrealizedPlNominal`/`netUnrealizedPlPct` (`IDX_FEES`: `0.15%` buy + `0.25%` sell) alongside gross fields. `useMarketData.ts` intentionally sets `FreeFloatPct = null` because IDX `GetStockSummary` `TradebleShares` includes controlling/insider shares (often 100%, not public free float) and `WeightForIndex` is capped/placeholder. `SwingShortlist.tsx`, `StockDetailPageView.tsx` (`Refresh` button + `overflow-x-clip`), and simulator components drop `font-mono`, `border-l-4`, and `tracking-wider`; `SwingShortlist.tsx` shows `4R / 4x ATR`, `EMA 8/200`, `Pink Zone`, `Cyc vs Def`, `^JKSE` benchmark, and `0.5x risk throttle`. `StockAnalystView.tsx` uses inline title icons, `text-sm!`/`text-2xl!` headings, and stacked 10D flow charts with turnover `Peak Rp` scale and `10D price range` in the session footer. `ResearchEvidence.tsx` displays `SMA(50)`/`SMA(150)`/`SMA(200)` in a 3-col grid with colored `% vs MA`, un-slashed metric groups with verified threshold hints, ordered 3-group VCP gates with `Trigger:` lines, and exact `sr-only` `{label}: {state}` nodes on `Blocking or missing gates`.
12. **Crypto Swing Explorer (`crypto-dual-v2`, `/utils/crypto-explorer`)**:
    - `crypto-research.ts` pace-adjusts intraday UTC RVOL (`isIntradaySession`), computes pre-bar `atr14Base`/`atr50Base` contraction, searches nearest 5-bar swing resistance from `close * 1.005` (blue-sky only when clear), caps Playbook B targets at raw 35D range ceiling, requires `sma200` (or `sma150` fallback) on `stage2Trend`, normalizes pillar weights proportionally when perp/FDV feeds are missing, validates `MIN_CRYPTO_NET_RR` across `entryHigh`/`entryLow` consistently, and deduplicates 20D replay at trade exit index with BTC buy-and-hold benchmark and `s5_20`-style `0.5x` throttle (`< 50%` win rate over >= 10 signals).
    - `crypto-universe.ts` covers CoinGecko Top 200 (`per_page=200`, `crypto:universe:meta:v2`), excludes `RLUSD`/`USD1`/`USDP`/`GUSD`/`BUSD` alongside existing stablecoins/pegs, and provides `fetchMissingCryptoMeta` (`crypto:universe:extra:v1`) for out-of-Top-200 volume symbols. `crypto-research-store.ts` scans up to `MAX_UNIVERSE_COINS = 200` (`batchSize = 20`), backs `readCachedCryptoScan` with 30m `crypto:research:scan:v2` + 24h `crypto:research:scan:backup:v2`, propagates `forceRefresh` across tickers, perps, universe metadata, extra metadata, and BTC klines in `inspectSingleCryptoSymbol`, and stores exact `avgWinR`/`avgLossR`. `crypto-derivatives.ts` populates Binance/Bybit perp funding from Hyperliquid `predictedFundings` (`Bin/Bybit Perp`) when missing from `metaAndAssetCtxs`, leaves CoinGecko fallback `fundingRate8hPct` null, and trims `rawSymbol` before `k`-prefix normalization. `crypto-risk.ts` adds `evaluateCryptoPortfolioGuardrails` (`6%` max open heat, `30%` max category cluster, drawdown breaker), and `cryptopicks.ts` validates `stopLossPrice < buyPrice < targetPrice` while blocking closed-trade overwrites.
    - UI standards: `View.tsx`, `CryptoPickModal.tsx`, and `CryptoSimulatorView.tsx` drop `font-mono` and `border-l-4` stripes, expose explicit `Vetoed`/`Extended` status pills and filter, persist `accountEquityUsd` in `localStorage`, and surface drawdown breaker, open heat, and `Trailing Protect` states. `View.tsx` adds a flat hairline 4-column `<dl>` regime posture strip with `SMA50` breadth bar, `TableHeaderHint` hover/focus tooltips (`role="tooltip"`) on all 9 table headers, and a `Reset filters` empty state. `CryptoDetailPageView.tsx` provides a `?refresh=1` `Refresh` button with retry error banner, and `CryptoAnalystView.tsx` renders `"Spot only"` for spot-only perp fields, the 60-session Price/EMA21/SMA50/AVWAP/levels SVG chart, stacked 10D spot flow charts, proportional 5-pillar bars, and `GATE_META` trigger rules.
13. **Admin Blog, Quick Reminders, and Root Hero (`/admin/blog`, `/admin/reminders`, `/`)**:
    - `/admin/blog` and `/admin/blog/editor/[[...id]]` enforce `noIndex: true`, single `<h1>`, Zod input/bulk schemas, `sanitizePostgrestSearch`, CSV formula neutralization (`buildBlogCsv`), SSR table streaming (`colSpan={9}`), and `BlogForm` draft recovery preserving `is_private`.
    - `/admin/reminders` enforces `noIndex: true`, `smembers` + expired-ID `srem` cleanup excluding `admin:reminder:ids`, per-ID undo timers with rollback/error banner, `Asia/Jakarta`-safe date resolution, `<form>`/`<fieldset>` accessibility, and `error.tsx`.
    - `/` renders `HomeView` as a pure Server Component with `getImageProps` art-directed backgrounds, `<dt>`-first `<dl>` semantics, `text-4xl! sm:text-5xl! lg:text-6xl!` hero heading, `lg:min-h-[100dvh]` (no clipping), single-brand `<title>`, and `PERSON_SCHEMA` in `RootLayout` over clean `bg-slate-50/80`.
14. **Adventures & Journeys Hub (`/adventures`)**:
    - Pure Server Component (`features/adventures/components/View.tsx`) with `CollectionPage` + `BreadcrumbList` JSON-LD (`app/adventures/page.tsx`), `Home > Adventures` breadcrumbs, `text-2xl! sm:text-3xl!` `<h1>` / `text-xl! sm:text-2xl!` `<h2>`, PB metrics derived from `personalBests` and travel counts from `getTravelSummary()`, icon-free 4-tile Highlights grid, hairline `<dl>` logbook cards (`"Postcard PNG Export"`), `overflow-x-clip`, and a `<= 5` total SVG icon budget enforced in `AdventuresView.test.tsx`.


<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, or code comments work, read `skills/antislop/SKILL.md` (core) and then the skill for the task:
- UI / visual: `skills/antislop-ui/SKILL.md`
- Copy & text: `skills/antislop-copywriting/SKILL.md`
- People: `skills/antislop-human/SKILL.md`
- Mobile / responsive: `skills/antislop-layoutmobile/SKILL.md`
- Code comments: `skills/antislop-code/SKILL.md`
<!-- antislop:end -->



<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
