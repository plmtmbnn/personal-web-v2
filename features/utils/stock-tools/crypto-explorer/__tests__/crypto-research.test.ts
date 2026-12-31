import { describe, expect, it, vi } from "vitest";
import { normalizeHyperliquidPerpRow } from "@/services/market-data/crypto-derivatives";
import {
	fetchMissingCryptoMeta,
	isEligibleCryptoSymbol,
} from "@/services/market-data/crypto-universe";
import type { CryptoDailyBar } from "../types";
import {
	evaluateCryptoResearch,
	replayCryptoSignals,
	resolveCryptoEntryZone,
	summarizeCryptoReplay,
} from "../utils/crypto-research";
import { roundCryptoPrice } from "../utils/formatters";
import {
	CRYPTO_SPOT_FEES,
	evaluateCryptoExitAlerts,
	evaluateCryptoPortfolioGuardrails,
	hasRecentStopLossCooldown,
	netCryptoTradeRisk,
	sizeCryptoPositionByRisk,
} from "../utils/crypto-risk";
import { resolveCryptoAnalystVerdict } from "../utils/crypto-verdict";

function makeSyntheticBars(
	count: number,
	opts: {
		startPrice?: number;
		dailyDrift?: number;
		baseVolumeUsd?: number;
		lastOverride?: Partial<CryptoDailyBar>;
		customMutator?: (bars: CryptoDailyBar[]) => void;
	} = {},
): CryptoDailyBar[] {
	const {
		startPrice = 100,
		dailyDrift = 0.0025,
		baseVolumeUsd = 30_000_000,
	} = opts;
	const bars: CryptoDailyBar[] = [];
	let px = startPrice;
	const startMs = Date.UTC(2026, 0, 1);

	for (let i = 0; i < count; i++) {
		px = px * (1 + dailyDrift);
		const session = new Date(startMs + i * 86_400_000)
			.toISOString()
			.slice(0, 10);
		// Tighten volatility over time so ATR14 < ATR50
		const swingWidth = i > count - 25 ? px * 0.014 : px * 0.032;
		const low = Number((px - swingWidth * 0.6).toFixed(4));
		const high = Number((px + swingWidth * 0.4).toFixed(4));
		const open = Number((px - swingWidth * 0.2).toFixed(4));
		const close = Number(px.toFixed(4));
		const vol = i > count - 12 ? baseVolumeUsd * 0.78 : baseVolumeUsd;
		const takerBuy = vol * 0.53;

		bars.push({
			session,
			open,
			high,
			low,
			close,
			volumeBase: vol / close,
			quoteVolumeUsd: vol,
			tradesCount: 45_000,
			takerBuyQuoteUsd: takerBuy,
			takerBuySharePct: 53,
			netTakerDeltaUsd: takerBuy - (vol - takerBuy),
		});
	}

	opts.customMutator?.(bars);
	if (opts.lastOverride && bars.length > 0) {
		bars[bars.length - 1] = {
			...bars[bars.length - 1],
			...opts.lastOverride,
		};
	}
	return bars;
}

