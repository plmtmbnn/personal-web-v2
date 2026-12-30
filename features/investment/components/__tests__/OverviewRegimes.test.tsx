import { describe, expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import OverviewRegimes from "../OverviewRegimes";
import type { MarketRegimeScore } from "../../types";

const mockGlobalRegime: MarketRegimeScore = {
	id: "global",
	title: "Global Liquidity & Macro",
	marketName: "Global Macro Context",
	state: "selective",
	score: 52,
	coverage: 1.0,
	headline: "Neutral global financial conditions",
	diagnosis: "Moderate US dollar strength and steady yields",
	tone: "neutral",
	factors: [
		{
			key: "dxy",
			label: "US Dollar Index",
			valueStr: "103.2",
			score: 55,
			weight: 0.3,
			direction: "neutral",
			note: "DXY hovering in normal range",
		},
	],
	contextFlags: ["Neutral Macro"],
};

const mockIhsgRegime: MarketRegimeScore = {
	id: "ihsg",
	title: "IHSG Composite Regime",
	marketName: "Indonesia IDX",
	state: "defensive",
	score: 38,
	coverage: 0.9,
	headline: "IDX trading below key technical thresholds",
	diagnosis: "USDIDR depreciation pressure elevated",
	tone: "caution",
	factors: [
		{
			key: "ihsg_trend",
			label: "Price vs 200D MA",
			valueStr: "-2.4%",
			score: 35,
			weight: 0.35,
			direction: "bearish",
			note: "Trading below structural long-term average",
		},
		{
			key: "usdidr",
			label: "USD/IDR FX Stability",
			valueStr: "Rp 15,850",
			score: 40,
			weight: 0.25,
			direction: "bearish",
			note: "Rupiah under mild pressure",
		},
	],
	contextFlags: ["Below 200D MA"],
};

const mockCryptoRegime: MarketRegimeScore = {
	id: "crypto",
	title: "Crypto Liquidity Regime",
	marketName: "Digital Assets",
	state: "risk_on",
	score: 72,
	coverage: 1.0,
	headline: "Strong stablecoin inflows and momentum",
	diagnosis: "BTC holding above 200D MA with active stablecoin expansion",
	tone: "positive",
	factors: [
		{
			key: "btc_trend",
			label: "BTC vs 200D MA",
			valueStr: "+12.5%",
			score: 80,
			weight: 0.3,
			direction: "bullish",
			note: "Firm technical bull trend",
		},
	],
	contextFlags: ["Bull Market Phase"],
};

describe("OverviewRegimes Component", () => {
	it("keeps evidence warnings visible when signals are collapsed", () => {
		const { getByText, container } = render(
			<OverviewRegimes
				globalRegime={{
					...mockGlobalRegime,
					coverage: 0.4,
					missingFactors: ["credit_spread"],
				}}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={mockCryptoRegime}
			/>,
		);
		expect(getByText("Evidence coverage: 40%")).toBeDefined();
		expect(getByText("Missing evidence (1)")).toBeDefined();
		expect(getByText("credit spread")).toBeDefined();
		const disclosure = getByText("View signals (2)").closest("details");
		expect(disclosure?.open).toBe(false);
		expect(container.querySelector("#factor-detail-ihsg")).toBeNull();
	});
	it("renders all 3 regime score cards and headlines", () => {
		const { container, getByRole } = render(
			<OverviewRegimes
				globalRegime={mockGlobalRegime}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={mockCryptoRegime}
			/>,
		);

		expect(getByRole("heading", { name: "IHSG" })).toBeDefined();
		expect(getByRole("heading", { name: "Crypto" })).toBeDefined();
		expect(container.textContent).toContain("Global liquidity");

		// State badges
		expect(container.textContent).toContain("Defensive");
		expect(container.textContent).toContain("Risk-On");
		expect(container.textContent).toContain("Selective");

		// Factor labels
		expect(container.textContent).toContain("Price vs 200D MA");
		expect(container.textContent).toContain("BTC vs 200D MA");
	});

	it("opens and closes factor note popover when factor button is clicked", () => {
		const { getByText, queryByText, container } = render(
			<OverviewRegimes
				globalRegime={mockGlobalRegime}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={mockCryptoRegime}
			/>,
		);

		// Click on factor button
		const factorBtn = getByText("Price vs 200D MA").closest("button")!;
		expect(factorBtn.getAttribute("aria-expanded")).toBe("false");
		expect(factorBtn.getAttribute("aria-controls")).toBe("factor-detail-ihsg");

		fireEvent.click(factorBtn);

		// Button now expanded
		expect(factorBtn.getAttribute("aria-expanded")).toBe("true");

		// Detail container appears as semantic section
		const detailRegion = container.querySelector("section#factor-detail-ihsg");
		expect(detailRegion).not.toBeNull();
		expect(container.textContent).toContain(
			"Trading below structural long-term average",
		);

		// Click close button
		const closeBtn = getByText("Close");
		fireEvent.click(closeBtn);

		// Detail container is dismissed
		expect(
			queryByText("Trading below structural long-term average"),
		).toBeNull();
		expect(factorBtn.getAttribute("aria-expanded")).toBe("false");
	});

	it("renders Asymmetry Zone banner when asymmetryZone is active", () => {
		const regimeWithAsymmetry: MarketRegimeScore = {
			...mockCryptoRegime,
			asymmetryZone: {
				type: "accumulation",
				title: "Accumulation zone",
				description: "Bitcoin is at a historic valuation floor (MVRV <= 1.0)",
			},
		};

		const { container } = render(
			<OverviewRegimes
				globalRegime={mockGlobalRegime}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={regimeWithAsymmetry}
			/>,
		);

		expect(container.textContent).toContain("Accumulation zone");
		expect(container.textContent).toContain(
			"Bitcoin is at a historic valuation floor",
		);
	});

	it("supports top-down section splitting (global vs markets) with causal summary", () => {
		const { container, queryByRole } = render(
			<OverviewRegimes
				section="global"
				globalRegime={mockGlobalRegime}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={mockCryptoRegime}
			/>,
		);
		expect(container.textContent).toContain("Macro & economy");
		expect(queryByRole("heading", { name: "IHSG" })).toBeNull();

		const { container: marketsContainer } = render(
			<OverviewRegimes
				section="markets"
				globalRegime={mockGlobalRegime}
				ihsgRegime={{
					...mockIhsgRegime,
					causalSummary: "Tight global liquidity caps IHSG.",
				}}
				cryptoRegime={mockCryptoRegime}
			/>,
		);
		expect(marketsContainer.textContent).toContain("Market regimes");
		expect(marketsContainer.textContent).toContain(
			"Tight global liquidity caps IHSG.",
		);
	});

	it("syncs card badge to effective permission state and renders 1D score deltas", () => {
		const { container, queryAllByText } = render(
			<OverviewRegimes
				section="markets"
				globalRegime={mockGlobalRegime}
				ihsgRegime={mockIhsgRegime}
				cryptoRegime={mockCryptoRegime}
				permissions={{
					ihsg: { mandate: { state: "selective" } },
					crypto: { mandate: { state: "defensive" } },
				}}
				previous={{
					asOf: "2026-12-11T00:00:00Z",
					regime: "selective",
					score: 65,
					scores: { global: 40, ihsg: 65, crypto: 58 },
				}}
			/>,
		);
		expect(container.textContent).toContain("1-day-27 pts");
		expect(container.textContent).toContain("1-day+14 pts");
		expect(container.textContent).toContain("Defensive");
		expect(queryAllByText("Risk-On")).toHaveLength(0);
	});

	it("renders Early recovery watch callout and collapsible Leading pulse disclosure", () => {
		const { container } = render(
			<OverviewRegimes
				section="markets"
				globalRegime={mockGlobalRegime}
				ihsgRegime={{
					...mockIhsgRegime,
					leading: {
						bias: "early_recovery",
						score: 74,
						label: "Early recovery watch",
						summary:
							"3 leading signals turned constructive while IHSG remains defensive.",
						signals: [
							{
								key: "big4_banks_20d",
								label: "Big-4 Banks (> 20D MA)",
								valueStr: "4/4 banks > 20D",
								direction: "bullish",
								note: "Banking leaders reclaiming 20D pivot.",
							},
						],
					},
				}}
				cryptoRegime={mockCryptoRegime}
			/>,
		);
		expect(container.textContent).toContain("Early recovery watch");
		expect(container.textContent).toContain(
			"Leading pulse: Early recovery watch (74/100)",
		);
		expect(container.textContent).toContain("4/4 banks > 20D");
	});
});
