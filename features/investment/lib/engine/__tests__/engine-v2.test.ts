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
				EIDO: {
					symbol: "EIDO",
					name: "MSCI Indonesia ETF",
					last: 23.5,
					change: 0.2,
					changePct: 0.85,
					open: null,
					high: 23.6,
					low: 23.2,
					previousClose: 23.3,
					high52w: 25.0,
					low52w: 20.0,
					currency: "USD",
					lastTime: "2026-10-04",
					marketStatus: null,
					source: "yahoo",
				},
				USDIDR: {
					symbol: "IDR=X",
					name: "USD/IDR",
					last: 15500,
					change: -20,
					changePct: -0.13,
					open: null,
					high: 15650,
					low: 15480,
					previousClose: 15520,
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
					last: 100.2,
					change: -0.1,
					changePct: -0.1,
					open: null,
					high: 100.5,
					low: 100.0,
					previousClose: 100.3,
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
					data: [{ date: "2026-09-01", value: 4.0 }],
				},
				BAMLH0A0HYM2: {
					id: "BAMLH0A0HYM2",
					name: "HY OAS Spread",
					frequency: "Daily",
					units: "Percent",
					data: Array.from({ length: 25 }, (_, i) => ({
						date: `2026-09-${String(i + 1).padStart(2, "0")}`,
						value: 3.4,
					})),
				},
				DGS10: {
					id: "DGS10",
					name: "10Y Yield",
					frequency: "Daily",
					units: "Percent",
					data: [{ date: "2026-10-02", value: 3.85 }],
				},
				DFII10: {
					id: "DFII10",
					name: "10Y TIPS Real Yield",
					frequency: "Daily",
					units: "Percent",
					data: Array.from({ length: 25 }, (_, i) => ({
						date: `2026-09-${String(i + 1).padStart(2, "0")}`,
						value: 0.9 - i * 0.01,
					})),
				},
				WALCL: {
					id: "WALCL",
					name: "Fed Total Assets",
					frequency: "Weekly",
					units: "Millions of Dollars",
					data: Array.from({ length: 16 }, (_, i) => ({
						date: new Date(Date.UTC(2026, 5, 1 + i * 7))
							.toISOString()
							.slice(0, 10),
						value: 7_000_000 + i * 25_000,
					})),
				},
				WTREGEN: {
					id: "WTREGEN",
					name: "Treasury General Account",
					frequency: "Weekly",
					units: "Millions of Dollars",
					data: Array.from({ length: 16 }, (_, i) => ({
						date: new Date(Date.UTC(2026, 5, 1 + i * 7))
							.toISOString()
							.slice(0, 10),
						value: 650_000,
					})),
				},
				RRPONTSYD: {
					id: "RRPONTSYD",
					name: "Overnight Reverse Repo",
					frequency: "Daily",
					units: "Billions of Dollars",
					data: Array.from({ length: 16 }, (_, i) => ({
						date: new Date(Date.UTC(2026, 5, 1 + i * 7))
							.toISOString()
							.slice(0, 10),
						value: 200 - i * 5,
					})),
				},
				NFCI: {
					id: "NFCI",
					name: "Chicago Fed NFCI",
					frequency: "Weekly",
					units: "Index",
					data: Array.from({ length: 6 }, (_, i) => ({
						date: new Date(Date.UTC(2026, 8, 1 + i * 7))
							.toISOString()
							.slice(0, 10),
						value: -0.35 - i * 0.02,
					})),
				},
				UNRATE: {
					id: "UNRATE",
					name: "Unemployment Rate",
					frequency: "Monthly",
					units: "Percent",
					data: Array.from({ length: 16 }, (_, i) => ({
						date: new Date(Date.UTC(2025, 5 + i, 1)).toISOString().slice(0, 10),
						value: 4.0,
					})),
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
						c: 7000 + i * 2.2,
					})),
				},
				EIDO: {
					symbol: "EIDO",
					interval: "1d",
					points: Array.from({ length: 220 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 20.5 + i * 0.013,
					})),
				},
				"DX-Y.NYB": {
					symbol: "DX-Y.NYB",
					interval: "1d",
					points: Array.from({ length: 220 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 104.5 - i * 0.02,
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
						c: 15750 - i * 4,
					})),
				},
				"BBCA.JK": {
					symbol: "BBCA.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 9000 + i * 20,
					})),
				},
				"BBRI.JK": {
					symbol: "BBRI.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 4500 + i * 10,
					})),
				},
				"BMRI.JK": {
					symbol: "BMRI.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 6200 + i * 15,
					})),
				},
				"BBNI.JK": {
					symbol: "BBNI.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 4900 + i * 12,
					})),
				},
				"PTBA.JK": {
					symbol: "PTBA.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 2600 + i * 8,
					})),
				},
				"ICBP.JK": {
					symbol: "ICBP.JK",
					interval: "1d",
					points: Array.from({ length: 60 }, (_, i) => ({
						t: 1700000000 + i * 86400,
						c: 10500 + i * 20,
					})),
				},
			},
			cryptoFlows: {
				totalStablecoinSupplyUsd: 165000000000,
				stablecoin30dChangePct: 3.2,
				btcFundingRate8hPct: 0.008,
				btcFundingRate7dAvg8hPct: 0.008,
				btcOpenInterestUsd: 18000000000,
				updatedAt: 1700000000,
			},
			ihsgFlows: {
				streakDays: 3,
				netBuySell1dIdr: 500_000_000_000,
				netBuySell5dIdr: 2_800_000_000_000,
				netBuySell10dIdr: 3_500_000_000_000,
				liquidAdvancersPct: 68,
			},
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
		const full = computeCompass(data);
		for (const symbol of [
			"BBCA.JK",
			"BBRI.JK",
			"BMRI.JK",
			"BBNI.JK",
			"PTBA.JK",
			"ICBP.JK",
		]) {
			delete data.markets.history![symbol];
		}
		delete data.markets.ihsgFlows!.liquidAdvancersPct;
		const missing = computeCompass(data);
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
		).toBeCloseTo(0.07);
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
		delete data.markets.macro.WALCL;
		const partial = computeCompass(data);
		const carry = partial.regimes.ihsg.factors.find(
			(factor) => factor.key === "global_liquidity_carry",
		)!;
		expect(partial.regimes.global.coverage).toBeCloseTo(
			full.regimes.global.coverage - 0.25,
		);
		expect(partial.regimes.ihsg.coverage).toBeCloseTo(
			full.regimes.ihsg.coverage - (carry.weight * 0.25) / 100,
		);
		expect(partial.modelVersion).toBe("6.0.0");
		expect(partial.evaluatedAt).toBe(data.fetchedAt);
		expect(partial.dailyBrief?.global).toBeDefined();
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

		// Altcoin gate: passes because Crypto is risk_on, BTC > 200D MA, and adj BTC.D <= 63%
		expect(output.permissions.altcoins.swing.status).toBe("selective");
		expect(output.permissions.altcoins.maxExposure).toContain("3.0%");
		expect(output.permissions.correlationWarning).toContain("15-20%");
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
		// High credit spread + draining net liquidity + tight NFCI + high real yield + soaring dollar + high VIX
		mockData.markets.macro.BAMLH0A0HYM2.data = [
			{ date: "2026-10-02", value: 6.2 },
		];
		mockData.markets.macro.WALCL.data = Array.from({ length: 16 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 5, 1 + i * 7)).toISOString().slice(0, 10),
			value: 7_500_000 - i * 40_000,
		}));
		mockData.markets.macro.NFCI.data = Array.from({ length: 6 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 8, 1 + i * 7)).toISOString().slice(0, 10),
			value: 0.4 + i * 0.05,
		}));
		mockData.markets.macro.DFII10.data = [{ date: "2026-10-02", value: 2.5 }];
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-10-02", value: 4.2 }];
		mockData.markets.macro.DGS10.data = [{ date: "2026-10-02", value: 5.2 }];
		mockData.markets.macro.FEDFUNDS.data = [{ date: "2026-10-02", value: 5.5 }];
		mockData.markets.quotes.DXY.last = 107.5;
		mockData.markets.quotes.VIX.last = 32.0;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.regimes.global.state).toBe("stress");
		expect(output.permissions.globalStressActive).toBe(true);

		// Even if asset had a good MA, global stress caps risk
		expect(output.permissions.ihsg.swing.status).not.toBe("allowed");
		expect(output.permissions.crypto.swing.status).not.toBe("allowed");
	});

	it("triggers IHSG sell-off alert using JKSE quote key on 2-sigma drop or extreme floor", () => {
		const mockData = createMockData();
		mockData.markets.quotes.JKSE.changePct = -2.1;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const ihsgAlert = output.alerts.find((a) => a.id === "ihsg-selloff");
		expect(ihsgAlert).toBeDefined();
		expect(ihsgAlert?.type).toBe("danger");
	});

	it("never allows lump-sum or aggressive DCA during stress state", () => {
		const mockData = createMockData();
		// Simulate capitulation: broken MAs, foreign outflows, USD/IDR spike, and global stress
		mockData.markets.quotes.JKSE.last = 5800;
		mockData.markets.quotes.JKSE.high52w = 7800;
		mockData.markets.quotes.EIDO.last = 18.0;
		mockData.markets.quotes.USDIDR.last = 16800;
		mockData.markets.history!["^JKSE"]!.points = Array.from(
			{ length: 220 },
			() => ({ t: 0, c: 7500 }),
		);
		mockData.markets.history!.EIDO!.points = Array.from(
			{ length: 220 },
			() => ({
				t: 0,
				c: 23.0,
			}),
		);
		mockData.markets.history!["IDR=X"]!.points = Array.from(
			{ length: 60 },
			() => ({ t: 0, c: 15600 }),
		);
		mockData.markets.ihsgFlows = {
			streakDays: -5,
			netBuySell1dIdr: -900_000_000_000,
			netBuySell5dIdr: -3_500_000_000_000,
			netBuySell10dIdr: -6_000_000_000_000,
			liquidAdvancersPct: 22,
		};
		mockData.markets.macro.BAMLH0A0HYM2.data = [
			{ date: "2026-10-02", value: 6.5 },
		];
		mockData.markets.macro.WALCL.data = Array.from({ length: 16 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 5, 1 + i * 7)).toISOString().slice(0, 10),
			value: 7_500_000 - i * 40_000,
		}));
		mockData.markets.macro.NFCI.data = Array.from({ length: 6 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 8, 1 + i * 7)).toISOString().slice(0, 10),
			value: 0.5 + i * 0.05,
		}));
		mockData.markets.macro.DFII10.data = [{ date: "2026-10-02", value: 2.5 }];
		mockData.markets.macro.CPIAUCSL.data = [{ date: "2026-10-02", value: 4.2 }];
		mockData.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-08-01", value: 6.0 },
			{ date: "2026-09-01", value: 6.5 },
		];
		mockData.markets.quotes.DXY.last = 107.5;
		mockData.markets.quotes.VIX.last = 35.0;

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		// IHSG DCA must be paused / tranche plan only, NEVER "allowed" or "lump sum"
		expect(output.permissions.ihsg.dca.status).toBe("selective");
		expect(output.permissions.ihsg.mandate?.dcaPace).toBe("tranche_only");
		expect(output.permissions.ihsg.swing.status).toBe("not_allowed");
	});

	it("evaluates US Net Liquidity expansion and NFCI loosening as bullish factors in global liquidity", () => {
		const mockData = createMockData();
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const netLiqFactor = output.regimes.global.factors.find(
			(f) => f.key === "net_liquidity",
		);
		const growthFactor = output.regimes.global.factors.find(
			(f) => f.key === "growth_gate",
		);

		expect(netLiqFactor).toBeDefined();
		expect(netLiqFactor?.direction).toBe("bullish");
		expect(netLiqFactor?.weight).toBe(25);
		expect(netLiqFactor?.valueStr).toContain("T");

		expect(growthFactor).toBeDefined();
		expect(growthFactor?.direction).toBe("bullish");
		expect(growthFactor?.weight).toBe(10);
	});

	it("flags sticky inflation when US Core PCE exceeds thresholds without polluting Global weight", () => {
		const mockData = createMockData();
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-09-01", value: 3.2 }];

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		expect(output.regimes.global.contextFlags).toContain(
			"Sticky Core PCE (3.2%)",
		);
	});

	it("evaluates Bank Indonesia rate cuts and BI-Fed spread in bi_carry", () => {
		const mockData = createMockData();
		// Mock cutting: 6.0% -> 5.75% with FEDFUNDS at 4.0% (+175 bps spread)
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const biFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "bi_carry",
		);
		expect(biFactor).toBeDefined();
		expect(biFactor?.direction).toBe("bullish");
		expect(biFactor?.weight).toBe(10);
		expect(biFactor?.note).toContain("BI cutting cycle");
	});

	it("evaluates Bank Indonesia rate hikes and compressed BI-Fed spread as bearish for IHSG", () => {
		const mockData = createMockData();
		mockData.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-08-01", value: 5.0 },
			{ date: "2026-09-01", value: 5.25 },
		];
		mockData.markets.macro.FEDFUNDS.data = [
			{ date: "2026-09-01", value: 4.75 },
		]; // +50 bps spread

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const biFactor = output.regimes.ihsg.factors.find(
			(f) => f.key === "bi_carry",
		);

		expect(biFactor?.direction).toBe("bearish");
		expect(biFactor?.note).toContain("BI hiking");
		expect(output.regimes.ihsg.contextFlags).toContain(
			"Compressed BI-Fed Policy Spread (50 bps)",
		);
	});

	it("evaluates US 10Y Real Yield as a primary factor in global liquidity", () => {
		const mockData = createMockData();
		delete mockData.markets.macro.DFII10;
		// DGS10 = 3.85, PCEPILFE = 2.1 => Real Yield = 1.75%
		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);

		const realYieldFactor = output.regimes.global.factors.find(
			(f) => f.key === "real_yield",
		);
		expect(realYieldFactor).toBeDefined();
		expect(realYieldFactor?.weight).toBe(15);
		expect(realYieldFactor?.valueStr).toBe("1.75%");
		expect(realYieldFactor?.direction).toBe("neutral");
	});

	it("evaluates Foreign Institutional Flow 5D magnitude in IHSG", () => {
		const baseMock = createMockData();
		const mockData = createMockData({
			markets: {
				...baseMock.markets,
				ihsgFlows: {
					netBuySell1dIdr: 450_000_000_000,
					netBuySell5dIdr: 2_800_000_000_000,
					netBuySell10dIdr: 3_500_000_000_000,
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
		expect(flowFactor?.weight).toBe(20);
		expect(flowFactor?.direction).toBe("bullish");
		expect(flowFactor?.valueStr).toContain("+Rp 2.80T 5D");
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
		];
		mockData.markets.macro.WALCL.data = Array.from({ length: 16 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 5, 1 + i * 7)).toISOString().slice(0, 10),
			value: 7_500_000 - i * 40_000,
		}));
		mockData.markets.macro.NFCI.data = Array.from({ length: 6 }, (_, i) => ({
			date: new Date(Date.UTC(2026, 8, 1 + i * 7)).toISOString().slice(0, 10),
			value: 0.4 + i * 0.05,
		}));
		mockData.markets.macro.DFII10.data = [{ date: "2026-10-02", value: 2.5 }];
		mockData.markets.macro.PCEPILFE.data = [{ date: "2026-10-02", value: 4.2 }];
		mockData.markets.macro.DGS10.data = [{ date: "2026-10-02", value: 5.2 }];
		mockData.markets.macro.FEDFUNDS.data = [{ date: "2026-10-02", value: 5.5 }];
		mockData.markets.quotes.DXY.last = 107.5;
		mockData.markets.quotes.VIX.last = 32.0;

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

	it("derives IHSG dualAxis Drawdown zone strictly from 52W drawdown without flow/seasonality contamination", () => {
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

		expect(deepDiscountOut.regimes.ihsg.dualAxis?.valuationLabel).toBe(
			"Extension & drawdown band",
		);
		expect(
			deepDiscountOut.regimes.ihsg.dualAxis?.valuationScore,
		).toBeGreaterThan(nearHighOut.regimes.ihsg.dualAxis?.valuationScore ?? 0);
		expect(deepDiscountOut.regimes.ihsg.dualAxis?.valuationState).toBe(
			"accumulation",
		);
	});

	it("incorporates Indonesia CPI YoY and Real BI Policy Rate into bi_carry and contextFlags", () => {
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
			(f) => f.key === "bi_carry",
		);
		expect(biFactor?.note).toContain("Real BI rate +1.65%");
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
			(f) => f.key === "real_yield",
		);
		expect(realYieldFactor?.valueStr).toBe("0.35%");
		expect(realYieldFactor?.direction).toBe("bullish");
		expect(output.alerts.some((a) => a.id === "usdjpy-unwind")).toBe(true);
		expect(output.alerts.some((a) => a.id === "oil-surge")).toBe(true);
	});

	it("enriches Crypto factors with OKX 7D funding, USD OI, implied MVRV bands, and dynamic playbook keyLevels", () => {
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
			btcFundingRate7dAvg8hPct: 0.008,
			btcOpenInterestUsd: 18_500_000_000,
			btcOi14dChangePct: 5.2,
			updatedAt: 1700000000,
		};
		mockData.markets.cryptoOnChain = {
			mvrvRatio: 1.6,
			mvrvZScore: 1.6,
			asOf: "2026-10-04",
		};

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const fundingFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "btc_derivatives",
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

	it("scores negative BTC funding above 200D MA as bullish short-squeeze fuel and deduplicates SPX contagion alert", () => {
		const mockData = createMockData();
		mockData.markets.cryptoFlows!.btcFundingRate7dAvg8hPct = -0.025;
		mockData.markets.quotes.SPX = {
			symbol: ".SPX",
			name: "S&P 500",
			last: 5200,
			change: -140,
			changePct: -2.6,
			open: null,
			high: 5340,
			low: 5190,
			previousClose: 5340,
			high52w: 5800,
			low52w: 4800,
			currency: "USD",
			lastTime: "2026-10-04",
			marketStatus: null,
			source: "cnbc",
		};

		const output = computeCompass(mockData, DEFAULT_THRESHOLDS);
		const derivFactor = output.regimes.crypto.factors.find(
			(f) => f.key === "btc_derivatives",
		);
		expect(derivFactor?.direction).toBe("bullish");
		expect(derivFactor?.note).toContain("short-squeeze fuel");
		expect(output.alerts.some((a) => a.id === "systemic-contagion")).toBe(true);
		expect(output.alerts.some((a) => a.id === "spx-selloff")).toBe(false);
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

	it("keeps standalone VIX panic as a danger alert without an independent lock", () => {
		const data = createMockData();
		data.markets.quotes.VIX.last = DEFAULT_THRESHOLDS.vix.panic;
		data.markets.quotes.VIX.changePct = 25;
		const output = computeCompass(data);
		expect(output.regimes.global.state).not.toBe("stress");
		expect(output.permissions.ihsg.swing.status).toBe("allowed");
		expect(output.permissions.crypto.swing.status).toBe("allowed");
		const vixPanic = output.alerts.find((alert) => alert.id === "vix-panic");
		expect(vixPanic?.type).toBe("danger");
		expect(vixPanic?.message).toContain("Trading limits");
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
			expect(first.calendarVersion).toBe("2026-12-30");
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
	expect(bridge.modelVersion).toBe("6.0.0");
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

it("applies v5.1.0 fixes: worst-of growth gate, bi_carry in trendState, decoupled MVRV, ETH/BTC altcoin cap, and live shock Z-score", () => {
	const data = createMockData();
	// 1. Mild Sahm (0.32) must NOT mask acute NFCI (+0.75) in growth_gate
	data.markets.macro.UNRATE.data = [
		...Array.from({ length: 14 }, (_, i) => ({
			date: `2025-${String((i % 12) + 1).padStart(2, "0")}-01`,
			value: 4.0,
		})),
		{ date: "2026-08-01", value: 4.2 },
		{ date: "2026-09-01", value: 4.4 },
		{ date: "2026-10-01", value: 4.4 },
	];
	data.markets.macro.NFCI.data = [
		{ date: "2026-09-01", value: 0.6 },
		{ date: "2026-10-01", value: 0.75 },
	];
	data.markets.cryptoOnChain = {
		mvrvRatio: 1.8,
		asOf: data.fetchedAt.slice(0, 10),
		origin: "live",
	};
	const out1 = computeCompass(data, DEFAULT_THRESHOLDS);
	const growth = out1.regimes.global.factors.find(
		(f) => f.key === "growth_gate",
	);
	expect(growth?.score).toBeLessThanOrEqual(20);

	// 2. Decoupled MVRV has 0% weight in Crypto composite score
	const mvrvFactor = out1.regimes.crypto.factors.find(
		(f) => f.key === "crypto_mvrv",
	);
	expect(mvrvFactor?.weight).toBe(0);

	// 3. ETH/BTC < 50D MA caps altcoins at Selective (1.5% cap) even when Adj BTC.D <= 63%
	const altData = createMockData();
	altData.markets.history!["ETH-USD"] = {
		symbol: "ETH-USD",
		interval: "1d",
		points: Array.from({ length: 60 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: 3200 - i * 18,
		})),
	};
	const altOut = computeCompass(altData, DEFAULT_THRESHOLDS);
	expect(altOut.permissions.crypto.mandate?.state).toBe("risk_on");
	expect(altOut.permissions.altcoins.mandate?.maxPortfolioExposurePct).toBe(
		1.5,
	);

	// 4. bi_carry included in ihsg.dualAxis.trendState
	const biData = createMockData();
	biData.markets.macro.BI_POLICY_RATE.data = [
		{ date: "2026-08-01", value: 4.25 },
		{ date: "2026-09-01", value: 4.5 },
	];
	const biOut = computeCompass(biData, DEFAULT_THRESHOLDS);
	const baseOut = computeCompass(createMockData(), DEFAULT_THRESHOLDS);
	expect(biOut.regimes.ihsg.dualAxis?.trendScore).toBeLessThan(
		baseOut.regimes.ihsg.dualAxis!.trendScore,
	);
});

it("detects advisory-only early_recovery and early_warning inflections without overriding permissions (v5.2.0)", () => {
	// 1. Global early_recovery: Core Defensive/Stress while DGS2, ICSA, NetLiq 4W & HY 20D turn bullish
	const globalRecData = createMockData();
	globalRecData.markets.quotes.VIX.last = 29;
	globalRecData.markets.quotes.DXY.last = 107;
	globalRecData.markets.history!["DX-Y.NYB"] = {
		symbol: "DX-Y.NYB",
		interval: "1d",
		points: Array.from({ length: 210 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: i < 180 ? 101 : 107,
		})),
	};
	globalRecData.markets.macro.BAMLH0A0HYM2 = {
		id: "BAMLH0A0HYM2",
		name: "HY",
		frequency: "Daily",
		units: "Percent",
		data: [
			...Array.from({ length: 21 }, (_, i) => ({
				date: `2026-09-${String(i + 1).padStart(2, "0")}`,
				value: 5.8 - i * 0.04,
			})),
		],
	};
	globalRecData.markets.macro.DFII10 = {
		id: "DFII10",
		name: "Real Yield",
		frequency: "Daily",
		units: "Percent",
		data: [
			...Array.from({ length: 21 }, (_, i) => ({
				date: `2026-09-${String(i + 1).padStart(2, "0")}`,
				value: 2.6,
			})),
		],
	};
	globalRecData.markets.macro.DGS2 = {
		id: "DGS2",
		name: "2Y Yield",
		frequency: "Daily",
		units: "Percent",
		data: Array.from({ length: 25 }, (_, i) => ({
			date: `2026-09-${String(i + 1).padStart(2, "0")}`,
			value: 4.5 - i * 0.03,
		})),
	};
	globalRecData.markets.macro.FEDFUNDS = {
		id: "FEDFUNDS",
		name: "Fed Funds",
		frequency: "Monthly",
		units: "Percent",
		data: [{ date: "2026-10-01", value: 4.75 }],
	};
	globalRecData.markets.macro.ICSA = {
		id: "ICSA",
		name: "Claims",
		frequency: "Weekly",
		units: "Number",
		data: Array.from({ length: 20 }, (_, i) => ({
			date: `2026-05-${String((i % 28) + 1).padStart(2, "0")}`,
			value: i < 15 ? 260_000 : 210_000,
		})),
	};
	// WALCL 13W contracting overall while rebounding in last 4W
	globalRecData.markets.macro.WALCL.data = Array.from(
		{ length: 16 },
		(_, i) => ({
			date: `2026-07-${String((i % 28) + 1).padStart(2, "0")}`,
			value: i < 11 ? 7_800_000 - i * 60_000 : 7_140_000 + (i - 10) * 55_000,
		}),
	);
	globalRecData.markets.macro.WTREGEN.data = Array.from(
		{ length: 16 },
		(_, i) => ({
			date: `2026-07-${String((i % 28) + 1).padStart(2, "0")}`,
			value: 750_000,
		}),
	);
	globalRecData.markets.macro.RRPONTSYD.data = Array.from(
		{ length: 16 },
		(_, i) => ({
			date: `2026-07-${String((i % 28) + 1).padStart(2, "0")}`,
			value: 150,
		}),
	);
	globalRecData.markets.macro.NFCI = {
		id: "NFCI",
		name: "NFCI",
		frequency: "Weekly",
		units: "Index",
		data: [
			{ date: "2026-09-01", value: 0.65 },
			{ date: "2026-09-08", value: 0.6 },
			{ date: "2026-09-15", value: 0.52 },
			{ date: "2026-09-22", value: 0.45 },
			{ date: "2026-09-29", value: 0.38 },
		],
	};

	const globalRecOut = computeCompass(globalRecData, DEFAULT_THRESHOLDS);
	expect(["defensive", "stress"]).toContain(globalRecOut.regimes.global.state);
	expect(globalRecOut.regimes.global.leading?.bias).toBe("early_recovery");

	// 2. IHSG early_recovery: Core Defensive while banks reclaim 20D, USD/IDR cools < 20D, foreign 5D flips positive, breadth thrusts
	const ihsgRecData = createMockData();
	ihsgRecData.markets.quotes.JKSE.last = 6700;
	ihsgRecData.markets.history!["^JKSE"] = {
		symbol: "^JKSE",
		interval: "1d",
		points: Array.from({ length: 210 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: i < 160 ? 7400 : 6700,
		})),
	};
	for (const bank of ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK"]) {
		ihsgRecData.markets.history![bank] = {
			symbol: bank,
			interval: "1d",
			points: Array.from({ length: 60 }, (_, i) => ({
				t: 1700000000 + i * 86400,
				c: i < 42 ? 9500 - i * 35 : 7950 + (i - 42) * 18,
			})),
		};
	}
	ihsgRecData.markets.quotes.USDIDR.last = 16080;
	ihsgRecData.markets.history!["IDR=X"] = {
		symbol: "IDR=X",
		interval: "1d",
		points: Array.from({ length: 60 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: i < 45 ? 15600 + i * 18 : 16410 - (i - 45) * 24,
		})),
	};
	ihsgRecData.markets.ihsgFlows = {
		netBuySell5dIdr: 1.6e12,
		netBuySell10dIdr: -4.0e12,
		streakDays: 3,
		liquidAdvancersPct: 30,
		asOf: ihsgRecData.fetchedAt.slice(0, 10),
	};
	ihsgRecData.markets.idxResearchBreadth = {
		above50: 45,
		covered50: 100,
		above200: 25,
		covered200: 100,
		total: 100,
		developingCount: 7,
		confirmedCount: 1,
		session: ihsgRecData.fetchedAt.slice(0, 10),
	};
	// Keep lagging core averages (< 200D EIDO, < 50D banks & sectors, hawkish BI hike) in defensive territory
	ihsgRecData.markets.quotes.EIDO.last = 18.5;
	ihsgRecData.markets.history!.EIDO = {
		symbol: "EIDO",
		interval: "1d",
		points: Array.from({ length: 210 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: i < 160 ? 22 : 18.5,
		})),
	};
	for (const sec of ["PTBA.JK", "ICBP.JK", "ANTM.JK", "TLKM.JK", "ASII.JK"]) {
		ihsgRecData.markets.history![sec] = {
			symbol: sec,
			interval: "1d",
			points: Array.from({ length: 60 }, (_, i) => ({
				t: 1700000000 + i * 86400,
				c: 5000 - i * 15,
			})),
		};
	}
	ihsgRecData.markets.macro.BI_POLICY_RATE.data = [
		{ date: "2026-08-01", value: 5.75 },
		{ date: "2026-09-01", value: 6.25 },
	];
	ihsgRecData.markets.macro.ID_CPI_YOY = {
		id: "ID_CPI_YOY",
		name: "ID CPI YoY",
		frequency: "Monthly",
		units: "Percent",
		data: [{ date: "2026-09-01", value: 4.1 }],
	};

	const ihsgRecOut = computeCompass(ihsgRecData, DEFAULT_THRESHOLDS);
	expect(ihsgRecOut.regimes.ihsg.state).toBe("defensive");
	expect(ihsgRecOut.regimes.ihsg.leading?.bias).toBe("early_recovery");
	expect(ihsgRecOut.permissions.ihsg.swing.status).toBe("not_allowed");
	expect(
		ihsgRecOut.alerts.some(
			(a) => a.id === "ihsg-leading-inflection" && a.type === "positive",
		),
	).toBe(true);

	// 3. Crypto early_warning: Core Risk-On while stablecoins contract, funding overheats + rising OI, and BTC loses 20D MA
	const cryptoWarnData = createMockData();
	cryptoWarnData.markets.cryptoFlows = {
		totalStablecoinSupplyUsd: 180e9,
		stablecoin30dChangePct: -2.2,
		btcFundingRate8hPct: 0.045,
		btcFundingRate7dAvg8hPct: 0.042,
		btcOpenInterestUsd: 24e9,
		btcOi14dChangePct: 22.0,
		updatedAt: Date.parse(cryptoWarnData.fetchedAt),
	};
	cryptoWarnData.markets.quotes.BTC.last = 96000;
	cryptoWarnData.markets.history!["BTC-USD"] = {
		symbol: "BTC-USD",
		interval: "1d",
		points: Array.from({ length: 210 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: i < 185 ? 65000 + i * 200 : 103000 - (i - 185) * 300,
		})),
	};
	cryptoWarnData.markets.history!["ETH-USD"] = {
		symbol: "ETH-USD",
		interval: "1d",
		points: Array.from({ length: 60 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: 3600 - i * 20,
		})),
	};

	const cryptoWarnOut = computeCompass(cryptoWarnData, DEFAULT_THRESHOLDS);
	expect(["risk_on", "selective"]).toContain(
		cryptoWarnOut.regimes.crypto.state,
	);
	expect(cryptoWarnOut.regimes.crypto.leading?.bias).toBe("early_warning");
	expect(cryptoWarnOut.permissions.crypto.swing.status).toBe(
		cryptoWarnOut.regimes.crypto.state === "risk_on" ? "allowed" : "selective",
	);
	expect(
		cryptoWarnOut.alerts.some(
			(a) => a.id === "crypto-leading-inflection" && a.type === "warning",
		),
	).toBe(true);
});

