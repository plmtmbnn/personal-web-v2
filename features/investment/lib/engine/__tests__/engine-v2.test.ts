import { describe, it, expect, vi } from "vitest";
import { getIdxPosture } from "../../idx-posture";
import { deriveAlerts } from "../alerts";
import { computeCompass } from "../index";
import { DEFAULT_THRESHOLDS } from "../../../config/thresholds";
import { derivePermissions } from "../permissions";
import { enforceEvidence } from "../evidence";
import type { InvestmentCompassData } from "../../../types";

function createMockData(
	overrides: Partial<InvestmentCompassData> = {},
): InvestmentCompassData {
	return {
		sentiment: {
			traditional: {
				fear_and_greed: {
					score: 55,
					rating: "neutral",
					timestamp: new Date().toISOString(),
					previous_close: 54,
					previous_1_week: 50,
					previous_1_month: 45,
					previous_1_year: 40,
				},
				fear_and_greed_historical: {
					timestamp: 0,
					score: 55,
					rating: "neutral",
					data: [],
				},
				market_momentum_sp500: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				market_momentum_sp125: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				stock_price_strength: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				stock_price_breadth: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				put_call_options: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				market_volatility_vix: {
					timestamp: 0,
					score: 60,
					rating: "neutral",
					data: [],
				},
				market_volatility_vix_50: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				junk_bond_demand: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
				safe_haven_demand: {
					timestamp: 0,
					score: 50,
					rating: "neutral",
					data: [],
				},
			},
			crypto: {
				name: "Fear and Greed",
				data: [
					{
						value: "55",
						value_classification: "Neutral",
						timestamp: "1700000000",
					},
				],
			},
		},
		markets: {
			quotes: {
				JKSE: {
					symbol: "^JKSE",
					name: "IHSG",
					last: 7500,
					change: 15,
					changePct: 0.2,
					open: null,
					high: 7520,
					low: 7480,
					previousClose: 7485,
					high52w: 7800,
					low52w: 6800,
					currency: "IDR",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
				USDIDR: {
					symbol: "IDR=X",
					name: "USD/IDR",
					last: 15600,
					change: -20,
					changePct: -0.13,
					open: null,
					high: 15650,
					low: 15580,
					previousClose: 15620,
					high52w: 16500,
					low52w: 15200,
					currency: "IDR",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
				BTC: {
					symbol: "BTC-USD",
					name: "Bitcoin",
					last: 68000,
					change: 500,
					changePct: 0.74,
					open: null,
					high: 68500,
					low: 67200,
					previousClose: 67500,
					high52w: 74000,
					low52w: 40000,
					currency: "USD",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
				DXY: {
					symbol: "DX-Y.NYB",
					name: "US Dollar Index",
					last: 101.2,
					change: -0.1,
					changePct: -0.1,
					open: null,
					high: 101.5,
					low: 101.0,
					previousClose: 101.3,
					high52w: 106.0,
					low52w: 99.5,
					currency: "USD",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
				VIX: {
					symbol: "^VIX",
					name: "VIX",
					last: 15.2,
					change: -0.4,
					changePct: -2.5,
					open: null,
					high: 16.0,
					low: 15.0,
					previousClose: 15.6,
					high52w: 38.0,
					low52w: 12.0,
					currency: "USD",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
			},
			cryptoGlobal: {
				totalMarketCapUsd: 2500000000000,
				totalVolumeUsd: 85000000000,
				marketCapChange24hPct: 1.2,
				btcDominance: 52.5,
				ethDominance: 16.0,
				updatedAt: 1700000000,
			},
			macro: {
				FEDFUNDS: {
					id: "FEDFUNDS",
					name: "Fed Funds Rate",
					frequency: "Monthly",
					units: "Percent",
					data: [{ date: "2026-09-01", value: 4.25 }],
				},
				BAMLH0A0HYM2: {
					id: "BAMLH0A0HYM2",
					name: "HY OAS Spread",
					frequency: "Daily",
					units: "Percent",
					data: [{ date: "2026-10-02", value: 3.4 }],
				},
				DGS10: {
					id: "DGS10",
					name: "10Y Yield",
					frequency: "Daily",
					units: "Percent",
					data: [{ date: "2026-10-02", value: 3.85 }],
				},
				M2SL: {
					id: "M2SL",
					name: "M2 Money Supply",
					frequency: "Monthly",
					units: "Percent Change from Year Ago",
					data: [{ date: "2026-09-01", value: 4.8 }],
				},
				CPIAUCSL: {
					id: "CPIAUCSL",
					name: "Consumer Price Index",
					frequency: "Monthly",
					units: "Percent Change from Year Ago",
					data: [{ date: "2026-09-01", value: 2.3 }],
				},
				PCEPILFE: {
					id: "PCEPILFE",
					name: "Core PCE Price Index",
					frequency: "Monthly",
					units: "Percent Change from Year Ago",
					data: [{ date: "2026-09-01", value: 2.1 }],
				},
				BI_POLICY_RATE: {
					id: "BI_POLICY_RATE",
					name: "Bank Indonesia Policy Rate",
					frequency: "Monthly",
					units: "Percent",
					data: [
						{ date: "2026-08-01", value: 6.0 },
						{ date: "2026-09-01", value: 5.75 },
					],
				},
			},
			history: {
				"^JKSE": {
					symbol: "^JKSE",
					interval: "1d",
					points: Array.from({ length: 220 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 7000 + i * 2.5,
					})),
				},
				"BTC-USD": {
					symbol: "BTC-USD",
					interval: "1d",
					points: Array.from({ length: 220 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 55000 + i * 60,
					})),
				},
				"IDR=X": {
					symbol: "IDR=X",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 15700 - i * 2,
					})),
				},
			},
			cryptoFlows: {
				totalStablecoinSupplyUsd: 165000000000,
				stablecoin30dChangePct: 3.2,
				btcFundingRate8hPct: 0.008,
				btcOpenInterestUsd: 18000000000,
				updatedAt: 1700000000,
			},
			ihsgFlows: { streakDays: 3, netBuySell1dIdr: 500_000_000_000 },
		},
		sources: {
			cnn: { ok: true, label: "CNN" },
			cryptoFng: { ok: true, label: "Alternative.me" },
			quotes: { ok: true, label: "Quotes" },
			coingecko: { ok: true, label: "CoinGecko" },
			fred: { ok: true, label: "FRED" },
		},
		fetchedAt: "2026-10-04T12:00:00Z",
		...overrides,
	};
}

