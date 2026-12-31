import { describe, expect, it } from "vitest";
import { nextIdxSession } from "@/services/market-data/provenance";
import type { IDXStock } from "../types";
import type { DailyBar, StockResearch } from "../utils/idx-research";
import { netTradeRisk } from "../utils/paper-risk";
import {
	replaySwingOpening,
	summarizeOpeningReplay,
} from "../utils/swing-replay";
import { resolveAnalystVerdict } from "../utils/analyst-verdict";
import { buildSwingScan } from "../utils/swing-scanner";

const dates = Array.from({ length: 263 }, (_, index) =>
	new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
);
const session = dates[252];
const sessions = dates.slice(0, 253);
const signal = {
	symbol: "TEST",
	state: "confirmed",
	trendLeader: true,
	close: 1010,
	pivot: 1000,
	stop: 980,
	breakoutVolume: 1.8,
} as StockResearch;
const stock = {
	StockCode: "TEST",
	Close: 1010,
	Remarks: "--MO1SD2F70300A121------------",
	Volume: 6_000_000,
	Frequency: 500,
	Bid: 1010,
	BidVolume: 2000,
	Offer: 1015,
	OfferVolume: 2000,
} as IDXStock;
const bar = (day: string, overrides: Partial<DailyBar> = {}): DailyBar => ({
	symbol: "TEST",
	session: day,
	provider: "idx",
	adjustment: "observed",
	open: 1000,
	high: 1010,
	low: 990,
	close: 1000,
	volume: 6_000_000,
	turnover: 6_000_000_000,
	foreign_net: null,
	discontinuity: false,
	retrieved_at: `${day}T12:00:00.000Z`,
	...overrides,
});
const history = sessions.map((day, index) =>
	bar(
		day,
		index === 120 ? { high: 1155 } : day === session ? { close: 1010 } : {},
	),
);

function scan(rows = history, row = stock, item = signal) {
	return buildSwingScan(
		{ session, results: { TEST: item } },
		{ TEST: rows },
		sessions,
		new Map([["TEST", row]]),
	);
}

