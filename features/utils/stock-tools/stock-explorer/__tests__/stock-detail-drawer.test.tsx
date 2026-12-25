import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StockDetailDrawer from "../components/analyst/StockDetailDrawer";
import type { ProcessedStock } from "../types";

const openAddPickModalMock = vi.fn();
const setSelectedStockMock = vi.fn();

vi.mock("../context/ScreenerContext", () => ({
	useScreener: () => ({
		selectedStock: null,
		setSelectedStock: setSelectedStockMock,
		openAddPickModal: openAddPickModalMock,
	}),
}));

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
		AvgTicketRatio10D: 1.4,
		NegoRatio: 0,
		ARALimitPrice: 7200,
		ARBLimitPrice: 5600,
		ARARisk: "Normal",
		VWAP: 6080,
		CloseToVwapPct: 0.33,
		ForeignParticipationPct: 20,
		ForeignGrossSharePct: 30,
		FreeFloatPct: 40,
		RemarksInfo: {
			boardCode: "1",
			isWatchlistFca: false,
			isAccelerationBoard: false,
			specialNotations: [],
		},
		History10D: [
			{
				d: "2026-12-10",
				c: 6000,
				h: 6050,
				l: 5950,
				v: 30_000_000,
				val: 180_000_000_000,
				f: 9000,
				fn: -12_000_000_000,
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

describe("StockDetailDrawer", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("eager-loads 260D VCP research and shows No swing entry when damaged", async () => {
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
			<StockDetailDrawer
				stock={makeStock({ StockCode: "DMGD", Opportunity: "Momentum" })}
				stockSession="2026-12-11"
				onClose={vi.fn()}
			/>,
		);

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
		expect(screen.queryByText("TACTICAL BUY")).toBeNull();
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
			<StockDetailDrawer
				stock={makeStock({ StockCode: "DEVX", Close: 6050 })}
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
				onClose={vi.fn()}
			/>,
		);

		expect(screen.getByText("Developing VCP base")).toBeTruthy();
		// 6100 + 3 * (6100 - 5900) = 6700 (valid 25-rupiah tick)
		expect(screen.getByText("Rp 6.700")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: /Plan in simulator/i }));
		expect(openAddPickModalMock).toHaveBeenCalledWith(
			expect.objectContaining({
				StockCode: "DEVX",
				TradePlan: expect.objectContaining({
					entryLow: 6100,
					entryHigh: 6100,
					stopLoss: 5900,
					target1: 6700,
					// Gross 3.0R shrinks to 1.91R net after 1-tick slippage per leg + 0.40% IDX fees.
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
			<StockDetailDrawer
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
				stockSession="2026-12-11"
				onClose={vi.fn()}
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

	it("allows searching and switching stocks and links to the standalone ticker page", async () => {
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
			<StockDetailDrawer
				stock={bmri}
				availableStocks={[bmri, bbca]}
				onSelectStock={onSelectStock}
				onClose={vi.fn()}
			/>,
		);

		const pageLink = screen.getByRole("link", {
			name: "Open BMRI full page",
		});
		expect(pageLink.getAttribute("href")).toBe("/utils/stock-explorer/BMRI");

		const searchInput = screen.getByRole("combobox", {
			name: "Search and switch stock",
		});
		fireEvent.change(searchInput, { target: { value: "BBCA" } });
		fireEvent.click(screen.getByRole("option", { name: /BBCA/ }));

		expect(onSelectStock).toHaveBeenCalledWith(bbca);
	});
});
