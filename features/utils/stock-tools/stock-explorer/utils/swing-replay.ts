import { z } from "zod";
import { roundToIdxTick } from "../utils";
import type { DailyBar, StockResearch, SwingCandidate } from "./idx-research";
import { IDX_FEES, modeledFill, netTradeRisk } from "./paper-risk";

export const SWING_REPLAY_SESSIONS = 10;

export const openingReplaySchema = z.discriminatedUnion("state", [
	z.object({ state: z.literal("passed") }),
	z.object({ state: z.literal("unverified") }),
	z.object({
		state: z.literal("filled"),
		date: z.iso.date(),
		entrySession: z.iso.date().optional(),
		exit: z.enum(["stop", "target", "mark"]),
		netR: z.number(),
		mfeR: z.number().optional(),
		maeR: z.number().optional(),
	}),
]);
type OpeningReplay = z.infer<typeof openingReplaySchema>;

export function replaySwingOpening(
	signal: StockResearch,
	pick: SwingCandidate | undefined,
	bars: DailyBar[],
	session: string,
	followUp: string[],
	slippageTicks = IDX_FEES.slippageTicks,
): OpeningReplay {
	const unverified = { state: "unverified" } as const;
	const observed = new Map(
		bars
			.filter((bar) => bar.provider === "idx" && bar.adjustment === "observed")
			.map((bar) => [bar.session, bar]),
	);
	const origin = observed.get(session);
	const days = followUp.slice(0, SWING_REPLAY_SESSIONS);
	const first = observed.get(days[0]);
	const { pivot, stop } = signal;
	if (
		!origin ||
		origin.close !== signal.close ||
		!first ||
		!pivot ||
		!stop ||
		days.length < SWING_REPLAY_SESSIONS
	)
		return unverified;
	const locked = (bar: DailyBar) => bar.volume <= 0 || bar.high === bar.low;
	const entry = first.open;
	if (
		locked(first) ||
		entry <= stop ||
		entry > (pick?.entryHigh ?? pivot * 1.05) ||
		(pick && entry < pick.entryLow)
	) {
		return { state: "passed" };
	}
	const costs = {
		...IDX_FEES,
		slippageTicks: Math.max(1, slippageTicks),
	};
	const target =
		pick?.target ?? roundToIdxTick(entry + 3 * (entry - stop), "up");
	const risk = netTradeRisk(entry, stop, target, costs);
	if (!risk || risk.loss <= 0 || risk.reward == null) return unverified;
	let maxHigh = entry;
	let minLow = entry;
	const settle = (
		bar: DailyBar,
		exit: "stop" | "target" | "mark",
		price: number,
	): OpeningReplay => ({
		state: "filled",
		date: bar.session,
		entrySession: days[0],
		exit,
		netR: (modeledFill(price, "sell", costs) - risk.outlay) / risk.loss,
		mfeR:
			(modeledFill(Math.max(maxHigh, price), "sell", costs) - risk.outlay) /
			risk.loss,
		maeR:
			(modeledFill(Math.min(minLow, price), "sell", costs) - risk.outlay) /
			risk.loss,
	});
	let queuedStop = false;
	let last = origin;
	for (const day of days) {
		const bar = observed.get(day);
		if (
			!bar ||
			bar.discontinuity ||
			Math.abs(bar.close / last.close - 1) > 0.35001
		)
			return unverified;
		last = bar;
		maxHigh = Math.max(maxHigh, bar.high);
		minLow = Math.min(minLow, bar.low);
		if (locked(bar)) {
			queuedStop ||= bar.low <= stop;
			continue;
		}
		if (queuedStop || bar.open <= stop) return settle(bar, "stop", bar.open);
		if (bar.open >= target) return settle(bar, "target", target);
		if (bar.low <= stop) return settle(bar, "stop", stop);
		if (bar.high >= target) return settle(bar, "target", target);
	}
	return settle(last, "mark", last.close);
}

export function summarizeOpeningReplay(results: OpeningReplay[]) {
	const fills = results.filter((result) => result.state === "filled");
	const byExit = new Map<string, number>();
	for (const { date, netR } of fills)
		byExit.set(date, (byExit.get(date) ?? 0) + netR);
	let cumulativeR = 0;
	let peakR = 0;
	let maxDrawdownR = 0;
	for (const date of [...byExit.keys()].sort()) {
		cumulativeR += byExit.get(date) ?? 0;
		peakR = Math.max(peakR, cumulativeR);
		maxDrawdownR = Math.max(maxDrawdownR, peakR - cumulativeR);
	}
	const unverified = results.filter(
		(result) => result.state === "unverified",
	).length;
	const evaluated = results.length - unverified;
	const winFills = fills.filter((result) => result.netR > 0);
	const lossFills = fills.filter((result) => result.netR <= 0);
	const grossWinsR = winFills.reduce((sum, r) => sum + r.netR, 0);
	const grossLossesR = Math.abs(lossFills.reduce((sum, r) => sum + r.netR, 0));
	const winRate = fills.length ? winFills.length / fills.length : null;
	const avgWinR = winFills.length ? grossWinsR / winFills.length : null;
	const avgLossR = lossFills.length ? grossLossesR / lossFills.length : null;
	const payoffRatio =
		avgWinR != null && avgLossR != null && avgLossR > 0
			? Number((avgWinR / avgLossR).toFixed(2))
			: null;
	const profitFactor =
		grossLossesR > 0
			? Number((grossWinsR / grossLossesR).toFixed(2))
			: grossWinsR > 0
				? 99.99
				: null;
	const expectancyR =
		fills.length > 0 ? Number((cumulativeR / fills.length).toFixed(2)) : null;
	const mfeValues = fills
		.map((result) => result.mfeR)
		.filter(
			(value): value is number => value != null && Number.isFinite(value),
		);
	return {
		evaluated,
		unverified,
		fills: fills.length,
		fillRate: evaluated ? fills.length / evaluated : null,
		winRate,
		meanNetR: fills.length ? cumulativeR / fills.length : null,
		expectancyR,
		payoffRatio,
		profitFactor,
		avgMfeR: mfeValues.length
			? mfeValues.reduce((sum, v) => sum + v, 0) / mfeValues.length
			: null,
		maxDrawdownR: fills.length ? maxDrawdownR : null,
	};
}