describe("IDX opening shortlist", () => {
	it("requires an independent resistance target and the highest tick with at least 2R net", () => {
		const { candidates, missingEvidence } = scan();
		expect(missingEvidence).toBe(0);
		expect(candidates).toHaveLength(1);
		const [pick] = candidates;
		expect(pick).toMatchObject({
			entryLow: 1000,
			entryHigh: 1020,
			stop: 980,
			target: 1150,
			resistanceSession: dates[120],
		});
		expect(pick.netRAtCap).toBeGreaterThanOrEqual(2);
		expect(netTradeRisk(1025, pick.stop, pick.target)?.ratio).toBeLessThan(2);
	});

	it("uses the nearest confirmed high and generates a blue-sky target when at 52W highs", () => {
		const rows = history.map((row, i) =>
			i === 150
				? { ...row, high: 1125 }
				: i === 251
					? { ...row, high: 1040 }
					: row,
		);
		expect(scan(rows).candidates[0]?.target).toBe(1120);
		const blueSky = scan(
			history.map((row) => ({ ...row, high: Math.min(row.high, 1010) })),
		).candidates;
		expect(blueSky).toHaveLength(1);
		expect(blueSky[0]?.isBlueSky).toBe(true);
		expect(blueSky[0]?.netRAtClose).toBeGreaterThanOrEqual(2);
	});

	it("requires at least fifteen prior regular-market turnover observations and excludes penny stocks", () => {
		const missing = history.map((row, i) =>
			i >= 240 && i <= 246
				? {
						...row,
						provider: "yahoo" as const,
						adjustment: "split_adjusted" as const,
					}
				: row,
		);
		expect(scan(missing)).toMatchObject({ candidates: [], missingEvidence: 1 });
		const thin = history.map((row) => ({
			...row,
			turnover: row.session === session ? 100e9 : 4.9e9,
		}));
		expect(scan(thin)).toMatchObject({ candidates: [], missingEvidence: 0 });
		expect(
			scan(
				history.map((row) => ({ ...row, close: 80, high: 82, low: 78 })),
				{ ...stock, Close: 80 },
				{ ...signal, close: 80, pivot: 79, stop: 75 },
			).candidates,
		).toEqual([]);
	});

	it("builds a verified developing watchlist and computes winRate and MFE/MAE in replay summary", () => {
		const devScan = buildSwingScan(
			{
				session,
				results: {
					DEV1: {
						...signal,
						symbol: "DEV1",
						state: "developing",
						close: 990,
						pivot: 1000,
						stop: 960,
					},
				},
			},
			{ DEV1: history.map((row) => ({ ...row, symbol: "DEV1", close: 990 })) },
			sessions,
			new Map([["DEV1", { ...stock, StockCode: "DEV1", Close: 990 }]]),
		);
		expect(devScan.developing).toHaveLength(1);
		expect(devScan.developing?.[0]).toMatchObject({
			symbol: "DEV1",
			distanceToPivotPct: 1.01,
		});
		const summary = summarizeOpeningReplay([
			{
				state: "filled",
				date: "2026-11-10",
				exit: "target",
				netR: 2.4,
				mfeR: 2.5,
				maeR: -0.2,
			},
			{
				state: "filled",
				date: "2026-11-12",
				exit: "stop",
				netR: -1.0,
				mfeR: 0.4,
				maeR: -1.0,
			},
		]);
		expect(summary.winRate).toBe(0.5);
		expect(summary.avgMfeR).toBe(1.45);
	});

	it("excludes Watchlist Board names, compound FCA/distress codes, low offer lots, and wide spreads", () => {
		expect(
			scan(history, { ...stock, Remarks: `${stock.Remarks.slice(0, -1)}X` })
				.candidates,
		).toEqual([]);
		expect(
			scan(history, { ...stock, Remarks: `${stock.Remarks.slice(0, -2)}XE` })
				.candidates,
		).toEqual([]);
		expect(
			scan(history, {
				...stock,
				Remarks: `--MO4${stock.Remarks.slice(5)}`,
			}).candidates,
		).toEqual([]);
		expect(scan(history, { ...stock, OfferVolume: 500 }).candidates).toEqual(
			[],
		);
		expect(
			scan(history, { ...stock, Bid: 1000, Offer: 1030 }).candidates,
		).toEqual([]);
		expect(
			scan(history, { ...stock, Volume: 0, Frequency: 0 }).candidates,
		).toEqual([]);
		expect(
			scan(history, { ...stock, Offer: 0, OfferVolume: 0 }).candidates,
		).toEqual([]);
		expect(scan(history, { ...stock, Remarks: "" }).missingEvidence).toBe(1);
	});

	it("caps the ranked shortlist at five and uses liquidity to break reward ties", () => {
		const names = ["A", "B", "C", "D", "E", "F"];
		const results = Object.fromEntries(
			names.map((symbol) => [symbol, { ...signal, symbol }]),
		);
		const histories = Object.fromEntries(
			names.map((symbol, i) => [
				symbol,
				history.map((row) => ({ ...row, symbol, turnover: 5e9 + i })),
			]),
		);
		const equity = new Map(
			names.map((symbol) => [symbol, { ...stock, StockCode: symbol }]),
		);
		expect(
			buildSwingScan(
				{ session, results },
				histories,
				sessions,
				equity,
			).candidates.map(({ symbol }) => symbol),
		).toEqual(["F", "E", "D", "C", "B"]);
	});

	it("finds the opening session after published holidays and the weekend", () => {
		expect(nextIdxSession("2026-12-23")).toBe("2026-12-28");
	});
});

