import type { PricePoint } from "@/services/market-data/types";
import type { MarketStructureSummary } from "../types";

interface StructureBar {
	t: number;
	o: number;
	h: number;
	l: number;
	c: number;
	v: number;
}

function normalizeBars(points: readonly PricePoint[]): StructureBar[] {
	return points
		.filter(
			(p) =>
				Number.isFinite(p.t) &&
				Number.isFinite(p.c) &&
				p.c > 0 &&
				typeof p.v === "number" &&
				Number.isFinite(p.v) &&
				p.v > 0,
		)
		.sort((a, b) => a.t - b.t)
		.map((p) => {
			const c = p.c;
			const o = typeof p.o === "number" && Number.isFinite(p.o) ? p.o : c;
			const h =
				typeof p.h === "number" && Number.isFinite(p.h)
					? Math.max(p.h, o, c)
					: Math.max(o, c);
			const l =
				typeof p.l === "number" && Number.isFinite(p.l)
					? Math.min(p.l, o, c)
					: Math.min(o, c);
			return { t: p.t, o, h, l, c, v: p.v! };
		});
}

function smaAt(
	bars: readonly StructureBar[],
	end: number,
	period: number,
): number | null {
	if (end + 1 < period) return null;
	let sum = 0;
	for (let i = end - period + 1; i <= end; i++) sum += bars[i].c;
	return sum / period;
}

function avgVolAt(
	bars: readonly StructureBar[],
	end: number,
	period: number,
): number | null {
	if (end + 1 < period) return null;
	let sum = 0;
	for (let i = end - period + 1; i <= end; i++) sum += bars[i].v;
	return sum / period;
}

function toIsoDate(t: number): string {
	const ms = t < 1e11 ? t * 1000 : t;
	return new Date(ms).toISOString().slice(0, 10);
}

/**
 * O'Neil Distribution Day, Stalling Day, and forward-replayed Follow-Through Day analyzer.
 * Returns null when fewer than 35 valid volume-bearing OHLCV bars exist.
 */
