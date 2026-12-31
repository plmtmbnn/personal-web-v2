import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CryptoAnalystView from "../components/analyst/CryptoAnalystView";
import CryptoPickModal from "../components/simulator/CryptoPickModal";
import type { CryptoAsset, CryptoResearch } from "../types";

function makeAsset(overrides: Partial<CryptoAsset> = {}): CryptoAsset {
	return {
		symbol: "SOL",
		pair: "SOLUSDT",
		name: "Solana",
		category: "Layer 1",
		price: 215.5,
		open24h: 205,
		high24h: 217,
		low24h: 204,
		change24hPct: 5.12,
		vwap24h: 211.4,
		closeToVwapPct: 1.94,
		quoteVolume24hUsd: 850_000_000,
		tradesCount24h: 420_000,
		avgTradeUsd24h: 2024,
		bidPrice: 215.48,
		bidQty: 120,
		askPrice: 215.52,
		askQty: 80,
		bidAskImbalancePct: 60,
		spreadBps: 1.8,
		spotTakerBuy24hPct: 53.8,
		spotNetDelta5dUsd: 125_000_000,
		rvol30d: 1.85,
		return30dPct: 18.4,
		rsVsBtc30dPct: 9.2,
		fundingRate8hPct: 0.0095,
		openInterestUsd: 1_450_000_000,
		markOracleBasisPct: 0.02,
		perpProvider: "Hyperliquid",
		marketCapUsd: 102_000_000_000,
		fdvUsd: 124_000_000_000,
		mcapToFdvRatio: 0.822,
		marketCapRank: 5,
		hasDilutionOverhang: false,
		hasLeverageTrap: false,
		setupState: "confirmed",
		playbook: "vcp_breakout",
		qualityScore: 84,
		history10d: [
			{
				d: "2026-12-24",
				c: 205,
				h: 208,
				l: 201,
				volUsd: 520_000_000,
				netDeltaUsd: -15_000_000,
				takerBuyPct: 48.5,
			},
			{
				d: "2026-12-25",
				c: 215.5,
				h: 217,
				l: 204,
				volUsd: 850_000_000,
				netDeltaUsd: 64_600_000,
				takerBuyPct: 53.8,
			},
		],
		...overrides,
	};
}

const sampleResearch: CryptoResearch = {
	symbol: "SOL",
	pair: "SOLUSDT",
	category: "Layer 1",
	state: "confirmed",
	playbook: "vcp_breakout",
	reason: "Confirmed Stage-2 breakout above 20D pivot.",
	sessions: 365,
	retrievedAt: "2026-12-25T12:00:00Z",
	close: 215.5,
	ema21: 202.4,
	sma50: 190.1,
	sma200: 162.8,
	slope200Pct: 4.5,
	atr14: 8.2,
	atrContractionRatio: 0.78,
	closeRangePct: 88.5,
	rvol30d: 1.85,
	volumeDryUpRatio: 0.81,
	return30dPct: 18.4,
	btcReturn30dPct: 9.2,
	rsVsBtc30dPct: 9.2,
	altBtcAboveSma20: true,
	pivot: 210,
	supportFloor: 188,
	stop: 198,
	target: 255,
	isBlueSky: true,
	contractions: [18.5, 12.2, 7.4],
	criteria: {
		stage2Trend: "pass",
		altBtcRelativeStrength: "pass",
		spotTakerAbsorption: "pass",
	},
	pillars: {
		trendAndRs: 28,
		structureAndClose: 22,
		spotFlowAndRvol: 18,
		perpPositioning: 13,
		tokenomicsAndLiquidity: 9,
		total: 90,
	},
	chart: [
		{ session: "2026-12-24", close: 205, ema21: 200, sma50: 189 },
		{ session: "2026-12-25", close: 215.5, ema21: 202.4, sma50: 190.1 },
	],
};