describe("IDX opening replay", () => {
	const next = dates.slice(-10);
	const follow = next.map((day) =>
		bar(day, { open: 1010, high: 1020, close: 1015 }),
	);
	const [pick] = scan().candidates;
	const replay = (future: DailyBar[]) =>
		replaySwingOpening(signal, pick, [...history, ...future], session, next);

	it("passes an opening gap, and treats missing follow-up prices as unverified", () => {
		expect(
			replay([{ ...follow[0], open: 1030, high: 1050 }, ...follow.slice(1)]),
		).toEqual({ state: "passed" });
		expect(replay([{ ...follow[0], open: 995 }, ...follow.slice(1)])).toEqual({
			state: "passed",
		});
		expect(replay(follow.slice(1))).toEqual({ state: "unverified" });
	});

	it("counts the stop first if the daily range reaches both exits in an unknown order", () => {
		const outcome = replay([
			{ ...follow[0], low: 975, high: 1160 },
			...follow.slice(1),
		]);
		expect(outcome).toMatchObject({
			state: "filled",
			date: next[0],
			exit: "stop",
			netR: -1,
		});
	});

	it("queues a stop through a locked session and marks trades still open on day ten", () => {
		const locked = bar(next[1], { open: 955, low: 955, high: 955, close: 955 });
		const unlocked = bar(next[2], {
			open: 960,
			low: 955,
			high: 985,
			close: 975,
		});
		const outcome = replay([follow[0], locked, unlocked, ...follow.slice(3)]);
		expect(outcome).toMatchObject({
			state: "filled",
			date: next[2],
			exit: "stop",
		});
		if (outcome.state === "filled") expect(outcome.netR).toBeLessThan(-1);
		const marked = replay(follow);
		expect(marked).toMatchObject({
			state: "filled",
			date: next[9],
			exit: "mark",
		});
		expect(
			summarizeOpeningReplay([
				outcome,
				marked,
				{ state: "passed" },
				{ state: "unverified" },
			]),
		).toMatchObject({ evaluated: 3, unverified: 1, fills: 2, fillRate: 2 / 3 });
	});

	it("penalizes heavy Nego crossing and caps stop width at 10%", () => {
		const clean = scan().candidates[0];
		const crossing = scan(history, {
			...stock,
			Value: 6_000_000_000,
			NonRegularValue: 4_000_000_000,
		}).candidates[0];
		expect(clean.qualityScore).toBeGreaterThan(crossing.qualityScore ?? 0);

		const wideStop = scan(history, stock, { ...signal, stop: 895 }).candidates;
		expect(wideStop).toEqual([]);
	});

	it("blocks extended full-universe confirmed setups and marks over-wide developing stops untradable", () => {
		const extendedVerdict = resolveAnalystVerdict({
			stock: {
				...stock,
				Close: 1080,
				High: 1080,
				Low: 1000,
				Previous: 1000,
				NegoRatio: 0,
				ARARisk: "Normal",
			} as Parameters<typeof resolveAnalystVerdict>[0]["stock"],
			research: {
				...signal,
				close: 1080,
				pivot: 1000,
				stop: 960,
				atr14: 20,
			},
		});
		expect(extendedVerdict.posture).toBe("no_entry");

		const wideDeveloping = resolveAnalystVerdict({
			stock: {
				...stock,
				Close: 990,
				High: 1000,
				Low: 980,
				Previous: 980,
				NegoRatio: 0,
				ARARisk: "Normal",
			} as Parameters<typeof resolveAnalystVerdict>[0]["stock"],
			research: {
				...signal,
				state: "developing",
				close: 990,
				pivot: 1000,
				stop: 880,
			},
		});
		expect(wideDeveloping.posture).toBe("developing");
		expect(wideDeveloping.simulatorPlan.isTradableSetup).toBe(false);
	});

	it("caps non-shortlist confirmed targets at overhead resistance", () => {
		const cappedVerdict = resolveAnalystVerdict({
			stock: {
				...stock,
				Close: 1000,
				High: 1005,
				Low: 980,
				Previous: 980,
				NegoRatio: 0,
				ARARisk: "Normal",
			} as Parameters<typeof resolveAnalystVerdict>[0]["stock"],
			research: {
				...signal,
				close: 1000,
				pivot: 990,
				stop: 950,
				atr14: 20,
				resistance: 1040,
				resistanceSession: sessions[180],
			},
		});
		expect(cappedVerdict.posture).toBe("no_entry");
		expect(cappedVerdict.headline).toContain("Insufficient net reward");
	});
});
