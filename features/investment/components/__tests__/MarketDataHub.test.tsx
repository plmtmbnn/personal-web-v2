import { describe, expect, it, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import MarketDataHub, { formatFlowAmount } from "../MarketDataHub";
import type { InvestmentCompassData } from "../../types";

vi.mock("framer-motion", () => ({
	motion: new Proxy(
		{},
		{
			get: (_target, prop: string) => {
				return ({
					children,
					className,
				}: {
					children?: React.ReactNode;
					className?: string;
				}) => {
					const Tag = prop as keyof React.JSX.IntrinsicElements;
					return <Tag className={className}>{children}</Tag>;
				};
			},
		},
	),
	AnimatePresence: ({ children }: { children?: React.ReactNode }) => (
		<>{children}</>
	),
	useReducedMotion: () => false,
}));

function createMockData(
	overrides: Partial<InvestmentCompassData> = {},
): InvestmentCompassData {
	return {
		sentiment: {
			traditional: {
				fear_and_greed: {
					score: 55,
					rating: "greed",
					timestamp: "2026-10-03T12:00:00Z",
					previous_close: 52,
					previous_1_week: 50,
					previous_1_month: 48,
					previous_1_year: 45,
				},
				fear_and_greed_historical: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				market_momentum_sp500: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				market_momentum_sp125: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				stock_price_strength: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				stock_price_breadth: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				put_call_options: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				market_volatility_vix: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				market_volatility_vix_50: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				junk_bond_demand: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
				safe_haven_demand: {
					timestamp: 1727956800,
					score: 55,
					rating: "greed",
					data: [],
				},
			},
			crypto: null,
		},
		markets: {
			quotes: {
				SPX: {
					symbol: ".SPX",
					name: "S&P 500",
					last: 5800,
					change: 15,
					changePct: 0.26,
					open: 5800,
					high: 5800,
					low: 5800,
					previousClose: 5785,
					high52w: null,
					low52w: null,
					currency: "USD",
					lastTime: "2026-10-03",
					marketStatus: "OPEN",
					source: "cnbc",
				},
				JKSE: {
					symbol: "^JKSE",
					name: "IHSG",
					last: 7500,
					change: -20,
					changePct: -0.27,
					open: 7500,
					high: 7500,
					low: 7500,
					previousClose: 7520,
					high52w: 7900,
					low52w: 7000,
					currency: "IDR",
					lastTime: "2026-10-03",
					marketStatus: "OPEN",
					source: "yahoo",
				},
				USDIDR: {
					symbol: "IDR=X",
					name: "USD/IDR",
					last: 15600,
					change: 25,
					changePct: 0.16,
					open: 15575,
					high: 15620,
					low: 15550,
					previousClose: 15575,
					high52w: null,
					low52w: null,
					currency: "IDR",
					lastTime: "2026-10-03",
					marketStatus: "OPEN",
					source: "yahoo",
				},
				BTC: {
					symbol: "BTC-USD",
					name: "Bitcoin",
					last: 62000,
					change: 1000,
					changePct: 1.64,
					open: 61000,
					high: 62500,
					low: 60800,
					previousClose: 61000,
					high52w: 73750,
					low52w: 25000,
					currency: "USD",
					lastTime: "2026-10-03",
					marketStatus: "OPEN",
					source: "yahoo",
				},
			},
			history: {
				"^JKSE": {
					symbol: "^JKSE",
					interval: "1d",
					points: [
						{ t: 1725148800, c: 7200 },
						{ t: 1726012800, c: 7400 },
						{ t: 1727956800, c: 7500 },
					],
				},
				"BTC-USD": {
					symbol: "BTC-USD",
					interval: "1d",
					points: [
						{ t: 1725148800, c: 50000 },
						{ t: 1726012800, c: 58000 },
						{ t: 1727956800, c: 62000 },
					],
				},
			},
			cryptoFlows: {
				totalStablecoinSupplyUsd: 170000000000,
				stablecoin30dChangePct: 2.5,
				btcFundingRate8hPct: 0.008,
				btcOpenInterestUsd: 35000000000,
				updatedAt: 1727956800,
			},
			cryptoGlobal: {
				totalMarketCapUsd: 2300000000000,
				totalVolumeUsd: 75000000000,
				marketCapChange24hPct: 1.2,
				btcDominance: 56.4,
				ethDominance: 14.2,
				updatedAt: 1727956800,
			},
			macro: {
				FEDFUNDS: {
					id: "FEDFUNDS",
					name: "Federal Funds Rate",
					frequency: "Monthly",
					units: "Percent",
					data: [{ date: "2026-09-01", value: 4.83 }],
				},
				IRLTLT01IDM156N: {
					id: "IRLTLT01IDM156N",
					name: "Indonesia 10Y Yield",
					frequency: "Monthly",
					units: "Percent",
					data: [{ date: "2026-09-01", value: 6.85 }],
				},
			},
		},
		sources: {
			cnn: { ok: true, label: "CNN" },
			cryptoFng: { ok: true, label: "Crypto" },
			quotes: { ok: true, label: "Quotes" },
			coingecko: { ok: true, label: "CoinGecko" },
			fred: { ok: true, label: "FRED" },
		},
		fetchedAt: "2026-10-03T12:00:00Z",
		...overrides,
	};
}

describe("MarketDataHub Component", () => {
	it("moves tab focus and selection with arrow, Home and End keys", () => {
		const { getAllByRole } = render(<MarketDataHub data={createMockData()} />);
		const [global, indonesia, crypto] = getAllByRole("tab");
		expect(global.tabIndex).toBe(0);
		expect(indonesia.tabIndex).toBe(-1);
		global.focus();
		fireEvent.keyDown(global, { key: "ArrowRight" });
		expect(document.activeElement).toBe(indonesia);
		expect(indonesia.getAttribute("aria-selected")).toBe("true");
		expect(global.tabIndex).toBe(-1);
		fireEvent.keyDown(indonesia, { key: "End" });
		expect(document.activeElement).toBe(crypto);
		fireEvent.keyDown(crypto, { key: "ArrowRight" });
		expect(document.activeElement).toBe(global);
		fireEvent.keyDown(global, { key: "ArrowLeft" });
		expect(document.activeElement).toBe(crypto);
		fireEvent.keyDown(crypto, { key: "Home" });
		expect(document.activeElement).toBe(global);
	});
	it("uses normalized BI indicators and links to External checks in Indonesia tab", () => {
		const data = createMockData();
		data.markets.macro.BI_POLICY_RATE = {
			id: "BI_POLICY_RATE",
			name: "BI Rate",
			units: "Percent",
			frequency: "Policy decisions",
			data: [{ date: "2026-11-18", value: 6 }],
		};
		data.markets.macro.ID_CPI_YOY = {
			id: "ID_CPI_YOY",
			name: "CPI YoY",
			units: "Percent",
			frequency: "Monthly",
			data: [{ date: "2026-09-01", value: 3.28 }],
		};
		const { container, getByRole } = render(<MarketDataHub data={data} />);
		fireEvent.click(getByRole("tab", { name: "Indonesia" }));
		expect(container.textContent).toContain("BI Policy Rate");
		expect(container.textContent).toContain("6.00%");
		expect(container.textContent).toContain("+2.72%");
		expect(container.textContent).toContain("External checks (5)");
		expect(container.textContent).not.toContain("6.85%");
	});
	it("renders terminal navigation and default active tab (Global)", () => {
		const data = createMockData();
		const { container, getByRole } = render(<MarketDataHub data={data} />);

		expect(container.textContent).toContain("04 / Market data");
		expect(container.textContent).toContain("Global");
		expect(container.textContent).toContain("Indonesia");
		expect(container.textContent).toContain("Crypto");

		// WAI-ARIA tab semantics
		const tablist = container.querySelector('[role="tablist"]');
		expect(tablist).not.toBeNull();
		const activeTab = tablist?.querySelector(
			'[role="tab"][aria-selected="true"]',
		);
		expect(activeTab?.textContent).toContain("Global");
		expect(activeTab?.getAttribute("aria-controls")).toBe("tabpanel-macro");

		// Switch to Indonesia tab and verify IDX metrics
		fireEvent.click(getByRole("tab", { name: "Indonesia" }));
		expect(container.textContent).toContain("200-Day Moving Average");
		expect(container.textContent).toContain("Sector bellwethers");
		expect(container.textContent).toContain("Big-4 banks breadth");
	});

	it("displays --- instead of dummy yield when 10Y yield data is null", () => {
		const base = createMockData();
		const noYieldData: InvestmentCompassData = {
			...base,
			markets: {
				...base.markets,
				macro: {
					...base.markets.macro,
					IRLTLT01IDM156N:
						undefined as unknown as (typeof base.markets.macro)["IRLTLT01IDM156N"],
				},
			},
		};
		const { container, getByRole } = render(
			<MarketDataHub data={noYieldData} />,
		);
		fireEvent.click(getByRole("tab", { name: "Indonesia" }));
		expect(container.textContent).toContain("---");
		expect(container.textContent).not.toContain("6.85%");
	});

	it("switches to Crypto tab and displays calibrated 63.0% adjusted dominance ceiling", () => {
		const data = createMockData();
		const { getByRole, container } = render(<MarketDataHub data={data} />);

		fireEvent.click(getByRole("tab", { name: "Crypto" }));

		expect(container.textContent).toContain("Crypto");
		expect(container.textContent).toContain("Bitcoin MVRV Valuation");
		expect(container.textContent).toContain("Stablecoin 30D Net Issuance");
		expect(container.textContent).toContain("63.0%");
		expect(container.textContent).toContain("0% score weight");
		expect(container.textContent).toContain("External checks (3)");
	});

	it("switches to Global tab and displays Regional Transmission Pulse", () => {
		const data = createMockData();
		const { getByRole, container } = render(<MarketDataHub data={data} />);

		fireEvent.click(getByRole("tab", { name: "Global" }));

		expect(container.textContent).toContain("Global markets");
		expect(container.textContent).toContain("Contagion Monitor");
		expect(container.textContent).toContain("S&P 500");
		expect(container.textContent).toContain("Nasdaq Composite");
		expect(container.textContent).toContain("Hang Seng");
		expect(container.textContent).toContain("CBOE VIX");
		expect(container.textContent).toContain("USD / CNY");
		expect(container.textContent).toContain("Copper / Gold Ratio");
	});

	describe("Amount Formatting (formatFlowAmount & Foreign Flow)", () => {
		it("formats trillion-level amounts in T with 2 decimals and billion-level in B with 1 decimal", () => {
			expect(formatFlowAmount(7418700000000)).toBe("7.42T");
			expect(formatFlowAmount(-7418700000000)).toBe("7.42T");
			expect(formatFlowAmount(2153000000000)).toBe("2.15T");
			expect(formatFlowAmount(-2153000000000)).toBe("2.15T");
			expect(formatFlowAmount(450000000000)).toBe("450.0B");
			expect(formatFlowAmount(150000000)).toBe("150.0M");
		});

		it("renders net foreign flow amounts formatted in T with proper +/- signs", () => {
			const base = createMockData();
			const testData: InvestmentCompassData = {
				...base,
				markets: {
					...base.markets,
					ihsgFlows: {
						asOf: "2026-10-20",
						streakDays: -5,
						netBuySell1dIdr: -2153000000000,
						netBuySell5dIdr: -7418700000000,
					},
				},
			};

			const { container, getByRole } = render(
				<MarketDataHub data={testData} />,
			);
			fireEvent.click(getByRole("tab", { name: "Indonesia" }));
			expect(container.textContent).toContain("-Rp 2.15T");
			expect(container.textContent).toContain("-Rp 7.42T");
			expect(container.textContent).not.toContain("7418.7B");
			expect(container.textContent).not.toContain("2153.0B");
			expect(container.textContent).toContain("5-Day Net Outflow Streak");
			expect(container.textContent).not.toContain("-5-Day Net Outflow Streak");
		});

		it("renders positive trillion flows with +Rp sign", () => {
			const base = createMockData();
			const testData: InvestmentCompassData = {
				...base,
				markets: {
					...base.markets,
					ihsgFlows: {
						asOf: "2026-10-20",
						streakDays: 4,
						netBuySell1dIdr: 2153000000000,
						netBuySell5dIdr: 7418700000000,
					},
				},
			};

			const { container, getByRole } = render(
				<MarketDataHub data={testData} />,
			);
			fireEvent.click(getByRole("tab", { name: "Indonesia" }));
			expect(container.textContent).toContain("+Rp 2.15T");
			expect(container.textContent).toContain("+Rp 7.42T");
			expect(container.textContent).toContain("+4-Day Net Inflow Streak");
		});
	});
});