describe("Engine v2 computeCompass", () => {
	it("reserves breadth weight when bellwether history is missing", () => {
		const data = createMockData();
		const missing = computeCompass(data);
		for (const symbol of ["BBCA.JK", "ADRO.JK", "ICBP.JK", "ANTM.JK"])
			data.markets.history![symbol] = {
				...data.markets.history!["^JKSE"]!,
				symbol,
			};
		const full = computeCompass(data);
		expect(
			missing.regimes.ihsg.factors.find(
				(factor) => factor.key === "usdidr_trend",
			)?.weight,
		).toBe(
			full.regimes.ihsg.factors.find((factor) => factor.key === "usdidr_trend")
				?.weight,
		);
		expect(
			full.regimes.ihsg.coverage - missing.regimes.ihsg.coverage,
		).toBeCloseTo(0.05);
		expect(missing.regimes.ihsg.missingFactors).toContain("ihsg_breadth");
	});
	it("honors exact coverage boundaries without relaxing stress", () => {
		const full = computeCompass(createMockData()).regimes.global;
		for (const [coverage, expected] of [
			[0.49, "insufficient"],
			[0.5, "selective"],
			[0.699, "selective"],
			[0.7, "risk_on"],
		] as const) {
			const result = enforceEvidence(
				{ ...full, contextFlags: [], state: "risk_on", coverage },
				DEFAULT_THRESHOLDS,
			);
			expect(result.state).toBe(expected);
		}
		expect(
			enforceEvidence(
				{ ...full, contextFlags: [], state: "stress", coverage: 0.6 },
				DEFAULT_THRESHOLDS,
			).state,
		).toBe("stress");
	});
	it("caps IHSG when foreign flow disappears without inflating surviving weights", () => {
		const data = createMockData();
		const healthy = computeCompass(data);
		data.markets.ihsgFlows = null;
		const degraded = computeCompass(data);
		expect(degraded.regimes.ihsg.state).toBe("selective");
		expect(
			degraded.permissions.ihsg.mandate?.maxRiskPerTradePct,
		).toBeLessThanOrEqual(
			healthy.permissions.ihsg.mandate?.maxRiskPerTradePct ?? 0,
		);
		expect(degraded.regimes.ihsg.missingFactors).toContain("ihsg_foreign_flow");
		for (const factor of degraded.regimes.ihsg.factors)
			expect(factor.weight).toBe(
				healthy.regimes.ihsg.factors.find((item) => item.key === factor.key)
					?.weight,
			);
	});

	it("pauses a market when its 200-day trend history disappears", () => {
		const data = createMockData();
		data.markets.history!["BTC-USD"]!.points =
			data.markets.history!["BTC-USD"]!.points.slice(-100);
		const output = computeCompass(data);
		expect(output.regimes.crypto.state).toBe("insufficient");
		expect(output.permissions.crypto.mandate?.isTradingLocked).toBe(true);
		expect(output.permissions.altcoins.swing.status).not.toBe("allowed");
	});

	it("caps Crypto for missing stablecoin liquidity and preserves defensive restrictions", () => {
		const data = createMockData();
		data.markets.cryptoFlows!.stablecoin30dChangePct = null;
		const output = computeCompass(data);
		expect(output.regimes.crypto.state).toBe("selective");
		expect(output.regimes.crypto.missingFactors).toContain("stablecoin_supply");
		data.markets.quotes.BTC.last = 30000;
		const defensive = computeCompass(data);
		expect(["defensive", "stress", "selective"]).toContain(
			defensive.regimes.crypto.state,
		);
		expect(
			defensive.permissions.crypto.mandate?.maxRiskPerTradePct,
		).toBeLessThanOrEqual(
			output.permissions.crypto.mandate?.maxRiskPerTradePct ?? 0,
		);
	});

	it("propagates partial Global coverage into local carry-in and versions outputs", () => {
		const data = createMockData();
		const full = computeCompass(data);
		delete data.markets.macro.M2SL;
		const partial = computeCompass(data);
		const carry = partial.regimes.ihsg.factors.find(
			(factor) => factor.key === "global_liquidity_carry",
		)!;
		expect(partial.regimes.global.coverage).toBeCloseTo(
			full.regimes.global.coverage - 0.1,
		);
		expect(partial.regimes.ihsg.coverage).toBeCloseTo(
			full.regimes.ihsg.coverage - (carry.weight * 0.1) / 100,
		);
		expect(partial.modelVersion).toBe("4.1.0");
		expect(partial.evaluatedAt).toBe(data.fetchedAt);
	});

	it("marks Global insufficient when a core indicator is missing despite high coverage", () => {
		const data = createMockData();
		delete data.markets.macro.BAMLH0A0HYM2;
		const output = computeCompass(data);
		expect(output.regimes.global.coverage).toBeGreaterThan(0.7);
		expect(output.regimes.global.state).toBe("insufficient");
		expect(output.regimes.ihsg.state).not.toBe("risk_on");
	});
	it("evaluates healthy macro and uptrending assets as Risk-On", () => {
		const mockData = createMockData();
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		expect(output.regimes.global.state).toBe("risk_on");
		expect(output.regimes.ihsg.state).toBe("risk_on");
		expect(output.regimes.crypto.state).toBe("risk_on");

		// IHSG and Crypto should have active permissions
		expect(output.permissions.ihsg.swing.status).toBe("allowed");
		expect(output.permissions.crypto.swing.status).toBe("allowed");

		// Altcoin gate: passes because Crypto is risk_on, BTC > 200D MA, and BTC.D (52.5%) <= 54%
		expect(output.permissions.altcoins.swing.status).toBe("selective");
		expect(output.permissions.altcoins.maxExposure).toContain("3.0%");
	});

	it("strictly locks out altcoins when BTC dominance is above threshold", () => {
		const mockData = createMockData();
		mockData.markets.cryptoGlobal!.btcDominance = 60.5;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.permissions.altcoins.swing.status).toBe("not_allowed");
		expect(output.permissions.altcoins.swing.reason).toContain(
			"Dominance is high",
		);
	});

	it("caps permissions to defensive when global liquidity is in stress", () => {
		const mockData = createMockData();
		// High credit spread + soaring dollar + high VIX + contracting liquidity
		mockData.markets.macro.BAMLH0A0HYM2.data = [
			{ date: "2026-10-02", value: 6.2 },
		]; // Stress
		mockData.markets.macro.M2SL.data = [{ date: "2026-10-02", value: -2.5 }]; // Liquidity contraction
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-10-02", value: 4.2 }]; // Hot inflation
		mockData.markets.macro.DGS10.data = [{ date: "2026-10-02", value: 5.2 }]; // Yield stress
		mockData.markets.macro.FEDFUNDS.data = [{ date: "2026-10-02", value: 5.5 }]; // Peak restrictive
		mockData.markets.quotes.DXY.last = 106.5; // Severe headwind
		mockData.markets.quotes.VIX.last = 32.0; // Panic

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.regimes.global.state).toBe("stress");
		expect(output.permissions.globalStressActive).toBe(true);

		// Even if asset had a good MA, global stress caps risk
		expect(output.permissions.ihsg.swing.status).not.toBe("allowed");
		expect(output.permissions.crypto.swing.status).not.toBe("allowed");
	});

	it("triggers IHSG sell-off alert using JKSE quote key", () => {
		const mockData = createMockData();
		mockData.markets.quotes.JKSE.changePct = -1.85;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const ihsgAlert = output.alerts.find((a) => a.id === "ihsg-selloff");
		expect(ihsgAlert).toBeDefined();
		expect(ihsgAlert?.type).toBe("danger");
	});

	it("never allows lump-sum or aggressive DCA during stress state", () => {
		const mockData = createMockData();
		// Simulate capitulation: broken MAs and high drawdown, plus USD/IDR spike
		mockData.markets.quotes.JKSE.last = 5800; // Deep down
		mockData.markets.quotes.JKSE.high52w = 7800; // > 25% drawdown
		mockData.markets.quotes.USDIDR.last = 16800; // Rupiah stress
		mockData.markets.history!["^JKSE"]!.points = Array.from(
			{ length: 220 },
			() => ({ t: 0, c: 7500 }),
		); // Below 200D MA
		mockData.markets.history!["IDR=X"]!.points = Array.from(
			{ length: 60 },
			() => ({ t: 0, c: 15600 }),
		); // Rupiah weakening
		mockData.markets.macro.BAMLH0A0HYM2.data = [
			{ date: "2026-10-02", value: 6.5 },
		]; // Global stress
		mockData.markets.macro.M2SL.data = [{ date: "2026-10-02", value: -2.5 }]; // Liquidity contraction
		mockData.markets.macro.CPIAUCSL.data = [{ date: "2026-10-02", value: 4.2 }];
		mockData.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-08-01", value: 6.0 },
			{ date: "2026-09-01", value: 6.5 },
		]; // BI hiking rate
		mockData.markets.quotes.DXY.last = 106.5;
		mockData.markets.quotes.VIX.last = 35.0;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		// IHSG DCA must be paused / tranche plan only, NEVER "allowed" or "lump sum"
		expect(output.permissions.ihsg.dca.status).toBe("selective");
		expect(output.permissions.ihsg.mandate?.dcaPace).toBe("tranche_only");
		expect(output.permissions.ihsg.swing.status).toBe("not_allowed");
	});

	it("evaluates M2 expansion and cooling Core PCE as bullish factors in global liquidity", () => {
		const mockData = createMockData();
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const m2Factor = output.regimes.global.factors.find(
			(f) => f.key === "m2_growth",
		);
		const pceFactor = output.regimes.global.factors.find(
			(f) => f.key === "core_pce_yoy",
		);

		expect(m2Factor).toBeDefined();
		expect(m2Factor?.direction).toBe("bullish");
		expect(m2Factor?.weight).toBe(10);
		expect(m2Factor?.valueStr).toBe("+4.8%");

		expect(pceFactor).toBeDefined();
		expect(pceFactor?.direction).toBe("bullish");
		expect(pceFactor?.weight).toBe(15);
		expect(pceFactor?.valueStr).toBe("2.1%");
	});

	it("flags sticky inflation when US Core PCE exceeds thresholds", () => {
		const mockData = createMockData();
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-09-01", value: 3.2 }];

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const pceFactor = output.regimes.global.factors.find(
			(f) => f.key === "core_pce_yoy",
		);

		expect(pceFactor?.direction).toBe("bearish");
		expect(output.regimes.global.contextFlags).toContain(
			"Sticky Core PCE (3.2%)",
		);
	});

	it("evaluates Bank Indonesia rate cuts as bullish for IHSG", () => {
		const mockData = createMockData();
		// Mock cutting: 6.0% -> 5.75%
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const biFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "bi_rate",
		);
		expect(biFactor).toBeDefined();
		expect(biFactor?.direction).toBe("bullish");
		expect(biFactor?.weight).toBe(10);
		expect(biFactor?.note).toContain("cutting benchmark rate");
	});

	it("evaluates Bank Indonesia rate hikes and restrictive levels as bearish for IHSG", () => {
		const mockData = createMockData();
		// Mock hiking: 6.0% -> 6.25%
		mockData.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-08-01", value: 6.0 },
			{ date: "2026-09-01", value: 6.25 },
		];

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const biFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "bi_rate",
		);

		expect(biFactor?.direction).toBe("bearish");
		expect(biFactor?.note).toContain("hiking benchmark rate");
		expect(output.regimes.ihsg.contextFlags).toContain(
			"Restrictive BI Rate (6.25%)",
		);
	});

	it("evaluates US 10Y Real Yield as a primary factor in global liquidity", () => {
		const mockData = createMockData();
		// DGS10 = 3.85, PCEPILFE = 2.1 => Real Yield = 1.75%
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const realYieldFactor = output.regimes.global.factors.find(
			(f) => f.key === "us_real_yield",
		);
		expect(realYieldFactor).toBeDefined();
		expect(realYieldFactor?.weight).toBe(10);
		expect(realYieldFactor?.valueStr).toBe("1.75%");
		expect(realYieldFactor?.direction).toBe("neutral");
	});

	it("evaluates Foreign Institutional Flow streak as a primary factor in IHSG", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				ihsgFlows: {
					netBuySell1dIdr: 450000000000,
					netBuySell5dIdr: 1200000000000,
					streakDays: 4,
					asOf: "2026-10-04",
				},
			},
		});

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const flowFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "ihsg_foreign_flow",
		);

		expect(flowFactor).toBeDefined();
		expect(flowFactor?.weight).toBe(10);
		expect(flowFactor?.direction).toBe("bullish");
		expect(flowFactor?.valueStr).toContain("+4D Inflow");
		expect(output.regimes.ihsg.asymmetryZone?.type).toBe("accumulation");
	});

	it("evaluates the Bitcoin MVRV ratio and identifies its accumulation zone", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				cryptoOnChain: {
					mvrvZScore: 0.85,
					asOf: "2026-10-04",
				},
			},
		});

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const mvrvFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "crypto_mvrv",
		);

		expect(mvrvFactor).toBeDefined();
		expect(mvrvFactor?.direction).toBe("bullish");
		expect(mvrvFactor?.valueStr).toBe("0.85");
		expect(output.regimes.crypto.asymmetryZone?.type).toBe("accumulation");
		expect(output.regimes.crypto.asymmetryZone?.title).toContain(
			"Bitcoin MVRV: Accumulation Zone",
		);
	});

	it("triggers Cycle Distribution Alert when MVRV indicates market overheat", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				cryptoOnChain: {
					mvrvZScore: 3.45,
					asOf: "2026-10-04",
				},
			},
		});

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const mvrvFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "crypto_mvrv",
		);

		expect(mvrvFactor?.direction).toBe("bearish");
		expect(output.regimes.crypto.asymmetryZone?.type).toBe("distribution");
	});

	it("preserves missing Crypto macro weight in the coverage budget", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				macro: {}, // Clear macro so global regime is insufficient
				cryptoFlows: {
					...baseMock.markets.cryptoFlows,
					stablecoin30dChangePct: 2.1,
					btcFundingRate8hPct: 0.01,
				} as any,
				cryptoOnChain: {
					mvrvZScore: 1.8,
				} as any,
			},
		});

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		// Verify global regime is insufficient
		expect(output.regimes.global.state).toBe("insufficient");
		// Total weight of crypto factors must equal exactly 100
		const totalCryptoWeight = output.regimes.crypto.factors.reduce(
			(sum, f) => sum + f.weight,
			0,
		);
		expect(totalCryptoWeight).toBeLessThan(100);
		const healthy = computeCompass({
			...mockData,
			markets: { ...mockData.markets, macro: baseMock.markets.macro },
		});
		for (const factor of output.regimes.crypto.factors)
			expect(factor.weight).toBe(
				healthy.regimes.crypto.factors.find((item) => item.key === factor.key)
					?.weight,
			);
	});

	it("preserves missing IHSG macro weight in the coverage budget", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				macro: {
					BI_POLICY_RATE: {
						id: "BI_POLICY_RATE",
						name: "Bank Indonesia Policy Rate",
						frequency: "Monthly",
						units: "Percent",
						data: [{ date: "2026-09-01", value: 6.0 }],
					},
				},
				ihsgFlows: {
					streakDays: 3,
					netBuySell1dIdr: 500_000_000_000,
				},
			},
		});

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.regimes.global.state).toBe("insufficient");
		const totalIhsgWeight = output.regimes.ihsg.factors.reduce(
			(sum, f) => sum + f.weight,
			0,
		);
		expect(totalIhsgWeight).toBeLessThan(100);
		const healthy = computeCompass({
			...mockData,
			markets: { ...mockData.markets, macro: baseMock.markets.macro },
		});
		for (const factor of output.regimes.ihsg.factors)
			expect(factor.weight).toBe(
				healthy.regimes.ihsg.factors.find((item) => item.key === factor.key)
					?.weight,
			);
	});

	it("computes dualAxis separation for IHSG and Crypto (trend gate vs valuation pace)", () => {
		const mockData = createMockData();
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		// IHSG dualAxis
		expect(output.regimes.ihsg.dualAxis).toBeDefined();
		expect(output.regimes.ihsg.dualAxis?.trendState).toBeDefined();
		expect(output.regimes.ihsg.dualAxis?.valuationState).toBeDefined();
		expect(typeof output.regimes.ihsg.dualAxis?.trendScore).toBe("number");
		expect(typeof output.regimes.ihsg.dualAxis?.valuationScore).toBe("number");

		// Crypto dualAxis
		expect(output.regimes.crypto.dualAxis).toBeDefined();
		expect(output.regimes.crypto.dualAxis?.trendState).toBeDefined();
		expect(output.regimes.crypto.dualAxis?.valuationState).toBeDefined();
		expect(typeof output.regimes.crypto.dualAxis?.trendScore).toBe("number");
		expect(typeof output.regimes.crypto.dualAxis?.valuationScore).toBe(
			"number",
		);
	});

	it("aligns playbook script posture with effective downgraded state during global stress", () => {
		const mockData = createMockData();
		mockData.markets.macro.BAMLH0A0HYM2.data = [
			{ date: "2026-10-02", value: 6.2 },
		]; // Stress
		mockData.markets.macro.M2SL.data = [{ date: "2026-10-02", value: -2.5 }]; // Liquidity contraction
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-10-02", value: 4.2 }]; // Hot inflation
		mockData.markets.macro.DGS10.data = [{ date: "2026-10-02", value: 5.2 }]; // Yield stress
		mockData.markets.macro.FEDFUNDS.data = [{ date: "2026-10-02", value: 5.5 }]; // Peak restrictive
		mockData.markets.quotes.DXY.last = 106.5; // Severe headwind
		mockData.markets.quotes.VIX.last = 32.0; // Panic

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.regimes.global.state).toBe("stress");
		expect(output.permissions.globalStressActive).toBe(true);

		// Playbooks must be synchronized with effective states, NOT raw states
		expect(output.playbooks.ihsg.state).not.toBe("risk_on");
		expect(output.playbooks.crypto.state).not.toBe("risk_on");
		expect(output.permissions.ihsg.mandate?.isTradingLocked).toBe(
			output.playbooks.ihsg.state === "defensive" ||
				output.playbooks.ihsg.state === "stress",
		);
	});

	it("inverts ihsg_drawdown in dualAxis.valuationScore so deep drawdowns increase value attractiveness", () => {
		const nearHighData = createMockData();
		nearHighData.markets.quotes.JKSE.last = 7900;
		nearHighData.markets.quotes.JKSE.high52w = 8000; // -1.25% drawdown

		const deepDiscountData = createMockData();
		deepDiscountData.markets.quotes.JKSE.last = 6200;
		deepDiscountData.markets.quotes.JKSE.high52w = 8000; // -22.5% drawdown

		const nearHighOut = computeCompass(nearHighData, DEFAULT_THRESHOLDS);
		const deepDiscountOut = computeCompass(
			deepDiscountData,
			DEFAULT_THRESHOLDS,
		);

		const ddFactorDeep = deepDiscountOut.regimes.ihsg.factors.find(
			(f) => f.key === "ihsg_drawdown",
		);
		expect(ddFactorDeep?.score).toBe(15); // Bearish for trend/composite
		expect(
			deepDiscountOut.regimes.ihsg.dualAxis?.valuationScore,
		).toBeGreaterThan(nearHighOut.regimes.ihsg.dualAxis?.valuationScore ?? 0);
		expect(deepDiscountOut.regimes.ihsg.dualAxis?.valuationState).toBe(
			"accumulation",
		);
	});

	it("incorporates Indonesia CPI YoY and Real BI Policy Rate into bi_rate factor and contextFlags", () => {
		const mockData = createMockData();
		mockData.markets.macro.ID_CPI_YOY = {
			id: "ID_CPI_YOY",
			name: "Indonesia CPI YoY",
			frequency: "Monthly",
			units: "Percent",
			data: [{ date: "2026-09-01", value: 4.1 }], // Above BI 1.5%-3.5% corridor
		};

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const biFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "bi_rate",
		);
		expect(biFactor?.note).toContain("exceeds BI's 1.5%-3.5% target corridor");
		expect(output.regimes.ihsg.contextFlags).toContain(
			"Elevated Domestic CPI (4.10% > 3.5% Target)",
		);
	});

	it("prioritizes FRED DFII10 TIPS real yield in global liquidity scoring and triggers USD/JPY & Brent alerts", () => {
		const mockData = createMockData();
		mockData.markets.macro.DFII10 = {
			id: "DFII10",
			name: "10-Year TIPS Real Yield",
			frequency: "Daily",
			units: "Percent",
			data: [{ date: "2026-10-02", value: 0.35 }],
		};
		mockData.markets.quotes.USDJPY = {
			symbol: "USDJPY",
			name: "USD/JPY",
			last: 142.5,
			change: -2.1,
			changePct: -1.45,
			open: null,
			high: 144.8,
			low: 142.0,
			previousClose: 144.6,
			high52w: 160.0,
			low52w: 138.0,
			currency: "JPY",
			lastTime: "2026-10-04",
			marketStatus: null,
			source: "yahoo",
		};
		mockData.markets.quotes.OIL_BRENT = {
			symbol: "OIL_BRENT",
			name: "Brent Crude",
			last: 84.0,
			change: 2.6,
			changePct: 3.2,
			open: null,
			high: 84.5,
			low: 81.2,
			previousClose: 81.4,
			high52w: 92.0,
			low52w: 68.0,
			currency: "USD",
			lastTime: "2026-10-04",
			marketStatus: null,
			source: "yahoo",
		};

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const realYieldFactor = output.regimes.global.factors.find(
			(f) => f.key === "us_real_yield",
		);
		expect(realYieldFactor?.valueStr).toBe("0.35%");
		expect(realYieldFactor?.direction).toBe("bullish");
		expect(output.alerts.some((a) => a.id === "usdjpy-unwind")).toBe(true);
		expect(output.alerts.some((a) => a.id === "oil-surge")).toBe(true);
	});

	it("enriches Crypto factors with OKX Open Interest, implied MVRV dollar bands, and dynamic playbook keyLevels", () => {
		const mockData = createMockData();
		mockData.markets.quotes.ETH = {
			symbol: "ETH-USD",
			name: "Ethereum",
			last: 2650,
			change: 60,
			changePct: 2.3,
			open: null,
			high: 2680,
			low: 2580,
			previousClose: 2590,
			high52w: 4000,
			low52w: 2100,
			currency: "USD",
			lastTime: "2026-10-04",
			marketStatus: null,
			source: "yahoo",
		};
		mockData.markets.cryptoFlows = {
			totalStablecoinSupplyUsd: 172_000_000_000,
			stablecoin30dChangePct: 2.4,
			btcFundingRate8hPct: 0.008,
			btcOpenInterestUsd: 18_500_000_000,
			updatedAt: 1700000000,
		};
		mockData.markets.cryptoOnChain = {
			mvrvRatio: 1.6,
			mvrvZScore: 1.6,
			asOf: "2026-10-04",
		};

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const fundingFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "btc_funding",
		);
		const mvrvFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "crypto_mvrv",
		);

		expect(fundingFactor?.valueStr).toContain("$18.50B OI");
		expect(mvrvFactor?.note).toContain("Implied bands: 1.0x Floor");
		expect(
			output.regimes.crypto.contextFlags.some((c) => c.startsWith("ETH/BTC:")),
		).toBe(true);
		expect(output.playbooks.ihsg.liveSummary).toContain("Dual-Axis Stance:");
		expect(output.playbooks.crypto.keyLevels?.length).toBeGreaterThan(0);
	});
});

