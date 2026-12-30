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
10. **Investment Compass scheduling and macro research**
    - Use the existing external job at `GET /api/investment/cron/snapshot` for the Compass snapshot, IDX research, and hosted FRED refresh. Keep its schedule and `CRON_SECRET`. Check `macroSync.state` independently of HTTP status. The cron runs `syncIdxResearch()` before `getInvestmentCompass(true, true)` and writes daily scores to `compass:regime:history:90d`.
    - `MACRO_RESEARCH_ENABLED=1` enables the research panel and hosted refresh. The panel uses SQLite locally and Supabase on Vercel. Decision Engine (`MODEL_VERSION = "5.3.0"`) remains the authority for trading permissions, asymmetric upgrade hysteresis (`+2` into `risk_on` via `regimesRaw`), volatility-targeted sizing, H-0/H-1 verified catalyst risk caps, and 30D cross-asset correlation guards (`IHSG/BTC` and `BTC/SPX`). When `VERCEL=1`, raw `NFCI` numeric values are redacted across `MacroResearchPanel`, `MacroLens`, `global.ts`, and `leading.ts`. Public `refreshInvestmentCompass()` is guarded by a 60s Redis cooldown (`compass:public-refresh:cooldown`). [Macro setup and deployment](features/investment/MACRO_PILOT.md)
    - Freshness & notice standards: `isIdxMarketSymbol` (`JKSE`, `^JKSE`, `ID10Y`, `*.JK`) aligns Indonesian quotes/history to `latestCompletedIdxSession` in both `quoteIsCurrent()` and `applyMarketProvenance()`. FRED calls use `12s` timeout with 1 timeout retry (`fred.ts`), `10d` daily H.15 / `18d` weekly H.4.1 freshness (`registry.ts`), sequential cron refresh (`await refreshHostedMacro()` before `getInvestmentCompass(true, true)`), and only cache/persist `macro` backup when `fredFreshCount > 0` (`actions.ts`). Investment Compass notices avoid `border-l-4` rounded-corner stripes (soft hairline tint surfaces; flat `divide-y` rows in `MarketDeltaAlerts.tsx`).
    - Performance & SEO standards: `SITE.url` is `https://www.polmatambunan.my.id` (matches Vercel host, avoids canonical-to-`307` loop). `/investment` (`page.tsx`) and `getCachedInvestmentCompass` (`actions.ts`) align at `revalidate = 900`, invalidated immediately by cron `revalidateTag("compass-data", { expire: 0 })`. `compactInitialData()` trims serialized RSC `history` (`BTC-USD` `1450`, core `260`, 6m `65`) and `macro` (`45`) while keeping full server `engineOutput`, and `View.tsx` lazy-loads `ScenarioSandbox`, `MarketDataHub`, and `EventCalendar` via `next/dynamic`.
    - Sitewide SEO standards: `/unauthorized`, `/login` (`app/login/layout.tsx`), and `/utils/stock-explorer/admin` enforce `noIndex: true` via `createMetadata`. `app/sitemap.ts` uses `SITE.url` (no trailing slash) for root and dynamic `lastModified` for `/blog`. `app/feed.xml/route.ts` serves published non-private blog RSS (`revalidate = 3600`, root autodiscovery via `alternates.types`). `createMetadata` keeps `keywords` route-specific (`SEO.baseKeywords` on root only), and `RootLayout` emits `PERSON_SCHEMA` + `WEBSITE_SCHEMA` in `@graph` with stable `@id` (`${SITE.url}/#person`).
    - UI clarity standards: `OverviewRegimes.tsx` uses `ScoreDeltaRow`, 3-col global factor grid (`splitMetricValue`), `FactorDetailCard`, flat `Leading pulse` / `View signals`, and `ContextNotes`; `global.ts` formats Sahm via `fmtSahm()` (`pp`, never `+-`). `PermissionsMatrix.tsx` uses unboxed `Exposure limit` `<dl>` and plain-language `30-day co-movement` (`describeCorrelation`). `MarketPlaybook.tsx` uses ruled `Tranche plan` rows and `Where to look`. `EventCalendar.tsx` uses flat `divide-y` lists without boxed icon squares.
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