export function analyzeMarketStructure(
	points: readonly PricePoint[] | null | undefined,
	options: {
		ftdMinGainPct?: number;
		volumeProxy?: "index" | "eido" | "yahoo";
	} = {},
): MarketStructureSummary | null {
	if (!points?.length) return null;
	const bars = normalizeBars(points);
	if (bars.length < 35) return null;

	const ftdFloor = options.ftdMinGainPct ?? 1.25;
	const activeDist: Array<{ idx: number; close: number }> = [];
	const activeStall: Array<{ idx: number; close: number }> = [];

	let state: MarketStructureSummary["state"] = "confirmed_uptrend";
	let rallyDay = 0;
	let rallyLow = Infinity;
	let ftdConfirmed = false;
	let ftdDate: string | null = null;
	let ftdLow = 0;
	let ftdIdx = -1;
	let ftdFailed = false;

	const replayStart = Math.max(1, bars.length - 65);

	for (let i = 1; i < bars.length; i++) {
		const bar = bars[i];
		const prev = bars[i - 1];
		const retPct = ((bar.c - prev.c) / prev.c) * 100;

		// Expire distribution and stalling days after 25 sessions or a 5% rally above close.
		for (let d = activeDist.length - 1; d >= 0; d--) {
			if (i - activeDist[d].idx > 25 || bar.c >= activeDist[d].close * 1.05) {
				activeDist.splice(d, 1);
			}
		}
		for (let s = activeStall.length - 1; s >= 0; s--) {
			if (i - activeStall[s].idx > 25 || bar.c >= activeStall[s].close * 1.05) {
				activeStall.splice(s, 1);
			}
		}

		const isDistribution = retPct <= -0.2 && bar.v > prev.v * 1.005;
		const high25 = Math.max(
			...bars.slice(Math.max(0, i - 24), i + 1).map((b) => b.h),
		);
		const range = Math.max(bar.h - bar.l, 1e-9);
		const closePos = (bar.c - bar.l) / range;
		const isStalling =
			bar.c >= high25 * 0.97 &&
			retPct >= 0 &&
			retPct <= 0.4 &&
			closePos <= 0.45 &&
			bar.v >= prev.v * 0.95;

		if (isDistribution) activeDist.push({ idx: i, close: bar.c });
		else if (isStalling) activeStall.push({ idx: i, close: bar.c });

		const stallWeight = Math.min(2, activeStall.length * 0.5);
		const effectiveDist = Number((activeDist.length + stallWeight).toFixed(1));

		if (i < replayStart) continue;

		const sma50 = smaAt(bars, i, Math.min(50, i + 1));
		const high252 = Math.max(
			...bars.slice(Math.max(0, i - 251), i + 1).map((b) => b.h),
		);
		const drawdownPct = high252 > 0 ? ((bar.c - high252) / high252) * 100 : 0;
		const brokeSma50 = sma50 != null && bar.c < sma50 * 0.97;

		if (ftdConfirmed && ftdIdx >= 0 && i - ftdIdx <= 3 && isDistribution) {
			ftdFailed = true;
		}
		if (ftdConfirmed && bar.c < ftdLow) {
			ftdFailed = true;
			ftdConfirmed = false;
			state = "market_in_correction";
			rallyDay = 0;
		}

		if (state === "confirmed_uptrend" || state === "uptrend_under_pressure") {
			if (effectiveDist >= 6 || (brokeSma50 && drawdownPct <= -6)) {
				state = "market_in_correction";
				rallyDay = 0;
				rallyLow = bar.l;
				ftdConfirmed = false;
			} else if (effectiveDist >= 4) {
				state = "uptrend_under_pressure";
			} else {
				state = "confirmed_uptrend";
			}
			continue;
		}

		if (state === "market_in_correction") {
			const bullishReversal = bar.c > prev.c || closePos >= 0.55;
			if (bullishReversal) {
				state = "rally_attempt";
				rallyDay = 1;
				rallyLow = bar.l;
			}
			continue;
		}

		// Rally attempt state machine: undercut resets Day 1; Day 4-10 FTD upgrades uptrend.
		if (bar.l < rallyLow) {
			state = "market_in_correction";
			rallyDay = 0;
			rallyLow = bar.l;
			continue;
		}

		rallyDay++;
		const avgVol = avgVolAt(bars, i, Math.min(50, i + 1)) ?? prev.v;
		const recentAbs = bars
			.slice(Math.max(1, i - 19), i + 1)
			.map((b, idx, arr) => {
				const p = idx === 0 ? bars[Math.max(0, i - 20)].c : arr[idx - 1].c;
				return Math.abs(((b.c - p) / p) * 100);
			});
		const avgAbsRet =
			recentAbs.length > 0
				? recentAbs.reduce((s, v) => s + v, 0) / recentAbs.length
				: 1;
		const minGain = Math.max(ftdFloor, 1.1 * avgAbsRet);

		if (
			rallyDay >= 4 &&
			rallyDay <= 10 &&
			retPct >= minGain &&
			bar.v > prev.v &&
			bar.v > avgVol
		) {
			ftdConfirmed = true;
			ftdFailed = false;
			ftdDate = toIsoDate(bar.t);
			ftdLow = bar.l;
			ftdIdx = i;
			state =
				effectiveDist >= 4 ? "uptrend_under_pressure" : "confirmed_uptrend";
		} else if (rallyDay > 12 && effectiveDist >= 6) {
			state = "market_in_correction";
			rallyDay = 0;
		}
	}

	const finalStallWeight = Math.min(2, activeStall.length * 0.5);
	const effectiveDistCount = Number(
		(activeDist.length + finalStallWeight).toFixed(1),
	);
	const note =
		state === "confirmed_uptrend"
			? `${activeDist.length} distribution and ${activeStall.length} stalling days in trailing 25 sessions.`
			: state === "uptrend_under_pressure"
				? `Uptrend under pressure (${effectiveDistCount} effective distribution days). Trim breakout size.`
				: state === "rally_attempt"
					? `Rally attempt Day ${rallyDay}. Waiting for Day 4-10 FTD confirmation.`
					: `Market in correction (${effectiveDistCount} effective distribution days).`;

	return {
		state,
		distributionDays: activeDist.length,
		stallingDays: activeStall.length,
		effectiveDistCount,
		rallyDay,
		ftdConfirmed,
		ftdDate,
		ftdFailed,
		volumeProxy: options.volumeProxy ?? "yahoo",
		note,
	};
}