describe("Compass correction policy", () => {
	it.each([
		"risk_on",
		"selective",
		"defensive",
		"stress",
		"insufficient",
	] as const)("global stress blocks new swings for local %s", (state) => {
		const { regimes } = computeCompass(createMockData());
		const local = {
			...regimes.ihsg,
			state,
			dualAxis: {
				trendState: state,
				trendScore: 70,
				valuationState: "accumulation" as const,
				valuationScore: 90,
			},
		};
		const permissions = derivePermissions(
			{ ...regimes.global, state: "stress" },
			local,
			{ ...local, id: "crypto" },
			DEFAULT_THRESHOLDS,
			{ btcAbove200Ma: true, btcDominance: 50 },
		);
		for (const market of [
			permissions.ihsg,
			permissions.crypto,
			permissions.altcoins,
		]) {
			expect(market.swing.status).toBe("not_allowed");
			expect(market.mandate?.isTradingLocked).toBe(true);
			expect(market.mandate?.maxRiskPerTradePct).toBe(0);
		}
	});

	it("uses the trend gate when valuation and the composite are favorable", () => {
		const { regimes } = computeCompass(createMockData());
		const ihsg = {
			...regimes.ihsg,
			state: "risk_on" as const,
			dualAxis: {
				trendState: "defensive" as const,
				trendScore: 35,
				valuationState: "accumulation" as const,
				valuationScore: 90,
			},
		};
		const permissions = derivePermissions(
			regimes.global,
			ihsg,
			{ ...ihsg, id: "crypto" },
			DEFAULT_THRESHOLDS,
		);
		for (const market of [permissions.ihsg, permissions.crypto]) {
			expect(market.swing.status).toBe("not_allowed");
			expect(market.mandate?.state).toBe("defensive");
		}
	});

	it("keeps standalone VIX panic as a warning without an independent lock", () => {
		const data = createMockData();
		data.markets.quotes.VIX.last = DEFAULT_THRESHOLDS.vix.panic;
		data.markets.quotes.VIX.changePct = 25;
		const output = computeCompass(data);
		expect(output.regimes.global.state).not.toBe("stress");
		expect(output.permissions.ihsg.swing.status).toBe("allowed");
		expect(output.permissions.crypto.swing.status).toBe("allowed");
		expect(
			output.alerts.find((alert) => alert.id === "vix-panic")?.message,
		).toContain("Warning only");
	});

	it.each([
		[0.85, "accumulation"],
		[3.45, "distribution"],
		[undefined, "neutral"],
		[0, "neutral"],
		[Number.NaN, "neutral"],
	] as const)(
		"MVRV %s determines valuation independently of fear",
		(mvrvRatio, expected) => {
			const data = createMockData();
			data.markets.cryptoOnChain = { mvrvRatio, asOf: "2026-10-04" };
			data.sentiment.crypto!.data[0].value = "5";
			const fear = computeCompass(data);
			data.sentiment.crypto!.data[0].value = "95";
			const greed = computeCompass(data);
			expect(fear.regimes.crypto.dualAxis?.valuationState).toBe(expected);
			expect(greed.regimes.crypto.dualAxis?.valuationState).toBe(expected);
			expect(greed.regimes.crypto.dualAxis?.valuationScore).toBe(
				fear.regimes.crypto.dualAxis?.valuationScore,
			);
			if (expected === "neutral") {
				expect(fear.regimes.crypto.dualAxis?.valuationAvailable).toBe(false);
				expect(fear.regimes.crypto.asymmetryZone).toBeNull();
				expect(fear.permissions.crypto.dca.label).toBe(
					"Existing schedule only",
				);
				expect(fear.playbooks.crypto.liveSummary).toContain("UNAVAILABLE");
			} else if (expected === "distribution") {
				expect(fear.permissions.crypto.dca.status).toBe("paused");
				expect(fear.permissions.crypto.mandate?.dcaPace).toBe("paused");
				expect(fear.playbooks.crypto.tranchePlan).toBeUndefined();
			}
		},
	);

	it("replays one snapshot identically under different wall clocks", () => {
		vi.useFakeTimers();
		try {
			const data = createMockData({ fetchedAt: "2026-12-01T12:00:00Z" });
			vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
			const first = computeCompass(data);
			vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
			expect(computeCompass(data)).toEqual(first);
			expect(first.calendarVersion).toBe("2026-12-01");
			expect(
				first.upcomingEvents.filter((event) => event.market === "Crypto")
					.length,
			).toBeGreaterThan(1);
			expect(first.playbooks.ihsg.entryReason).toBe(
				first.permissions.ihsg.swing.reason,
			);
			expect(first.playbooks.ihsg.mandate).toEqual(
				first.permissions.ihsg.mandate,
			);
		} finally {
			vi.useRealTimers();
		}
	});
});