it("enforces asymmetric upgrade hysteresis and populates volatilityNotice on expanded vol", () => {
	const data = createMockData();
	const pts = Array.from({ length: 120 }, (_, i) => ({
		t: 1700000000 + i * 86400,
		c: i < 105 ? 7400 : i % 2 === 0 ? 7900 : 7100,
	}));
	data.markets.history!["^JKSE"] = {
		symbol: "^JKSE",
		interval: "1d",
		points: pts,
	};
	const out = computeCompass(data, DEFAULT_THRESHOLDS);
	expect(out.playbooks.ihsg.volatilityNotice).toContain(
		"Expanded volatility detected",
	);

	const border = createMockData({
		previousSnapshot: {
			asOf: "2026-10-03T12:00:00Z",
			regime: "selective",
			score: 60,
			scores: { global: 60, ihsg: 60, crypto: 60 },
		},
	});
	const borderOut = computeCompass(border, DEFAULT_THRESHOLDS);
	expect(borderOut.regimes.global.state).toBe("risk_on");
	expect(borderOut.regimes.ihsg.state).toBe("risk_on");
});

describe("Decision Engine v5.3 regressions", () => {
	it("does not overwrite IHSG distribution DCA pause with near-52W-high measured pace", () => {
		const perms = derivePermissions(
			{
				id: "global",
				title: "Global",
				marketName: "Global",
				state: "risk_on",
				score: 75,
				coverage: 1,
				headline: "",
				diagnosis: "",
				tone: "positive",
				factors: [],
				contextFlags: [],
			},
			{
				id: "ihsg",
				title: "IHSG",
				marketName: "IHSG",
				state: "risk_on",
				score: 80,
				coverage: 1,
				headline: "",
				diagnosis: "",
				tone: "positive",
				factors: [],
				contextFlags: [],
				dualAxis: {
					trendState: "risk_on",
					valuationState: "distribution",
					trendScore: 80,
					valuationScore: 35,
					valuationAvailable: true,
					valuationLabel: "52W drawdown band",
				},
			},
			{
				id: "crypto",
				title: "Crypto",
				marketName: "Crypto",
				state: "selective",
				score: 55,
				coverage: 1,
				headline: "",
				diagnosis: "",
				tone: "neutral",
				factors: [],
				contextFlags: [],
			},
			DEFAULT_THRESHOLDS,
			{ ihsgDrawdownPct: -1.0 },
		);
		expect(perms.ihsg.dca.status).toBe("paused");
		expect(perms.ihsg.mandate?.dcaPace).toBe("paused");
		expect(perms.safeBucket?.targetPct).toBe(45);
	});

	it("scores neutral BTC funding at 55 (neutral) instead of 75 (bullish) and computes btcSpx correlation", () => {
		const data = createMockData();
		data.markets.cryptoFlows = {
			totalStablecoinSupplyUsd: 180e9,
			stablecoin30dChangePct: 1.5,
			btcFundingRate8hPct: 0.01,
			btcFundingRate7dAvg8hPct: 0.01,
			btcOpenInterestUsd: 20e9,
			btcOi14dChangePct: 5,
			updatedAt: Date.parse(data.fetchedAt),
		};
		data.markets.history!["^GSPC"] = {
			symbol: "^GSPC",
			interval: "1d",
			points: Array.from({ length: 40 }, (_, i) => ({
				t: 1700000000 + i * 86400,
				c: 5500 + i * 10,
			})),
		};
		data.markets.history!["BTC-USD"] = {
			symbol: "BTC-USD",
			interval: "1d",
			points: Array.from({ length: 210 }, (_, i) => ({
				t: 1700000000 + i * 86400,
				c: 60000 + i * 150,
			})),
		};
		// Align tail timestamps across >= 12 ISO weeks so weeklyAlignedCorrelation computes btcSpx
		data.markets.history!["^GSPC"]!.points = data.markets
			.history!["BTC-USD"]!.points.slice(-100)
			.map((p, i) => ({
				t: p.t,
				c: 5500 + i * 15 * (i % 2 === 0 ? 1 : 0.99),
			}));

		const out = computeCompass(data, DEFAULT_THRESHOLDS);
		const deriv = out.regimes.crypto.factors.find(
			(f) => f.key === "btc_derivatives",
		);
		expect(deriv?.score).toBe(55);
		expect(deriv?.direction).toBe("neutral");
		expect(out.permissions.correlation30d?.btcSpx).not.toBeNull();
	});

	it("expires BI policy cut bonus after 90 calendar days", () => {
		const staleCut = createMockData({ fetchedAt: "2026-10-04T12:00:00Z" });
		staleCut.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-04-01", value: 6.0 },
			{ date: "2026-05-01", value: 5.75 },
		];
		const recentCut = createMockData({ fetchedAt: "2026-10-04T12:00:00Z" });
		recentCut.markets.macro.BI_POLICY_RATE.data = [
			{ date: "2026-08-01", value: 6.0 },
			{ date: "2026-09-01", value: 5.75 },
		];
		const staleFactor = computeCompass(
			staleCut,
			DEFAULT_THRESHOLDS,
		).regimes.ihsg.factors.find((f) => f.key === "bi_carry");
		const recentFactor = computeCompass(
			recentCut,
			DEFAULT_THRESHOLDS,
		).regimes.ihsg.factors.find((f) => f.key === "bi_carry");
		expect(recentFactor!.score).toBeGreaterThan(staleFactor!.score);
	});

	it("preserves simulatedKeys in ScenarioSandbox when underlying live quote is stale", () => {
		const data = createMockData();
		data.sources = {
			quotes: {
				ok: false,
				stale: true,
				label: "Global Quotes",
				evidence: {
					DXY: {
						provider: "yahoo",
						origin: "backup",
						status: "stale",
						asOf: "2026-09-01T00:00:00Z",
						retrievedAt: "2026-09-01T00:00:00Z",
					},
				},
			},
		};
		data.markets.quotes.DXY.last = 98;
		const withoutSim = computeCompass(data, DEFAULT_THRESHOLDS);
		const withSim = computeCompass(data, DEFAULT_THRESHOLDS, {
			simulatedKeys: new Set(["quote:DXY"]),
		});
		expect(
			withoutSim.regimes.global.factors.find((f) => f.key === "dxy_trend"),
		).toBeUndefined();
		expect(
			withSim.regimes.global.factors.find((f) => f.key === "dxy_trend"),
		).toBeDefined();
	});

	it("includes verified December 8, 2027 FOMC decision", () => {
		const events = computeCompass(
			createMockData({ fetchedAt: "2027-12-01T12:00:00Z" }),
		).upcomingEvents;
		expect(
			events.some(
				(e) => e.id === "fomc-2027-12" && e.date === "2027-12-08" && e.verified,
			),
		).toBe(true);
	});
});