describe("CryptoAnalystView & CryptoSwitcher", () => {
	it("renders confirmed 1x spot swing levels, 5-pillar scores, and switches coins or direct lookups", () => {
		const onSelectSymbol = vi.fn();
		const onSimulateTrade = vi.fn();
		const sol = makeAsset();
		const btc = makeAsset({
			symbol: "BTC",
			pair: "BTCUSDT",
			name: "Bitcoin",
			price: 98_420.5,
		});

		render(
			<CryptoAnalystView
				asset={sol}
				research={sampleResearch}
				availableAssets={[sol, btc]}
				onSelectSymbol={onSelectSymbol}
				onSimulateTrade={onSimulateTrade}
			/>,
		);

		expect(screen.getByText("Confirmed VCP Breakout")).toBeTruthy();
		expect(screen.getByText("90 / 100")).toBeTruthy();
		expect(screen.getByText("3/3 gates passed")).toBeTruthy();
		expect(
			screen.getByRole("img", {
				name: /SOL 60-day daily close, EMA21, SMA50, and key trade levels/i,
			}),
		).toBeTruthy();

		// Trigger simulator CTA
		fireEvent.click(screen.getByRole("button", { name: /Plan in simulator/i }));
		expect(onSimulateTrade).toHaveBeenCalledTimes(1);

		// Search & switch to BTC via CryptoSwitcher
		const combobox = screen.getByRole("combobox", {
			name: "Search and switch crypto symbol",
		});
		fireEvent.change(combobox, { target: { value: "BTC" } });
		fireEvent.click(screen.getByRole("option", { name: /BTC/ }));
		expect(onSelectSymbol).toHaveBeenCalledWith("BTC");

		// Direct lookup for unlisted Binance USDT pair (e.g. PENDLE)
		fireEvent.change(combobox, { target: { value: "PENDLE" } });
		fireEvent.click(
			screen.getByRole("option", { name: /Inspect PENDLEUSDT on spot feed/i }),
		);
		expect(onSelectSymbol).toHaveBeenCalledWith("PENDLE");
	});

	it("surfaces Compass capital protection warning when trading is locked and computes sub-penny modal defaults cleanly", () => {
		const sol = makeAsset();
		const pepe = makeAsset({
			symbol: "PEPE",
			pair: "PEPEUSDT",
			name: "Pepe",
			category: "Meme",
			price: 0.0000185,
			low24h: 0.0000172,
			high24h: 0.0000195,
			vwap24h: 0.000018,
			bidPrice: 0.00001849,
			askPrice: 0.00001851,
		});

		render(
			<CryptoAnalystView
				asset={sol}
				research={sampleResearch}
				compassCondition={{
					modelVersion: "5.3.0",
					state: "defensive",
					stateLabel: "Defensive",
					score: 32,
					headline: "Risk off",
					riskPerTradePct: 0,
					maxExposurePct: 0,
					isTradingLocked: true,
					btcDominancePct: 60.2,
					altcoinBtcDominanceMax: 59,
					isAltcoinGateClosed: true,
					mvrvRatio: 1.4,
				}}
				availableAssets={[sol, pepe]}
				onSimulateTrade={vi.fn()}
			/>,
		);

		expect(
			screen.getByText(/Defensive protection \(0% new live swing risk\)/i),
		).toBeTruthy();

		// Verify live price above fitted 2.0R buy cap flags Pullback Only (Extended)
		render(
			<CryptoAnalystView
				asset={makeAsset({ price: 219 })}
				research={{ ...sampleResearch, target: 245 }}
			/>,
		);
		expect(screen.getByText("Pullback Only (Extended)")).toBeTruthy();

		render(
			<CryptoPickModal
				isOpen={true}
				onClose={vi.fn()}
				assetToSimulate={pepe}
				availableAssets={[pepe, sol]}
				compassCondition={null}
				accountEquityUsd={5000}
				onSaved={vi.fn()}
			/>,
		);

		const stopInput = screen.getByLabelText(
			"Invalidation stop (USD)",
		) as HTMLInputElement;
		expect(Number(stopInput.value)).toBeGreaterThan(0);

		const assetSelect = screen.getByLabelText("Asset") as HTMLSelectElement;
		fireEvent.change(assetSelect, { target: { value: "SOL" } });
		expect(Number(stopInput.value)).toBeGreaterThan(100);
	});

	it("labels spot-only assets as Spot only instead of Unavailable for perp fields", () => {
		const spotOnlyAsset = makeAsset({
			symbol: "MNT",
			pair: "MNTUSDT",
			fundingRate8hPct: null,
			openInterestUsd: null,
			markOracleBasisPct: null,
			perpProvider: null,
		});
		const spotOnlyResearch: CryptoResearch = {
			...sampleResearch,
			symbol: "MNT",
			pair: "MNTUSDT",
			criteria: {
				...sampleResearch.criteria,
				perpFundingHealth: "unavailable",
			},
		};

		render(
			<CryptoAnalystView asset={spotOnlyAsset} research={spotOnlyResearch} />,
		);

		expect(screen.getAllByText("Spot only").length).toBeGreaterThanOrEqual(4);
	});
});
