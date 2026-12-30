import { describe, expect, it } from "vitest";
import { quoteIsCurrent } from "@/services/market-data/registry";
import { applyMarketProvenance, currentMarketInputs } from "../provenance";
import { INSTRUMENTS } from "../../data/instruments";
import type { InvestmentCompassData } from "../../types";
import type { MarketQuote } from "@/services/market-data/types";

const now = "2026-11-18T12:00:00Z";
function fixture(): InvestmentCompassData {
	const quote = {
		last: 100,
		lastTime: now,
		source: "yahoo",
		origin: "live",
	} as MarketQuote;
	return {
		fetchedAt: now,
		sentiment: { crypto: null },
		sources: {},
		markets: {
			quotes: Object.fromEntries([
				...INSTRUMENTS.map(({ id }) => [id, quote]),
				["RETIRED", { ...quote, lastTime: "2026-10-01" }],
			]),
			macro: {},
			cryptoGlobal: null,
		},
	};
}

describe("Expected market evidence", () => {
	it("keeps September FRED monthly observations current on November 18 without changing their dates", () => {
		const data = fixture();
		for (const id of ["CPIAUCSL", "PCEPILFE", "M2SL"])
			data.markets.macro[id] = {
				id,
				name: id,
				frequency: "Daily",
				units: "Percent",
				origin: "live",
				retrievedAt: now,
				data: [{ date: "2026-09-01", value: 3 }],
			};
		applyMarketProvenance(data);
		for (const id of ["CPIAUCSL", "PCEPILFE", "M2SL"]) {
			expect(data.sources.fred.evidence?.[id]).toMatchObject({
				status: "current",
				asOf: "2026-09-01T00:00:00.000Z",
				periodEnd: "2026-09-30",
			});
			expect(currentMarketInputs(data).markets.macro[id].data[0].date).toBe(
				"2026-09-01",
			);
		}
	});
	it("still rejects expired monthly data and stale daily yields", () => {
		const data = fixture();
		data.markets.macro.CPIAUCSL = {
			id: "CPIAUCSL",
			name: "CPI",
			frequency: "Monthly",
			units: "Percent",
			retrievedAt: now,
			data: [{ date: "2026-07-01", value: 3 }],
		};
		data.markets.macro.DGS10 = {
			id: "DGS10",
			name: "10Y",
			frequency: "Daily",
			units: "Percent",
			data: [{ date: "2026-11-01", value: 4 }],
		};
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.CPIAUCSL.status).toBe("stale");
		expect(data.sources.fred.evidence?.DGS10.status).toBe("stale");
		expect(data.sources.fred.evidence?.DGS10.periodEnd).toBeUndefined();
	});
	it("does not turn a future monthly observation into current evidence", () => {
		const data = fixture();
		data.markets.macro.CPIAUCSL = {
			id: "CPIAUCSL",
			name: "CPI",
			frequency: "Monthly",
			units: "Percent",
			data: [{ date: "2026-12-01", value: 3 }],
		};
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.CPIAUCSL.status).toBe("invalid");
	});
	it("ignores retired quotes but counts missing registered instruments", () => {
		const data = fixture();
		applyMarketProvenance(data);
		expect(data.sources.quotes.status).toBe("current");
		expect(data.sources.quotes.evidence?.RETIRED).toBeUndefined();
		delete data.markets.quotes.BTC;
		applyMarketProvenance(data);
		expect(data.sources.quotes.status).toBe("partial");
		expect(data.sources.quotes.evidence?.BTC.status).toBe("missing");
	});
	it("distinguishes stale observations from an unavailable endpoint", () => {
		const data = fixture();
		data.markets.ihsgFlows = { asOf: "2026-11-17", origin: "cache" };
		applyMarketProvenance(data);
		expect(data.sources.idxFlows.status).toBe("stale");
		expect(data.sources.idxFlows.evidence?.session.reason).toContain(
			"2026-11-18",
		);
		expect(data.sources.defillama.status).toBe("unavailable");
		expect(currentMarketInputs(data).markets.ihsgFlows).toBeNull();
	});
	it("preserves monthly CPI periods and evaluates freshness at period end", () => {
		const data = fixture();
		data.markets.macro.ID_CPI_YOY = {
			id: "ID_CPI_YOY",
			name: "CPI YoY",
			frequency: "Monthly",
			units: "Percent",
			provider: "Bank Indonesia",
			observationPeriodEnd: "2026-09-30",
			data: [{ date: "2026-09-01", value: 3.28 }],
		};
		applyMarketProvenance(data);
		expect(data.sources.indonesiaMacro.evidence?.ID_CPI_YOY.status).toBe(
			"current",
		);
		expect(
			currentMarketInputs(data).markets.macro.ID_CPI_YOY.data[0].date,
		).toBe("2026-09-01");
	});
	it("records actual fetch failure reasons without counting missing FRED series as current", () => {
		const data = fixture();
		data.fetchFailures = { DGS10: "FRED HTTP 429" };
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.DGS10.reason).toBe("FRED HTTP 429");
		expect(data.sources.fred.ok).toBe(false);
	});
	it("preserves idxResearchBreadth when idxFlows is current and clears it when stale", () => {
		const breadth = {
			above50: 42,
			covered50: 100,
			above200: 30,
			covered200: 100,
			developingCount: 4,
			confirmedCount: 2,
			total: 100,
			session: "2026-11-18",
		};
		const currentData = fixture();
		currentData.markets.ihsgFlows = {
			asOf: "2026-11-18",
			origin: "live",
			retrievedAt: now,
		};
		currentData.markets.idxResearchBreadth = breadth;
		applyMarketProvenance(currentData);
		expect(currentMarketInputs(currentData).markets.idxResearchBreadth).toEqual(
			breadth,
		);

		const staleData = fixture();
		staleData.markets.ihsgFlows = { asOf: "2026-11-17", origin: "cache" };
		staleData.markets.idxResearchBreadth = breadth;
		applyMarketProvenance(staleData);
		expect(
			currentMarketInputs(staleData).markets.idxResearchBreadth,
		).toBeNull();

		const mismatchedData = fixture();
		mismatchedData.markets.ihsgFlows = {
			asOf: "2026-11-18",
			origin: "live",
			retrievedAt: now,
		};
		mismatchedData.markets.idxResearchBreadth = {
			...breadth,
			session: "2026-11-16",
		};
		applyMarketProvenance(mismatchedData);
		expect(
			currentMarketInputs(mismatchedData).markets.idxResearchBreadth,
		).toBeNull();
	});

	it("keeps JKSE and .JK quotes current across multi-day IDX holidays when matching latest completed BEI session", () => {
		const holidayData = fixture();
		// 2026-12-24/25 are BEI Christmas holidays and 26/27 are weekend; latest session is 2026-12-23
		holidayData.fetchedAt = "2026-12-27T14:10:14Z";
		const idxQuote = {
			last: 7100,
			lastTime: "2026-12-23T09:00:00Z",
			source: "yahoo",
			origin: "backup",
		} as MarketQuote;
		for (const inst of INSTRUMENTS) {
			holidayData.markets.quotes[inst.id] =
				inst.id === "JKSE" || inst.id === "ID10Y" || inst.id.endsWith(".JK")
					? idxQuote
					: ({
							last: 100,
							lastTime: holidayData.fetchedAt,
							source: "cnbc",
							origin: "live",
						} as MarketQuote);
		}
		expect(quoteIsCurrent("JKSE", idxQuote, holidayData.fetchedAt)).toBe(true);
		expect(quoteIsCurrent("ID10Y", idxQuote, holidayData.fetchedAt)).toBe(true);
		expect(quoteIsCurrent("BBCA.JK", idxQuote, holidayData.fetchedAt)).toBe(
			true,
		);
		applyMarketProvenance(holidayData);
		expect(holidayData.sources.quotes.status).toBe("current");
		expect(holidayData.sources.quotes.evidence?.JKSE).toMatchObject({
			status: "current",
			reason: undefined,
		});
		expect(holidayData.sources.quotes.evidence?.ID10Y).toMatchObject({
			status: "current",
			reason: undefined,
		});
		expect(holidayData.sources.quotes.evidence?.["BBCA.JK"]).toMatchObject({
			status: "current",
			reason: undefined,
		});

		// Once Monday 2026-12-28 completes, 2026-12-23 becomes genuinely stale
		holidayData.fetchedAt = "2026-12-28T11:00:00Z";
		expect(quoteIsCurrent("ID10Y", idxQuote, holidayData.fetchedAt)).toBe(
			false,
		);
		expect(quoteIsCurrent("BBCA.JK", idxQuote, holidayData.fetchedAt)).toBe(
			false,
		);
		applyMarketProvenance(holidayData);
		expect(holidayData.sources.quotes.evidence?.JKSE.status).toBe("stale");
		expect(holidayData.sources.quotes.evidence?.ID10Y.status).toBe("stale");
		expect(holidayData.sources.quotes.evidence?.["BBCA.JK"].status).toBe(
			"stale",
		);
	});

	it("keeps daily FRED H.15 Treasury series current over a holiday week and rejects older dates", () => {
		const data = fixture();
		data.fetchedAt = "2026-12-29T10:47:00Z";
		for (const id of ["DGS10", "DGS2", "DFII10"]) {
			data.markets.macro[id] = {
				id,
				name: id,
				frequency: "Daily",
				units: "Percent",
				origin: "backup",
				data: [{ date: "2026-12-22", value: 4.5 }],
			};
		}
		applyMarketProvenance(data);
		for (const id of ["DGS10", "DGS2", "DFII10"]) {
			expect(data.sources.fred.evidence?.[id].status).toBe("current");
		}

		data.fetchedAt = "2027-01-03T10:00:00Z";
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.DGS10.status).toBe("stale");
	});

	it("keeps weekly H.4.1 balance-sheet series current across holiday delays and rejects older dates", () => {
		const data = fixture();
		data.fetchedAt = "2026-12-30T05:19:00Z";
		for (const id of ["WALCL", "WTREGEN"]) {
			data.markets.macro[id] = {
				id,
				name: id,
				frequency: "Weekly",
				units: "Millions",
				origin: "backup",
				data: [{ date: "2026-12-16", value: 7_000_000 }],
			};
		}
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.WALCL.status).toBe("current");
		expect(data.sources.fred.evidence?.WTREGEN.status).toBe("current");

		data.fetchedAt = "2027-01-05T10:00:00Z";
		applyMarketProvenance(data);
		expect(data.sources.fred.evidence?.WALCL.status).toBe("stale");
		expect(data.sources.fred.evidence?.WTREGEN.status).toBe("stale");
	});

	it("preserves Alternative.me origin and retrievedAt on cryptoFng evidence", () => {
		const data = fixture();
		data.sentiment.crypto = {
			name: "Fear and Greed Index",
			origin: "live",
			retrievedAt: now,
			data: [
				{
					value: "62",
					value_classification: "Greed",
					timestamp: String(Math.floor(Date.parse(now) / 1000)),
				},
			],
		};
		applyMarketProvenance(data);
		expect(data.sources.cryptoFng.evidence?.sentiment).toMatchObject({
			provider: "Alternative.me",
			origin: "live",
			status: "current",
			retrievedAt: now,
		});
	});
});