describe("Crypto Universe & Derivatives Normalizers", () => {
	it("excludes stablecoins and wrapped/staked pegs from the spot swing universe", () => {
		expect(isEligibleCryptoSymbol("BTC")).toBe(true);
		expect(isEligibleCryptoSymbol("SOL")).toBe(true);
		expect(isEligibleCryptoSymbol("AAVE")).toBe(true);

		expect(isEligibleCryptoSymbol("USDT")).toBe(false);
		expect(isEligibleCryptoSymbol("USDC")).toBe(false);
		expect(isEligibleCryptoSymbol("FDUSD")).toBe(false);
		expect(isEligibleCryptoSymbol("RLUSD")).toBe(false);
		expect(isEligibleCryptoSymbol("WBTC")).toBe(false);
		expect(isEligibleCryptoSymbol("STETH")).toBe(false);
		expect(isEligibleCryptoSymbol("WSTETH")).toBe(false);
	});

	it("normalizes Hyperliquid 1h funding to 8h percentage and base OI to USD", () => {
		const row = normalizeHyperliquidPerpRow("BTC", {
			funding: "0.0000125", // 0.00125% per 1h -> 0.01% per 8h
			openInterest: "1000",
			markPx: "95000",
			oraclePx: "94950",
			premium: "0.000526",
		});

		expect(row).toEqual({
			symbol: "BTC",
			fundingRate8hPct: 0.01,
			openInterestUsd: 95_000_000,
			markOracleBasisPct: 0.0526,
			provider: "Hyperliquid",
		});
	});

	it("backfills CoinGecko MCap/FDV metadata for out-of-Top-200 volume symbols", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({
				ok: true,
				json: async () => [
					{
						symbol: "red",
						name: "RedStone",
						market_cap: 80_000_000,
						fully_diluted_valuation: 160_000_000,
						market_cap_rank: 268,
					},
					{
						symbol: "banana",
						name: "Banana Gun",
						market_cap: 18_000_000,
						fully_diluted_valuation: 36_000_000,
						market_cap_rank: 764,
					},
				],
			})),
		);
		try {
			const meta = await fetchMissingCryptoMeta(["RED", "BANANA"], true);
			expect(meta.get("RED")?.mcapToFdvRatio).toBe(0.5);
			expect(meta.get("RED")?.marketCapRank).toBe(268);
			expect(meta.get("BANANA")?.mcapToFdvRatio).toBe(0.5);
			expect(meta.get("BANANA")?.name).toBe("Banana Gun");
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

describe("Crypto Spot Friction & Compass Risk Sizing", () => {
	it("deducts 0.30% round-trip spot friction when computing Net R:R", () => {
		const gross2R = netCryptoTradeRisk({
			entry: 100,
			stop: 95, // 5% gross stop
			target: 110, // 10% gross target -> < 2.0R net after 0.30% friction
		});
		expect(gross2R.netRr).toBeLessThan(2.0);
		expect(gross2R.netRr).toBeGreaterThan(1.8);

		const cleanSetup = netCryptoTradeRisk({
			entry: 100,
			stop: 95,
			target: 112,
		});
		expect(cleanSetup.netRr).toBeGreaterThanOrEqual(2.0);
	});

	it("sizes fractional crypto units by risk budget and respects max exposure cap", () => {
		const sized = sizeCryptoPositionByRisk({
			accountEquityUsd: 10_000,
			riskPerTradePct: 1.0, // $100 risk budget
			maxExposurePct: 25, // $2,500 max notional cap
			entryPrice: 50_000,
			stopPrice: 47_000, // ~6.3% net risk -> ~$1,587 notional (< $2,500 cap)
		});
		expect(sized.cappedByExposure).toBe(false);
		expect(sized.riskUsd).toBeCloseTo(100, 0);
		expect(sized.quantityUnits).toBeGreaterThan(0.03);

		// Tight stop triggers 25% portfolio exposure ceiling
		const capped = sizeCryptoPositionByRisk({
			accountEquityUsd: 10_000,
			riskPerTradePct: 2.0, // $200 risk on 1% stop would be $20k notional -> capped to $2,500
			maxExposurePct: 25,
			entryPrice: 50_000,
			stopPrice: 49_500,
		});
		expect(capped.cappedByExposure).toBe(true);
		expect(capped.notionalUsd).toBe(2500);
		expect(capped.quantityUnits).toBe(0.05);
	});
});

describe("Dual-Playbook Veteran Crypto Research Engine", () => {
	it("confirms Playbook A (VCP Breakout) when Stage-2 trend, ALT/BTC RS, 1.5x+ RVOL, and top-40% close align", () => {
		const btcBars = makeSyntheticBars(220, {
			startPrice: 60_000,
			dailyDrift: 0.001,
		});
		const solBars = makeSyntheticBars(220, {
			startPrice: 120,
			dailyDrift: 0.0025,
			customMutator: (bars) => {
				// Flatten prior 20 bars in tight VCP coil below pivot 210, then break out on final bar
				for (let i = bars.length - 21; i < bars.length - 1; i++) {
					bars[i].high = 210;
					bars[i].close = 208;
					bars[i].open = 207;
					bars[i].low = 206.5;
				}
				const last = bars[bars.length - 1];
				last.open = 208;
				last.low = 207.5;
				last.high = 214;
				last.close = 213.2; // > 210 pivot, closeRangePct ~87%
				last.quoteVolumeUsd = 75_000_000; // 2.5x RVOL
				last.takerBuySharePct = 55;
			},
		});

		const res = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars: solBars,
			btcBars,
			vwap24h: 211,
			perp: {
				symbol: "SOL",
				fundingRate8hPct: 0.008,
				openInterestUsd: 800_000_000,
				markOracleBasisPct: 0.01,
				provider: "Hyperliquid",
			},
			tokenomics: {
				symbol: "SOL",
				name: "Solana",
				category: "Layer 1",
				marketCapUsd: 95_000_000_000,
				fdvUsd: 115_000_000_000,
				mcapToFdvRatio: 0.826,
				marketCapRank: 5,
			},
		});

		expect(res.state).toBe("confirmed");
		expect(res.playbook).toBe("vcp_breakout");
		expect(res.pillars.total).toBeGreaterThanOrEqual(75);
		expect(res.stop).toBeLessThan(res.close);
		expect(res.target).toBeGreaterThan(res.close);
	});

	it("rejects upper-wick fakeouts when daily close falls in the lower range", () => {
		const btcBars = makeSyntheticBars(220, { dailyDrift: 0.001 });
		const wickBars = makeSyntheticBars(220, {
			dailyDrift: 0.0025,
			customMutator: (bars) => {
				for (let i = bars.length - 21; i < bars.length - 1; i++) {
					bars[i].high = 210;
					bars[i].close = 206;
					bars[i].low = 202;
				}
				const last = bars[bars.length - 1];
				last.open = 209;
				last.low = 208;
				last.high = 220;
				last.close = 211; // Above 210 pivot, but closeRangePct = (211-208)/(220-208) = 25% (< 60%)
				last.quoteVolumeUsd = 80_000_000;
			},
		});

		const res = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars: wickBars,
			btcBars,
		});

		expect(res.state).not.toBe("confirmed");
		expect(res.criteria.candleCloseStrength).toBe("fail");
	});

	it("confirms Playbook B (Support Reclaim / Failed Breakdown) on sweep + spot absorption + neutral/negative funding", () => {
		const btcBars = makeSyntheticBars(220, { dailyDrift: 0.001 });
		const reclaimBars = makeSyntheticBars(220, {
			startPrice: 100,
			dailyDrift: 0.0015,
			customMutator: (bars) => {
				// Establish horizontal support floor at 135 across bars [-35, -4] with a 152 ceiling high
				for (let i = bars.length - 35; i < bars.length - 4; i++) {
					bars[i].low = 135;
					bars[i].open = 137;
					bars[i].close = 138;
					bars[i].high = i === bars.length - 15 ? 152 : 141;
				}
				// Sweep below 135 two days ago (low 133.2)
				bars[bars.length - 3].low = 133.2;
				bars[bars.length - 3].close = 134.5;
				bars[bars.length - 2].low = 134.0;
				bars[bars.length - 2].close = 134.8;

				// Decisive reclaim today above 135 and VWAP, with strong spot taker buy
				const last = bars[bars.length - 1];
				last.open = 134.6;
				last.low = 134.4;
				last.high = 137.2;
				last.close = 136.8;
				last.takerBuySharePct = 54.5;
			},
		});

		const res = evaluateCryptoResearch({
			symbol: "AAVE",
			category: "DeFi",
			bars: reclaimBars,
			btcBars,
			vwap24h: 135.8,
			perp: {
				symbol: "AAVE",
				fundingRate8hPct: -0.008, // Short squeeze fuel
				openInterestUsd: 180_000_000,
				markOracleBasisPct: -0.04,
				provider: "Hyperliquid",
			},
		});

		expect(res.state).toBe("confirmed");
		expect(res.playbook).toBe("support_reclaim");
		expect(res.stop).toBeLessThan(133.2);
		expect(res.target).toBeGreaterThanOrEqual(148);
	});

	it("vetoes Perp-Led Leverage Traps when 8h funding > +0.045% and spot taker buy < 49%", () => {
		const bars = makeSyntheticBars(220, {
			lastOverride: { takerBuySharePct: 46.5, quoteVolumeUsd: 90_000_000 },
		});

		const res = evaluateCryptoResearch({
			symbol: "DOGE",
			category: "Meme",
			bars,
			perp: {
				symbol: "DOGE",
				fundingRate8hPct: 0.062,
				openInterestUsd: 1_200_000_000,
				markOracleBasisPct: 0.12,
				provider: "Hyperliquid",
			},
		});

		expect(res.state).toBe("vetoed");
		expect(res.reason).toContain("Perp-led leverage trap");

		const verdict = resolveCryptoAnalystVerdict({
			asset: {
				symbol: "DOGE",
				pair: "DOGEUSDT",
				name: "Dogecoin",
				category: "Meme",
				price: res.close,
				open24h: res.close,
				high24h: res.close * 1.02,
				low24h: res.close * 0.98,
				change24hPct: 1.5,
				vwap24h: res.close,
				closeToVwapPct: 0,
				quoteVolume24hUsd: 90_000_000,
				tradesCount24h: 100_000,
				avgTradeUsd24h: 900,
				bidPrice: res.close,
				bidQty: 1000,
				askPrice: res.close,
				askQty: 1000,
				bidAskImbalancePct: 50,
				spreadBps: 1,
				spotTakerBuy24hPct: 46.5,
				spotNetDelta5dUsd: -5_000_000,
				rvol30d: 2.1,
				return30dPct: 12,
				rsVsBtc30dPct: 4,
				fundingRate8hPct: 0.062,
				openInterestUsd: 1_200_000_000,
				markOracleBasisPct: 0.12,
				perpProvider: "Hyperliquid",
				marketCapUsd: 20_000_000_000,
				fdvUsd: 20_000_000_000,
				mcapToFdvRatio: 1,
				marketCapRank: 8,
				hasDilutionOverhang: false,
				hasLeverageTrap: true,
				setupState: res.state,
				playbook: null,
				qualityScore: res.pillars.total,
				history10d: [],
			},
			research: res,
		});

		expect(verdict.posture).toBe("no_entry");
		expect(verdict.badgeLabel).toBe("Vetoed / Trap Risk");
	});

	it("summarizes forward replay signals cleanly", () => {
		const btcBars = makeSyntheticBars(130, { dailyDrift: 0.001 });
		const outcomes = replayCryptoSignals(
			"BTC",
			"Store of Value",
			btcBars,
			btcBars,
			14,
		);
		const summary = summarizeCryptoReplay(outcomes, 14);
		expect(summary.windowDays).toBe(14);
		expect(summary.totalSignals).toBeGreaterThanOrEqual(0);
	});

	it("returns zero size when maxExposurePct is 0 and trims Hyperliquid k-prefix symbols", () => {
		const zeroCap = sizeCryptoPositionByRisk({
			accountEquityUsd: 10_000,
			riskPerTradePct: 1.0,
			maxExposurePct: 0,
			entryPrice: 100,
			stopPrice: 95,
		});
		expect(zeroCap.quantityUnits).toBe(0);
		expect(zeroCap.notionalUsd).toBe(0);

		const pepe = normalizeHyperliquidPerpRow(" kPEPE ", {
			funding: "0.00001",
			openInterest: "1000",
			markPx: "0.01",
			oraclePx: "0.01",
			premium: "0",
		});
		expect(pepe?.symbol).toBe("PEPE");
	});

	it("targets nearest confirmed swing resistance instead of 180D peak and vetoes perp basis overheat", () => {
		const btcBars = makeSyntheticBars(220, { dailyDrift: 0.001 });
		const resistanceBars = makeSyntheticBars(220, {
			startPrice: 120,
			dailyDrift: 0.0025,
			customMutator: (bars) => {
				// Distant 180D spike at 260 (within 28% nearCycleHigh) and closer supply shelf pivot at 235
				bars[bars.length - 120].high = 260;
				bars[bars.length - 60].high = 235;
				for (let i = bars.length - 21; i < bars.length - 1; i++) {
					bars[i].high = 210;
					bars[i].close = 208;
					bars[i].open = 207;
					bars[i].low = 206.5;
				}
				const last = bars[bars.length - 1];
				last.open = 208;
				last.low = 207.5;
				last.high = 214;
				last.close = 213.2;
				last.quoteVolumeUsd = 75_000_000;
				last.takerBuySharePct = 55;
			},
		});

		const res = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars: resistanceBars,
			btcBars,
			vwap24h: 211,
		});
		expect(res.target).toBe(235);
		expect(res.isBlueSky).toBe(false);

		const overheated = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars: resistanceBars,
			btcBars,
			vwap24h: 211,
			perp: {
				symbol: "SOL",
				fundingRate8hPct: 0.01,
				openInterestUsd: 500_000_000,
				markOracleBasisPct: 0.72,
				provider: "Hyperliquid",
			},
		});
		expect(overheated.state).toBe("vetoed");
		expect(overheated.reason).toContain("basis overheat");
	});

	it("preserves sub-penny precision and computes support_reclaim entry zones", () => {
		const subPennyStop = roundCryptoPrice(0.0000185 * 0.94);
		expect(subPennyStop).toBeGreaterThan(0);
		expect(subPennyStop).toBeLessThan(0.0000185);

		const zone = resolveCryptoEntryZone({
			playbook: "support_reclaim",
			pivot: 100,
			close: 104,
			atr14: 2,
		});
		expect(zone.entryLow).toBe(100.2);
		expect(zone.entryHigh).toBe(104);
	});

	it("pace-adjusts intraday UTC RVOL, demotes early UTC triggers, catches close+2% resistance, and blocks <150D stage2Trend", () => {
		const btcBars = makeSyntheticBars(220, { dailyDrift: 0.001 });
		const bars = makeSyntheticBars(220, {
			startPrice: 120,
			dailyDrift: 0.0025,
			customMutator: (list) => {
				// Overhead swing resistance only +1.8% above breakout close (~217)
				list[list.length - 55].high = 217;
				for (let i = list.length - 21; i < list.length - 1; i++) {
					list[i].high = 210;
					list[i].close = 208;
					list[i].open = 207;
					list[i].low = 206.5;
				}
				const last = list[list.length - 1];
				last.open = 208;
				last.low = 207.5;
				last.high = 214;
				last.close = 213.2;
				// 6h into UTC day with 15M quote vol -> projected 24h vol = 60M (2.0x median)
				last.quoteVolumeUsd = 15_000_000;
				last.takerBuySharePct = 55;
			},
		});
		const lastSession = bars[bars.length - 1].session;
		const sixHoursIntoUtcDay = `${lastSession}T06:00:00Z`;
		const intradayRes = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars,
			btcBars,
			vwap24h: 211,
			retrievedAt: sixHoursIntoUtcDay,
		});
		expect(intradayRes.isIntradaySession).toBe(true);
		expect(intradayRes.rvol30d).toBeGreaterThanOrEqual(1.8);
		expect(intradayRes.state).toBe("developing");
		expect(intradayRes.isIntradayTrigger).toBe(true);

		const lateSession = `${lastSession}T21:00:00Z`;
		bars[bars.length - 1].quoteVolumeUsd = 60_000_000;
		const nearRes = evaluateCryptoResearch({
			symbol: "SOL",
			category: "Layer 1",
			bars,
			btcBars,
			vwap24h: 211,
			retrievedAt: lateSession,
		});
		expect(nearRes.target).toBe(217);
		expect(nearRes.isBlueSky).toBe(false);
		expect(nearRes.state).toBe("no_setup");

		const shortBars = makeSyntheticBars(80, { dailyDrift: 0.002 });
		const shortRes = evaluateCryptoResearch({
			symbol: "NEW",
			category: "DeFi",
			bars: shortBars,
			btcBars,
		});
		expect(shortRes.criteria.stage2Trend).toBe("fail");
	});

	it("tracks portfolio heat (6% max) and category cluster (30% max) guardrails", () => {
		const res = evaluateCryptoPortfolioGuardrails({
			picks: [
				{
					id: "1",
					symbol: "SOL",
					pair: "SOLUSDT",
					coinName: "Solana",
					category: "Layer 1",
					status: "active",
					playbook: "VCP Breakout",
					buyPrice: 200,
					quantityUnits: 12,
					notionalUsd: 2400,
					stopLossPrice: 170,
					targetPrice: 260,
					entryDate: "2026-12-20T00:00:00Z",
					highWatermark: 205,
					lowWatermark: 198,
				},
			],
			accountEquityUsd: 10_000,
			candidateNotionalUsd: 1500,
			candidateRiskUsd: 300,
			candidateCategory: "Layer 1",
		});
		expect(res.openHeatPct).toBeGreaterThan(3);
		expect(res.projectedHeatPct).toBeGreaterThan(6);
		expect(res.heatExceeded).toBe(true);
		expect(res.projectedCategoryPct).toBe(39);
		expect(res.categoryExceeded).toBe(true);
		expect(CRYPTO_SPOT_FEES.roundTripPct).toBe(0.003);
	});

	it("models spread-aware slippage, vol-target cap, unstopped fallback heat, kNEIRO normalization, and exit alerts", () => {
		const kNeiro = normalizeHyperliquidPerpRow("kNEIRO", {
			funding: "0.00001",
			openInterest: "1000000",
			markPx: "0.001",
			oraclePx: "0.001",
			premium: "0.0001",
		});
		expect(kNeiro?.symbol).toBe("NEIRO");

		const tight = netCryptoTradeRisk({ entry: 100, stop: 95, target: 112 });
		const wide = netCryptoTradeRisk({
			entry: 100,
			stop: 95,
			target: 112,
			spreadBps: 40,
		});
		expect(wide.netRr!).toBeLessThan(tight.netRr!);

		const volSized = sizeCryptoPositionByRisk({
			accountEquityUsd: 10_000,
			riskPerTradePct: 2.0,
			maxExposurePct: 25,
			entryPrice: 100,
			stopPrice: 97,
			assetAnnualVolPct: 120,
			targetAnnualVolPct: 45,
		});
		expect(volSized.cappedByExposure).toBe(true);
		expect(volSized.notionalUsd).toBeLessThanOrEqual(938);

		const portfolioNoCand = evaluateCryptoPortfolioGuardrails({
			picks: [
				{
					id: "u1",
					symbol: "SUI",
					pair: "SUIUSDT",
					coinName: "Sui",
					category: "Layer 1",
					status: "active",
					playbook: "VCP Breakout",
					buyPrice: 4,
					quantityUnits: 1000,
					notionalUsd: 4000,
					entryDate: "2026-12-01T00:00:00Z",
					highWatermark: 4.5,
					lowWatermark: 3.9,
				},
			],
			accountEquityUsd: 10_000,
		});
		expect(portfolioNoCand.openHeatPct).toBe(4.8);
		expect(portfolioNoCand.peakCategory).toBe("Layer 1");
		expect(portfolioNoCand.categoryExposurePct).toBe(40);
		expect(portfolioNoCand.categoryExceeded).toBe(true);

		const alerts = evaluateCryptoExitAlerts({
			pick: {
				id: "t1",
				symbol: "SOL",
				pair: "SOLUSDT",
				coinName: "Solana",
				category: "Layer 1",
				status: "active",
				playbook: "VCP Breakout",
				buyPrice: 100,
				quantityUnits: 5,
				notionalUsd: 500,
				entryDate: "2026-12-01T00:00:00Z",
				highWatermark: 115,
				lowWatermark: 98,
				currentPrice: 101,
				unrealizedPnlUsd: 3.5,
				unrealizedPnlPct: 0.7,
				alertStatus: "normal",
			},
			atr14: 4,
			regimeState: "stress",
			nowMs: Date.parse("2026-12-20T00:00:00Z"),
		});
		expect(alerts).toContain("regime_exit");
		expect(alerts).toContain("time_stop");
		expect(alerts).toContain("chandelier_trail");

		expect(
			hasRecentStopLossCooldown(
				[
					{
						id: "c1",
						symbol: "SOL",
						pair: "SOLUSDT",
						coinName: "Solana",
						category: "Layer 1",
						status: "closed",
						playbook: "VCP Breakout",
						buyPrice: 100,
						quantityUnits: 5,
						notionalUsd: 500,
						entryDate: "2026-12-10T00:00:00Z",
						closedDate: "2026-12-18T00:00:00Z",
						exitReason: "Stop Loss",
						highWatermark: 101,
						lowWatermark: 95,
					},
				],
				"SOL",
				5,
				Date.parse("2026-12-20T00:00:00Z"),
			),
		).toBe(true);

		const smallSample = summarizeCryptoReplay([
			{
				symbol: "SOL",
				playbook: "vcp_breakout",
				entrySession: "2026-12-10",
				entryPrice: 100,
				stopPrice: 95,
				targetPrice: 115,
				exitOutcome: "stop",
				netR: -1,
				mfeR: 0.2,
				maeR: -1,
				observedDays: 4,
			},
		]);
		expect(smallSample.insufficientSample).toBe(true);
		expect(smallSample.throttleMultiplier).toBe(1);
	});
});
