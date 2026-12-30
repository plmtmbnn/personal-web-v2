import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { refreshInvestmentCompass } from "../../server-actions";
import type { InvestmentCompassData } from "../../types";
import InvestmentCompassView from "../View";

vi.mock("../../server-actions", () => ({ refreshInvestmentCompass: vi.fn() }));
vi.mock("../../lib/engine/index", () => ({ computeCompass: () => null }));
vi.mock("../MarketDataHub", () => ({ default: () => null }));
vi.mock("../EventCalendar", () => ({ default: () => null }));

const data: InvestmentCompassData = {
	sentiment: { crypto: null },
	markets: { quotes: {}, macro: {}, cryptoGlobal: null },
	sources: { fred: { ok: true, label: "FRED Macro" } },
	fetchedAt: "2026-11-18T12:00:00Z",
};

afterEach(() => vi.restoreAllMocks());

describe("InvestmentCompassView", () => {
	it("focuses source details and returns focus to the trigger on Escape", () => {
		const { getByRole, queryByRole } = render(
			<InvestmentCompassView initialData={data} />,
		);
		const trigger = getByRole("button", { name: /Sources: Current/ });
		fireEvent.click(trigger);
		expect(getByRole("dialog", { name: "Data sources" })).toBeDefined();
		expect(document.activeElement).toBe(
			getByRole("button", { name: "Close data sources" }),
		);
		fireEvent.keyDown(window, { key: "Escape" });
		expect(queryByRole("dialog")).toBeNull();
		expect(document.activeElement).toBe(trigger);
		expect(trigger.getAttribute("aria-expanded")).toBe("false");
	});

	it("keeps loaded data after a failed refresh and allows retry", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.mocked(refreshInvestmentCompass)
			.mockRejectedValueOnce(new Error("Provider timeout"))
			.mockResolvedValueOnce(data);
		const { getByRole, queryByRole, getByText } = render(
			<InvestmentCompassView initialData={data} />,
		);
		fireEvent.click(getByRole("button", { name: "Refresh market data" }));
		await waitFor(() =>
			expect(getByRole("alert").textContent).toContain(
				"Showing the last loaded data.",
			),
		);
		expect(getByText(/Updated 18\/11\/2026/)).toBeDefined();
		fireEvent.click(getByRole("button", { name: "Retry" }));
		await waitFor(() => expect(queryByRole("alert")).toBeNull());
		expect(refreshInvestmentCompass).toHaveBeenCalledTimes(2);
	});

	it("surfaces degraded sources first, filters to issues with readable labels, and refreshes from inside the dialog", async () => {
		const partialData: InvestmentCompassData = {
			...data,
			sources: {
				quotes: {
					ok: true,
					status: "current",
					label: "Global Quotes",
					evidence: {
						SPX: {
							provider: "cnbc",
							origin: "live",
							status: "current",
							asOf: "2026-11-18T12:00:00Z",
							retrievedAt: "2026-11-18T12:00:00Z",
						},
					},
				},
				fred: {
					ok: true,
					stale: true,
					status: "partial",
					label: "FRED Macro",
					evidence: {
						DGS10: {
							provider: "FRED",
							origin: "live",
							status: "current",
							asOf: "2026-11-18T00:00:00Z",
							retrievedAt: "2026-11-18T12:00:00Z",
						},
						BAMLH0A0HYM2: {
							provider: "FRED",
							origin: "unknown",
							status: "missing",
							reason: "FRED HTTP 429",
							asOf: null,
							retrievedAt: null,
						},
					},
				},
			},
		};
		vi.mocked(refreshInvestmentCompass).mockResolvedValueOnce(partialData);

		const { getByRole, getByText, queryByText } = render(
			<InvestmentCompassView initialData={partialData} />,
		);

		fireEvent.click(getByRole("button", { name: /Sources: Partial \(1\)/ }));
		expect(getByRole("dialog", { name: "Data sources" })).toBeDefined();
		expect(
			getByText("1 of 2 feed groups current, 1 needing attention."),
		).toBeDefined();

		fireEvent.click(getByRole("button", { name: "Issues (1)" }));
		expect(getByText("US High Yield Credit Spread")).toBeDefined();
		expect(getByText("FRED HTTP 429")).toBeDefined();
		expect(queryByText("Global Quotes")).toBeNull();

		fireEvent.click(getByRole("button", { name: "Refresh" }));
		await waitFor(() =>
			expect(refreshInvestmentCompass).toHaveBeenCalledTimes(1),
		);
	});
});
