import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StockAnalystView from "../components/analyst/StockAnalystView";
import type { ProcessedStock } from "../types";

const simulateTradeMock = vi.fn();

function makeStock(overrides: Partial<ProcessedStock> = {}): ProcessedStock {
	return {
		No: 1,
		IDStockSummary: 100,
		Date: "2026-12-11",
		StockCode: "BMRI",
		StockName: "Bank Mandiri (Persero) Tbk",
		Remarks: "--MO1SD2F70300A121------------",
		Previous: 6000,
		OpenPrice: 6025,
		FirstTrade: 6025,
		High: 6150,
		Low: 6000,
		Close: 6100,
		Change: 100,
		Volume: 50_000_000,
		Value: 304_000_000_000,
		Frequency: 12000,
		IndexIndividual: 100,
		Offer: 6125,
		OfferVolume: 40_000,
		Bid: 6100,
		BidVolume: 60_000,
		ListedShares: 93_333_333_333,
		TradebleShares: 37_333_333_333,
		WeightForIndex: 1,
		ForeignBuy: 20_000_000,
		ForeignSell: 10_000_000,
		DelistingDate: "",
		NonRegularVolume: 0,
		NonRegularValue: 0,
		NonRegularFrequency: 0,
		persen: null,
		percentage: null,
		ForeignNet: 60_800_000_000,
		ForeignNetVol: 10_000_000,
		ChangePct: 1.67,
		MarketCap: 569_000_000_000_000,
		IsHighVolume: true,
		Sector: "Banking",
		CompositeScore: 76,
		Opportunity: "Foreign Accumulation",
		Trend: "Up",
		TurnoverTier: "Mega",
		BidOfferPressure: 60,
		AvgValuePerTx: 25_333_333,
		NegoRatio: 0,
		ARALimitPrice: 7200,
		ARBLimitPrice: 4800,
		ARARisk: "Normal",
		VWAP: 6080,
		CloseToVwapPct: 0.33,
		RVOL: 1.8,
		ForeignStreakDays: 4,
		ForeignNet5D: 210_000_000_000,
		High10D: 6150,
		Low10D: 5800,
		Return5D: 4.5,
		History10D: [
			{
				d: "2026-12-10",
				c: 6000,
				h: 6050,
				l: 5950,
				v: 30_000_000,
				val: 180_000_000_000,
				f: 9000,
				fn: -20_000_000_000,
			},
			{
				d: "2026-12-11",
				c: 6100,
				h: 6150,
				l: 6000,
				v: 50_000_000,
				val: 304_000_000_000,
				f: 12000,
				fn: 60_800_000_000,
			},
		],
		...overrides,
	};
}

