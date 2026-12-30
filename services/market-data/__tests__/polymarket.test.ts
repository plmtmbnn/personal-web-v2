import { describe, expect, it } from "vitest";
import { parsePolymarketFedEvents } from "../polymarket";

describe("parsePolymarketFedEvents", () => {
	it("parses and normalizes active FOMC decision probabilities", () => {
		const parsed = parsePolymarketFedEvents(
			[
				{
					title: "Fed decision in January?",
					slug: "fed-decision-january-2027",
					endDate: "2027-01-28T00:00:00Z",
					volume: 2_500_000,
					markets: [
						{
							groupItemTitle: "25 bps decrease",
							outcomes: '["Yes","No"]',
							outcomePrices: '["0.32","0.68"]',
						},
						{
							groupItemTitle: "No change",
							outcomes: '["Yes","No"]',
							outcomePrices: '["0.65","0.35"]',
						},
						{
							groupItemTitle: "25 bps increase",
							outcomes: '["Yes","No"]',
							outcomePrices: '["0.03","0.97"]',
						},
					],
				},
			],
			"2026-12-30T12:00:00Z",
		);
		expect(parsed).not.toBeNull();
		expect(parsed?.cutProbPct).toBe(32);
		expect(parsed?.holdProbPct).toBe(65);
		expect(parsed?.hikeProbPct).toBe(3);
	});

	it("rejects events whose outcome probabilities fail the sum guard", () => {
		const parsed = parsePolymarketFedEvents(
			[
				{
					title: "Fed decision in January?",
					endDate: "2027-01-28T00:00:00Z",
					volume: 1_000_000,
					markets: [
						{
							groupItemTitle: "25 bps decrease",
							outcomes: '["Yes","No"]',
							outcomePrices: '["0.20","0.80"]',
						},
						{
							groupItemTitle: "No change",
							outcomes: '["Yes","No"]',
							outcomePrices: '["0.20","0.80"]',
						},
					],
				},
			],
			"2026-12-30T12:00:00Z",
		);
		expect(parsed).toBeNull();
	});
});
