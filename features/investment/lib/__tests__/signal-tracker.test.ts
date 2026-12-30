import { describe, expect, it } from "vitest";
import {
	evaluateCatalystReactionFailures,
	reconcileActiveSignals,
} from "../signal-tracker";
import type { InvestmentCompassData, MarketRegimeScore } from "../../types";

function stubRegime(
	id: "global" | "ihsg" | "crypto",
	score: number,
	headline: string,
): MarketRegimeScore {
	return {
		id,
		title: id,
		marketName: id,
		state: score >= 70 ? "risk_on" : score >= 45 ? "selective" : "defensive",
		score,
		coverage: 1,
		headline,
		diagnosis: headline,
		tone: "neutral",
		factors: [],
		contextFlags: [],
	};
}

describe("signal-tracker", () => {
	it("detects thesis strengthening and falsification across snapshots", () => {
		const initial = reconcileActiveSignals(
			undefined,
			{
				global: stubRegime("global", 68, "Mixed"),
				ihsg: stubRegime("ihsg", 72, "Uptrend"),
				crypto: stubRegime("crypto", 40, "Soft"),
			},
			"2026-12-28T00:00:00Z",
			"Expansion",
		);
		expect(initial.find((s) => s.id === "global_liquidity")?.status).toBe(
			"active",
		);

		const updated = reconcileActiveSignals(
			initial,
			{
				global: stubRegime("global", 80, "Expanding"),
				ihsg: stubRegime("ihsg", 35, "Breakdown"),
				crypto: stubRegime("crypto", 38, "Weak"),
			},
			"2026-12-29T00:00:00Z",
			"Contraction",
		);
		expect(updated.find((s) => s.id === "global_liquidity")?.status).toBe(
			"strengthened",
		);
		expect(updated.find((s) => s.id === "idx_breadth_structure")?.status).toBe(
			"falsified",
		);
		expect(updated.find((s) => s.id === "us_macro_cycle")?.status).toBe(
			"falsified",
		);
	});

	it("flags good-news-ignored when SPX drops sharply after a dovish 2Y move", () => {
		const points = Array.from({ length: 30 }, (_, i) => ({
			t: Date.UTC(2026, 11, 1 + i) / 1000,
			c: i < 25 ? 5000 + (i % 2) * 10 : 5000 - (i - 24) * 90,
		}));
		const data = {
			fetchedAt: "2026-12-28T12:00:00Z",
			sentiment: { crypto: null },
			markets: {
				quotes: {},
				cryptoGlobal: null,
				macro: {
					DGS2: {
						id: "DGS2",
						name: "2Y",
						frequency: "Daily",
						units: "%",
						data: [
							{ date: "2026-12-20", value: 4.2 },
							{ date: "2026-12-22", value: 4.15 },
							{ date: "2026-12-24", value: 4.05 },
							{ date: "2026-12-26", value: 3.9 },
						],
					},
				},
				history: {
					"^GSPC": { symbol: "^GSPC", interval: "1d", points },
				},
			},
			sources: {},
		} as unknown as InvestmentCompassData;

		const alerts = evaluateCatalystReactionFailures(data, [
			{
				id: "fomc-2026-12",
				date: "2026-12-25",
				title: "FOMC Rate Decision",
				market: "US",
				impact: "Critical",
				notes: "",
				verified: true,
				source: "https://federalreserve.gov",
			},
		]);
		expect(alerts.length).toBeGreaterThanOrEqual(1);
		expect(alerts[0].title).toContain("good news ignored");
	});
});
