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
    - `seriesThrough` (`idx-research.ts`) stitches Yahoo split-adjusted history to IDX observed closes using the latest overlapping anchor within float rounding (`< 0.01`). Yahoo bars clamp OHLC float epsilons and do not mark split dates as discontinuities.
    - `runIdxResearch` backfills any symbol with `yahoo < 520` or `seriesThrough < 260`, upgrades same-session `market_research_snapshots` when `covered` improves, and keeps `ResearchEvidence.tsx` decluttered with a single partial-history callout when `sessions < 260`.
    - `idx-research.ts` guards `volume50 <= 0`, uses median 10D volume for `volumeDryUp`, and requires `above150And200` plus `sma200Rising` in `trendLeader`. `swing-scanner.ts` caps stops at `10%` (`2.2x ATR14`) and penalizes `negoRatio >= 25%` (`-10`) and `close > sma50 * 1.20` (`-8`). `analyst-verdict.ts` walks `entryHigh` down for `>= 2.0R` net, blocks extended confirmed closes, and gates `developing` `isTradableSetup` on `netRr >= 2.0` and `stop <= 10%`. `opportunityPredicates.ts` requires `Value >= 5B` on `isBreakout`.
    - Free float & analyst UI standards: `useMarketData.ts` intentionally sets `FreeFloatPct = null` because IDX `GetStockSummary` `TradebleShares` includes controlling/insider shares (often 100%, not public free float) and `WeightForIndex` is capped/placeholder. `StockAnalystView.tsx` uses inline title icons, `text-sm!`/`text-2xl!` headings, and stacked 10D flow charts with turnover `Peak Rp` scale and `10D price range` in the session footer. `ResearchEvidence.tsx` displays `SMA(50)`/`SMA(150)`/`SMA(200)` in a 3-col grid with colored `% vs MA`, un-slashed metric groups with verified threshold hints, ordered 3-group VCP gates with `Trigger:` lines, and exact `sr-only` `{label}: {state}` nodes on `Blocking or missing gates`.
12. **Crypto Swing Explorer (`crypto-dual-v2`, `/utils/crypto-explorer`)**:
    - `crypto-research.ts` uses nearest confirmed 5-bar swing resistance (`findNearestResistance`, blue-sky only when clear), swing peak-to-trough contractions, session-aligned `ALT/BTC` RS, `slope200Pct >= -0.1`, `close > prevClose` on support reclaims, perp basis overheat veto (`> 0.5%`), basis/OI crowding penalties, and gap-down stop fills (`Math.min(open, stop)`) reusing `CRYPTO_SPOT_FEES` in replay.
    - `crypto-research-store.ts` propagates `forceRefresh` to `fetchBinanceVisionKlines`. `crypto-risk.ts` returns zero size when `maxExposurePct <= 0` and includes `slippagePct / 2` per side in `calculateCryptoPickMetrics`. `crypto-verdict.ts` enforces `MIN_CRYPTO_NET_RR` on full-universe confirmed setups, and `crypto-derivatives.ts` trims `rawSymbol` before `k`-prefix normalization.
    - Analyst UI standards: `CryptoAnalystView.tsx` uses inline title icons, `text-sm!`/`text-2xl!` headings, two-line `Crypto market regime` banner explaining `btcDominancePct` vs `altcoinBtcDominanceMax`, plain-English 5-pillar score breakdown with proportional bars, stacked 10D spot flow charts with peak scale, `GATE_META` trigger explanations matching exact `crypto-research.ts` rules (`stage2Trend` uses `close > EMA21`, `close > SMA200` with `slope >= -0.1%`, and `EMA21 >= 99% * SMA50`), and `DMCharts` (`https://dmcharts.com/chart/`) under external verification links.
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