describe("StockAnalystView", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("renders an h1 heading in page layout and shows No swing entry when 260D research is damaged", async () => {
		const fetchMock = vi.fn(async () => ({
			ok: true,
			json: async () => ({
				session: "2026-12-11",
				version: "idx-vcp-1",
				evidence: {
					symbol: "DMGD",
					sector: "Energy",
					state: "damaged",
					reason: "Close is below falling SMA200.",
					trendLeader: false,
					sessions: 260,
					provider: "idx",
					adjustment: "observed",
					verifiedOverlap: true,
					retrievedAt: "2026-12-11T10:00:00.000Z",
					close: 6100,
					sma50: 6300,
					sma150: 6500,
					sma200: 6700,
					slope200Pct: -2.4,
					rangePositionPct: 32,
					relativeStrength: -14.2,
					percentile: 18,
					criteria: {
						above150And200: "fail",
						sma200Rising: "fail",
						history: "pass",
					},
					contractions: [18.5],
					pivot: 6400,
					stop: 5900,
					volumeDryUp: 1.2,
					breakoutVolume: null,
					atr14: 150,
					closeRangePct: 45,
				},
				outcomes: [],
			}),
		}));
		vi.stubGlobal("fetch", fetchMock);

		render(
			<StockAnalystView
				stock={makeStock({ StockCode: "DMGD", Opportunity: "Momentum" })}
				layout="page"
				stockSession="2026-12-11"
				onSimulateTrade={simulateTradeMock}
				titleId="page-stock-title"
			/>,
		);

		expect(
			screen.getByRole("heading", { level: 1, name: "DMGD" }),
		).toBeTruthy();
		expect(
			screen.getByRole("heading", {
				level: 2,
				name: "Swing verdict and action plan",
			}),
		).toBeTruthy();
		expect(
			screen.getByRole("heading", {
				level: 2,
				name: "260-session VCP structure and replay",
			}),
		).toBeTruthy();
		expect(screen.getByText("Sessions: 2026-12-10 to 2026-12-11")).toBeTruthy();
		expect(
			screen.getByRole("link", { name: /Position & DCA Sizer/i }),
		).toBeTruthy();
		expect(
			screen.queryByRole("link", { name: /Open Swing Trade Hub/i }),
		).toBeNull();

		await waitFor(() => {
			expect(screen.getByText("Close is below falling SMA200.")).toBeTruthy();
		});
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/utils/stock-research?symbol=DMGD",
			expect.objectContaining({ signal: expect.any(AbortSignal) }),
		);
		expect(screen.getAllByText("No swing entry").length).toBeGreaterThanOrEqual(
			1,
		);
		expect(
			screen.getByRole("button", { name: /Simulate custom trade/i }),
		).toBeTruthy();
		expect(
			screen.getByText(/Close above SMA150 and SMA200: fail/),
		).toBeTruthy();
	});

	it("renders tick-valid 3R target and passes unified VCP TradePlan to simulator for developing candidate", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({
				ok: true,
				json: async () => ({
					session: "2026-12-11",
					version: "idx-vcp-1",
					evidence: null,
					outcomes: [],
				}),
			})),
		);

		render(
			<StockAnalystView
				stock={makeStock({ StockCode: "DEVX", Close: 6050 })}
				layout="page"
				stockSession="2026-12-11"
				swingCandidate={{
					symbol: "DEVX",
					sector: "Banking",
					close: 6050,
					pivot: 6100,
					stop: 5900,
					percentile: 88,
					volumeDryUp: 0.65,
					distanceToPivotPct: 0.83,
					foreignNet5d: 120_000_000_000,
				}}
				onSimulateTrade={simulateTradeMock}
				titleId="page-stock-title"
			/>,
		);

		expect(screen.getByText("Developing VCP base")).toBeTruthy();
		expect(screen.getByText("Rp 6.700")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: /Plan in simulator/i }));
		expect(simulateTradeMock).toHaveBeenCalledWith(
			expect.objectContaining({
				StockCode: "DEVX",
				TradePlan: expect.objectContaining({
					entryLow: 6100,
					entryHigh: 6100,
					stopLoss: 5900,
					target1: 6700,
					isTradableSetup: false,
					avoidReason: "Projected fee-adjusted Net R is below 2.0R.",
				}),
			}),
		);
		await waitFor(() => {
			expect(
				screen.getByText(
					"No completed 260-session research snapshot for DEVX.",
				),
			).toBeTruthy();
		});
	});

	it("shows Notasi X warning and Retry action when research request fails", async () => {
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				calls += 1;
				if (calls === 1) return { ok: false, status: 503 };
				return {
					ok: true,
					json: async () => ({
						session: "2026-12-11",
						version: "idx-vcp-1",
						evidence: null,
						outcomes: [],
					}),
				};
			}),
		);

		render(
			<StockAnalystView
				stock={makeStock({
					StockCode: "FCAX",
					Remarks: "--MO1SD2F70300A121-----------X",
					RemarksInfo: {
						boardCode: "1",
						isWatchlistFca: true,
						isAccelerationBoard: false,
						specialNotations: ["X"],
					},
				})}
				layout="page"
				stockSession="2026-12-11"
				onSimulateTrade={simulateTradeMock}
				titleId="page-stock-title"
			/>,
		);

		expect(screen.getByText("Notasi X (FCA)")).toBeTruthy();
		await waitFor(() => {
			expect(
				screen.getByText("260-session research could not load for FCAX."),
			).toBeTruthy();
		});

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		await waitFor(() => {
			expect(
				screen.getByText(
					"No completed 260-session research snapshot for FCAX.",
				),
			).toBeTruthy();
		});
	});

	it("allows searching and switching stocks via StockSwitcher", () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({
				ok: true,
				json: async () => ({
					session: "2026-12-11",
					version: "idx-vcp-1",
					evidence: null,
					outcomes: [],
				}),
			})),
		);

		const onSelectStock = vi.fn();
		const bmri = makeStock({ StockCode: "BMRI", StockName: "Bank Mandiri" });
		const bbca = makeStock({
			StockCode: "BBCA",
			StockName: "Bank Central Asia",
		});

		render(
			<StockAnalystView
				stock={bmri}
				layout="page"
				availableStocks={[bmri, bbca]}
				onSelectStock={onSelectStock}
				onSimulateTrade={simulateTradeMock}
				titleId="page-stock-title"
			/>,
		);

		const searchInput = screen.getByRole("combobox", {
			name: "Search and switch stock",
		});
		fireEvent.change(searchInput, { target: { value: "BBCA" } });
		fireEvent.click(screen.getByRole("option", { name: /BBCA/ }));

		expect(onSelectStock).toHaveBeenCalledWith(bbca);
	});

	it("renders Playbook B pullback reclaim verdict and aligned <= 1.05x dry-up trigger", () => {
		render(
			<StockAnalystView
				stock={makeStock({ StockCode: "PBRK", Close: 6100 })}
				layout="page"
				stockSession="2026-12-11"
				initialResearch={{
					session: "2026-12-11",
					version: "idx-vcp-2",
					evidence: {
						symbol: "PBRK",
						sector: "Banking",
						state: "pullback_ready",
						reason:
							"Stage-2 leader pulled back on dry-up volume to EMA21 / Base AVWAP and reversed green.",
						trendLeader: true,
						sessions: 260,
						provider: "idx",
						adjustment: "observed",
						verifiedOverlap: true,
						retrievedAt: "2026-12-11T10:00:00.000Z",
						close: 6100,
						sma50: 5700,
						sma150: 5300,
						sma200: 5000,
						ema21: 6050,
						baseAvwap: 6075,
						slope200Pct: 1.5,
						rangePositionPct: 92,
						relativeStrength: 18,
						percentile: 88,
						criteria: { volumeDryUp: "pass", history: "pass" },
						contractions: [10.5, 5.2],
						pivot: 6200,
						stop: 5900,
						volumeDryUp: 0.78,
						breakoutVolume: 1.1,
						atr14: 150,
						closeRangePct: 82,
						resistance: 6900,
					},
					outcomes: [],
				}}
				onSimulateTrade={simulateTradeMock}
				titleId="page-stock-title"
			/>,
		);

		expect(screen.getByText("Pullback reclaim (Base AVWAP)")).toBeTruthy();
		expect(screen.getByText(/Target ≤ 1.05x/)).toBeTruthy();
	});
});
