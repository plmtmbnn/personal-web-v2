import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SwingShortlist from "../components/dashboard/SwingShortlist";
import type { SwingScanResponse } from "../utils/idx-research";

vi.mock("recharts", () => ({
	ResponsiveContainer: () => null,
	Line: () => null,
	LineChart: () => null,
	ReferenceLine: () => null,
	Tooltip: () => null,
	XAxis: () => null,
	YAxis: () => null,
}));

const scan: SwingScanResponse = {
	closeSession: "2026-11-23",
	openingSession: "2026-11-24",
	reason: null,
	candidates: [
		{
			symbol: "TEST",
			close: 1010,
			pivot: 1000,
			entryLow: 1005,
			entryHigh: 1020,
			stop: 980,
			target: 1150,
			resistance: 1155,
			resistanceSession: "2026-10-02",
			breakoutVolume: 1.8,
			medianTurnover: 6_350_000_000,
			netRAtClose: 2.85,
			netRAtCap: 2.14,
			chart: [{ session: "2026-11-23", close: 1010 }],
		},
	],
};

describe("Opening shortlist", () => {
	it("shows executable levels and discloses the evidence from either layout", () => {
		render(<SwingShortlist scan={scan} />);
		const table = within(screen.getByRole("table"));
		const card = within(screen.getByRole("list"));
		expect(table.getByText("Rp 1.005 to Rp 1.020")).toBeTruthy();
		expect(table.getByText("2.14R")).toBeTruthy();
		const desktop = table.getByRole("button", { name: /TEST/ });
		fireEvent.click(desktop);
		expect(desktop.getAttribute("aria-expanded")).toBe("true");
		expect(table.getByText("20-session median turnover")).toBeTruthy();
		const mobile = card.getByRole("button", { name: /TEST/ });
		fireEvent.click(mobile);
		expect(mobile.getAttribute("aria-expanded")).toBe("true");
		expect(card.getByText("Rp 6.350.000.000")).toBeTruthy();
		expect(desktop.getAttribute("aria-expanded")).toBe("false");
	});

	it("shows why a scan is blocked and distinguishes a valid empty result", () => {
		const { rerender } = render(
			<SwingShortlist
				scan={{
					...scan,
					candidates: [],
					reason: "Waiting for Compass permission.",
				}}
			/>,
		);
		expect(screen.getByRole("status").textContent).toBe(
			"Waiting for Compass permission.",
		);
		rerender(<SwingShortlist scan={{ ...scan, candidates: [] }} />);
		expect(screen.getByRole("status").textContent).toBe(
			"No qualifying breakouts",
		);
	});

	it("shows Compass IHSG condition banner, developing watchlist, quick lookup autocomplete, and plan trigger", () => {
		const onPlanTrade = vi.fn();
		const onInspectTicker = vi.fn();
		render(
			<SwingShortlist
				onPlanTrade={onPlanTrade}
				onInspectTicker={onInspectTicker}
				availableTickers={[
					{
						symbol: "BBCA",
						name: "Bank Central Asia",
						close: 9900,
						changePct: 1.5,
					},
					{
						symbol: "BMRI",
						name: "Bank Mandiri",
						close: 6400,
						changePct: -0.5,
					},
				]}
				scan={{
					...scan,
					compassCondition: {
						state: "defensive",
						score: 38,
						headline: "Rupiah pressure",
						riskPerTradePct: 0,
						maxExposurePct: 0,
						isTradingLocked: true,
						message: "Defensive (38/100): Rupiah pressure.",
					},
					developing: [
						{
							symbol: "BBCA",
							sector: "Banking",
							close: 9900,
							pivot: 10000,
							stop: 9600,
							percentile: 85,
							volumeDryUp: 0.65,
							distanceToPivotPct: 1.01,
							foreignNet5d: 120_000_000_000,
						},
					],
				}}
			/>,
		);
		expect(
			screen.getByText("Defensive (38/100): Rupiah pressure."),
		).toBeTruthy();
		expect(screen.getByText("Developing watchlist (near pivot)")).toBeTruthy();
		expect(screen.getByText("BBCA")).toBeTruthy();
		const input = screen.getByLabelText("Inspect any IDX ticker");
		fireEvent.focus(input);
		fireEvent.change(input, { target: { value: "mandiri" } });
		const listbox = screen.getByRole("listbox", {
			name: "IDX ticker suggestions",
		});
		expect(within(listbox).getByText("Bank Mandiri")).toBeTruthy();
		fireEvent.mouseDown(within(listbox).getByRole("option", { name: /BMRI/ }));
		expect(onInspectTicker).toHaveBeenCalledWith("BMRI");
		expect(screen.queryByRole("listbox")).toBeNull();
		const table = within(screen.getByRole("table"));
		fireEvent.click(table.getByRole("button", { name: /TEST/ }));
		fireEvent.click(table.getByRole("button", { name: /Plan in simulator/ }));
		expect(onPlanTrade).toHaveBeenCalledWith(scan.candidates[0]);
	});
});
