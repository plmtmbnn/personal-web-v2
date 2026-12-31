import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAdmin } from "@/features/auth/actions";
import CryptoDetailPageView from "../components/analyst/CryptoDetailPageView";
import { normalizeCryptoSymbol } from "../utils/formatters";

vi.mock("@/features/auth/actions", () => ({ checkAdmin: vi.fn() }));
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}));

beforeEach(() => {
	vi.mocked(checkAdmin).mockResolvedValue(false);
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
	vi.unstubAllGlobals();
});

describe("Crypto detail normalization and page wrapper", () => {
	it("normalizes pairs without emptying USDT", () => {
		expect(normalizeCryptoSymbol("btcusdt")).toBe("BTC");
		expect(normalizeCryptoSymbol("USDT")).toBe("USDT");
		expect(normalizeCryptoSymbol(" sol ")).toBe("SOL");
	});

	it("distinguishes 503 service errors with Retry from 404 symbol not found", async () => {
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string) => {
				if (url.includes("/api/utils/crypto-research")) {
					calls += 1;
					if (calls === 1) return { ok: false, status: 503 };
					return { ok: false, status: 404 };
				}
				return { ok: false, status: 404 };
			}),
		);

		render(<CryptoDetailPageView symbol="BTC" />);
		await waitFor(() =>
			expect(
				screen.getByText("Crypto spot data is temporarily unavailable"),
			).toBeTruthy(),
		);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		await waitFor(() =>
			expect(screen.getByText("Symbol BTC was not found")).toBeTruthy(),
		);
	});

	it("hides simulator CTA from non-admins and reveals it for admins", async () => {
		const initialDetail = {
			asset: {
				symbol: "BTC",
				pair: "BTCUSDT",
				name: "Bitcoin",
				category: "Layer 1",
				price: 98000,
				open24h: 96000,
				high24h: 99000,
				low24h: 95000,
				change24hPct: 2.08,
				vwap24h: 97000,
				closeToVwapPct: 1.03,
				quoteVolume24hUsd: 2_500_000_000,
				tradesCount24h: 900_000,
				avgTradeUsd24h: 2777,
				bidPrice: 97999,
				bidQty: 12,
				askPrice: 98001,
				askQty: 10,
				bidAskImbalancePct: 55,
				spreadBps: 0.2,
				spotTakerBuy24hPct: 52.5,
				spotNetDelta5dUsd: 210_000_000,
				rvol30d: 1.4,
				return30dPct: 12.1,
				rsVsBtc30dPct: 0,
				fundingRate8hPct: 0.01,
				openInterestUsd: 4_000_000_000,
				markOracleBasisPct: 0.01,
				perpProvider: "Hyperliquid",
				marketCapUsd: 1_900_000_000_000,
				fdvUsd: 2_050_000_000_000,
				mcapToFdvRatio: 0.92,
				marketCapRank: 1,
				hasDilutionOverhang: false,
				hasLeverageTrap: false,
				setupState: "confirmed" as const,
				playbook: "vcp_breakout" as const,
				qualityScore: 86,
				history10d: [
					{
						d: "2026-12-24",
						c: 96000,
						h: 97000,
						l: 95000,
						volUsd: 2_000_000_000,
						netDeltaUsd: 50_000_000,
						takerBuyPct: 51,
					},
					{
						d: "2026-12-25",
						c: 98000,
						h: 99000,
						l: 95500,
						volUsd: 2_500_000_000,
						netDeltaUsd: 90_000_000,
						takerBuyPct: 52.5,
					},
				],
			},
			research: {
				symbol: "BTC",
				pair: "BTCUSDT",
				category: "Layer 1",
				state: "confirmed" as const,
				playbook: "vcp_breakout" as const,
				reason: "Confirmed Stage-2 breakout.",
				sessions: 365,
				retrievedAt: "2026-12-25T12:00:00Z",
				close: 98000,
				ema21: 95000,
				sma50: 91000,
				sma200: 78000,
				slope200Pct: 2.1,
				atr14: 2400,
				atrContractionRatio: 0.82,
				closeRangePct: 75,
				rvol30d: 1.4,
				volumeDryUpRatio: 0.85,
				return30dPct: 12.1,
				btcReturn30dPct: 12.1,
				rsVsBtc30dPct: 0,
				altBtcAboveSma20: true,
				pivot: 97500,
				supportFloor: 92000,
				stop: 93500,
				target: 112000,
				isBlueSky: true,
				contractions: [10.2, 6.1],
				criteria: { stage2Trend: "pass" as const },
				pillars: {
					trendAndRs: 26,
					structureAndClose: 22,
					spotFlowAndRvol: 17,
					perpPositioning: 12,
					tokenomicsAndLiquidity: 9,
					total: 86,
				},
			},
			replayOutcomes: [],
			compassCondition: null,
		};

		const view = render(
			<CryptoDetailPageView symbol="BTC" initialDetail={initialDetail} />,
		);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledOnce());
		expect(
			screen.queryByRole("button", { name: /Plan in simulator/i }),
		).toBeNull();
		expect(screen.getByText("Sessions: 2026-12-24 to 2026-12-25")).toBeTruthy();

		view.unmount();
		vi.mocked(checkAdmin).mockResolvedValue(true);
		const refreshFetch = vi.fn(
			async (
				url: string,
			): Promise<{
				ok: boolean;
				status: number;
				json: () => Promise<unknown>;
			}> => {
				if (url.includes("/api/utils/crypto-data")) {
					return {
						ok: true,
						status: 200,
						json: async () => ({
							candidates: [],
							developing: [],
							assets: [initialDetail.asset],
						}),
					};
				}
				return {
					ok: true,
					status: 200,
					json: async () => initialDetail,
				};
			},
		);
		vi.stubGlobal("fetch", refreshFetch);
		render(<CryptoDetailPageView symbol="BTC" initialDetail={initialDetail} />);
		expect(
			await screen.findByRole("button", { name: /Plan in simulator/i }),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
		await waitFor(() =>
			expect(refreshFetch).toHaveBeenCalledWith(
				"/api/utils/crypto-research?symbol=BTC&refresh=1",
				{ cache: "no-store" },
			),
		);

		refreshFetch.mockImplementationOnce(async () => ({
			ok: false,
			status: 503,
			json: async () => ({ error: "Upstream unavailable" }),
		}));
		fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
		expect(
			await screen.findByText(
				/Could not refresh live crypto research\. Showing last loaded snapshot\./i,
			),
		).toBeTruthy();
		expect(screen.getByText("Sessions: 2026-12-24 to 2026-12-25")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));
		await waitFor(() =>
			expect(
				screen.queryByText(
					/Could not refresh live crypto research\. Showing last loaded snapshot\./i,
				),
			).toBeNull(),
		);
	});
});