it("does not call a stale, undated or future VIX a verified panic", () => {
	const data = createMockData();
	data.markets.quotes.VIX.last = 40;
	for (const lastTime of [null, "invalid", "2026-09-01", "2026-10-05"]) {
		data.markets.quotes.VIX.lastTime = lastTime;
		expect(
			deriveAlerts(data, DEFAULT_THRESHOLDS).some(
				(alert) => alert.id === "vix-panic",
			),
		).toBe(false);
	}
});

it("exposes the final mandate and model through the IDX bridge", () => {
	const data = createMockData();
	data.engineOutput = computeCompass(data);
	const bridge = getIdxPosture(data)!;
	expect(bridge.modelVersion).toBe("4.1.0");
	expect(bridge.riskCapitalBase).toBe("allocated_trading_bucket");
	expect(bridge.tradingAllocationPct).toBe(15);
	expect(bridge.coreRiskPerTradePct).toBe(
		data.engineOutput.permissions.ihsg.coreRiskPerTradePct,
	);
	expect(bridge.permissions?.swing).toEqual(
		data.engineOutput.permissions.ihsg.swing,
	);
	expect(bridge.effectiveState).toBe(
		data.engineOutput.permissions.ihsg.mandate?.state,
	);
});

it("identifies unavailable historical calendar revisions and unknown future schedules", () => {
	expect(computeCompass(createMockData()).calendarNote).toContain(
		"historical schedule revision is unavailable",
	);
	expect(
		computeCompass(createMockData({ fetchedAt: "2028-06-01T12:00:00Z" }))
			.calendarNote,
	).toContain("No verified FOMC dates");
	expect(() =>
		computeCompass(createMockData({ fetchedAt: "invalid" })),
	).toThrow("Compass assessment time is invalid");
});
