import { z } from "zod";
import { modeledFill } from "./paper-risk";
import { getIdxPriceTick, roundToIdxTick } from "../utils";

export const IDX_RESEARCH_VERSION = "idx-vcp-1";
export const UPSTREAM_REVISION = "13079ab4456fada368f0f579643d2ef104efb8f0";

export const dailyBarSchema = z
	.object({
		symbol: z.string().regex(/^[A-Z0-9]{1,10}$/),
		session: z.iso.date(),
		provider: z.enum(["idx", "yahoo"]),
		adjustment: z.enum(["observed", "split_adjusted"]),
		open: z.number().positive(),
		high: z.number().positive(),
		low: z.number().positive(),
		close: z.number().positive(),
		volume: z.number().nonnegative(),
		turnover: z.number().nonnegative().nullable(),
		foreign_net: z.number().nullable(),
		discontinuity: z.boolean(),
		retrieved_at: z.iso.datetime({ offset: true }),
	})
	.refine(
		(b) =>
			b.low <= Math.min(b.open, b.close) && b.high >= Math.max(b.open, b.close),
	);
export type DailyBar = z.infer<typeof dailyBarSchema>;

const criterion = z.enum(["pass", "fail", "unavailable"]);
export const researchStates = z.enum([
	"unavailable",
	"no_setup",
	"developing",
	"confirmed",
	"extended",
	"damaged",
]);
export const stockResearchSchema = z.object({
	symbol: z.string(),
	sector: z.string(),
	state: researchStates,
	reason: z.string(),
	trendLeader: z.boolean(),
	sessions: z.number().int().nonnegative(),
	provider: dailyBarSchema.shape.provider.nullable(),
	adjustment: dailyBarSchema.shape.adjustment.nullable(),
	verifiedOverlap: z.boolean().default(false),
	retrievedAt: dailyBarSchema.shape.retrieved_at.nullable(),
	close: z.number().positive().nullable(),
	sma50: z.number().positive().nullable(),
	sma150: z.number().positive().nullable(),
	sma200: z.number().positive().nullable(),
	slope200Pct: z.number().nullable(),
	rangePositionPct: z.number().nullable(),
	relativeStrength: z.number().nullable(),
	percentile: z.number().nullable(),
	criteria: z.record(z.string(), criterion),
	contractions: z.array(z.number()),
	pivot: z.number().nullable(),
	stop: z.number().nullable(),
	volumeDryUp: z.number().nullable(),
	breakoutVolume: z.number().nullable(),
	atr14: z.number().positive().nullable().optional(),
	closeRangePct: z.number().nullable().optional(),
	foreignNet1d: z.number().nullable().optional(),
	foreignNet5d: z.number().nullable().optional(),
});
export type StockResearch = z.infer<typeof stockResearchSchema>;

export const breadthSchema = z.object({
	advancers: z.number().int().nonnegative(),
	decliners: z.number().int().nonnegative(),
	unchanged: z.number().int().nonnegative(),
	above50: z.number().int().nonnegative(),
	covered50: z.number().int().nonnegative(),
	above200: z.number().int().nonnegative(),
	covered200: z.number().int().nonnegative(),
	total: z.number().int().nonnegative(),
});
const swingCandidateSchema = z.object({
	symbol: z.string(),
	sector: z.string().optional(),
	close: z.number().positive(),
	pivot: z.number().positive(),
	entryLow: z.number().positive(),
	entryHigh: z.number().positive(),
	stop: z.number().positive(),
	target: z.number().positive(),
	resistance: z.number().positive(),
	resistanceSession: z.iso.date(),
	breakoutVolume: z.number().min(1.5),
	medianTurnover: z.number().positive(),
	netRAtClose: z.number().min(2),
	netRAtCap: z.number().min(2),
	qualityScore: z.number().min(0).max(100).optional(),
	relativeStrength: z.number().nullable().optional(),
	percentile: z.number().nullable().optional(),
	volumeDryUp: z.number().nullable().optional(),
	closeRangePct: z.number().nullable().optional(),
	foreignNet1d: z.number().nullable().optional(),
	foreignNet5d: z.number().nullable().optional(),
	negoRatio: z.number().nullable().optional(),
	isBlueSky: z.boolean().optional(),
	nearAraWarning: z.boolean().optional(),
	sectorBreadthPct: z.number().nullable().optional(),
	chart: z.array(
		z.object({
			session: z.iso.date(),
			close: z.number().positive(),
			sma50: z.number().positive().nullable().optional(),
		}),
	),
});
export type SwingCandidate = z.infer<typeof swingCandidateSchema>;
export const developingCandidateSchema = z.object({
	symbol: z.string(),
	sector: z.string(),
	close: z.number().positive(),
	pivot: z.number().positive(),
	stop: z.number().positive(),
	percentile: z.number().nullable(),
	volumeDryUp: z.number().nullable(),
	distanceToPivotPct: z.number(),
	foreignNet5d: z.number().nullable(),
	medianTurnover: z.number().positive().optional(),
});
export type DevelopingCandidate = z.infer<typeof developingCandidateSchema>;
export interface SwingCompassCondition {
	state: string;
	score: number;
	headline: string;
	riskPerTradePct: number;
	maxExposurePct: number;
	isTradingLocked: boolean;
	message: string;
}
export interface SwingReplaySummary {
	evaluated: number;
	fills: number;
	fillRate: number | null;
	winRate: number | null;
	meanNetR: number | null;
	avgMfeR: number | null;
	maxDrawdownR: number | null;
}
export interface SwingScanResponse {
	closeSession: string | null;
	openingSession: string | null;
	candidates: SwingCandidate[];
	reason: string | null;
	compassCondition?: SwingCompassCondition | null;
	breadth?: { above50: number; covered50: number; total: number } | null;
	replaySummary?: SwingReplaySummary | null;
	developing?: DevelopingCandidate[];
}

export const researchSnapshotSchema = z.object({
	session: z.iso.date(),
	version: z.literal(IDX_RESEARCH_VERSION),
	results: z.record(z.string(), stockResearchSchema),
	breadth: breadthSchema.extend({
		sectors: z.record(z.string(), breadthSchema),
	}),
	swingScan: z
		.object({
			candidates: z.array(swingCandidateSchema).max(5),
			developing: z.array(developingCandidateSchema).max(5).optional(),
			missingEvidence: z.number().int().nonnegative(),
		})
		.optional(),
});
export type ResearchSnapshot = z.infer<typeof researchSnapshotSchema>;
export type ResearchSummary = Pick<
	ResearchSnapshot,
	"session" | "version" | "breadth"
> & {
	current: boolean;
	signals: Record<
		string,
		Pick<StockResearch, "state" | "trendLeader" | "relativeStrength">
	>;
};

type BarsBySymbol = Record<string, DailyBar[]>;
export type ResearchInstrument = {
	symbol: string;
	sector: string;
	close: number;
	change: number;
	turnover: number;
};

const mean = (values: number[]) =>
	values.reduce((sum, value) => sum + value, 0) / values.length;
const pct = (to: number, from: number) => (to / from - 1) * 100;

export function seriesThrough(
	rows: DailyBar[],
	sessions: string[],
	minBars: number,
	asOf: string,
): DailyBar[] {
	const expected = sessions.filter((date) => date <= asOf).slice(-minBars);
	const walk = (byDate: Map<string, DailyBar>, allowJoin = false) => {
		const bars: DailyBar[] = [];
		let haltStreak = 0;
		for (const session of expected.toReversed()) {
			const item = byDate.get(session);
			if (!item || item.discontinuity) break;
			if (item.volume <= 0) {
				haltStreak++;
				if (haltStreak > 2) break;
				continue;
			}
			haltStreak = 0;
			const next = bars.at(-1);
			if (
				next &&
				((!allowJoin && item.adjustment !== next.adjustment) ||
					Math.abs(pct(next.close, item.close)) > 35.001)
			)
				break;
			bars.push(item);
		}
		return bars.reverse();
	};
	const byProvider = (provider: DailyBar["provider"]) =>
		new Map(
			rows
				.filter((row) => row.provider === provider && row.session <= asOf)
				.map((row) => [row.session, row]),
		);
	const idx = byProvider("idx");
	const yahoo = byProvider("yahoo");
	const series = [walk(idx), walk(yahoo)];
	const overlapDates = [...yahoo.keys()]
		.filter((date) => idx.has(date))
		.sort((a, b) => b.localeCompare(a));
	const anchorDate = overlapDates.find((date) => {
		const yBar = yahoo.get(date)!;
		const iBar = idx.get(date)!;
		return (
			!yBar.discontinuity &&
			!iBar.discontinuity &&
			iBar.volume > 0 &&
			Math.abs(iBar.close - yBar.close) < 0.01
		);
	});
	if (anchorDate) {
		// shortcut: verify the seam against IDX close and exclude action-sized gaps until a corporate-action feed is available.
		const joined = new Map([
			...yahoo,
			...[...idx].filter(([date]) => date >= anchorDate),
		]);
		series.push(walk(joined, true));
	}
	return series.sort((a, b) => b.length - a.length)[0];
}

function contractionEvidence(bars: DailyBar[], atr14: number | null = null) {
	const window = bars.slice(-121, -1);
	const contractions: {
		high: number;
		low: number;
		depth: number;
		start: number;
		end: number;
	}[] = [];
	let peak = 0;
	let trough = 0;
	for (let i = 1; i < window.length; i++) {
		if (window[i].low <= (window[trough]?.low ?? Infinity)) trough = i;
		const high = window[peak].high;
		const low = window[trough].low;
		const depth = (high - low) / high;
		if (
			trough > peak &&
			trough - peak >= 4 &&
			i > trough &&
			window[i].close >= low + (high - low) * 0.5
		) {
			contractions.push({ high, low, depth, start: peak, end: trough });
			peak = i;
			trough = i;
		} else if (window[i].high >= high && i !== trough) {
			peak = i;
			trough = i;
		}
	}
	const last = contractions.at(-1);
	const prior = contractions.at(-2);
	const today = bars.at(-1)!;
	const volume50 = mean(bars.slice(-51, -1).map((bar) => bar.volume));
	const recent10Vols = bars
		.slice(-11, -1)
		.map((bar) => bar.volume)
		.sort((a, b) => a - b);
	const midVol = Math.floor(recent10Vols.length / 2);
	const median10Vol =
		recent10Vols.length === 0
			? 0
			: recent10Vols.length % 2 === 0
				? (recent10Vols[midVol - 1] + recent10Vols[midVol]) / 2
				: recent10Vols[midVol];
	// Median prevents a single shakeout spike bar inside the base from masking volume dry-up.
	const volumeDryUp = volume50 > 0 ? median10Vol / volume50 : null;
	const breakoutVolume = volume50 > 0 ? today.volume / volume50 : null;
	const valid =
		!!last &&
		!!prior &&
		prior.depth >=
			(today.turnover != null && today.turnover >= 20e9 ? 0.07 : 0.1) &&
		last.depth > 0 &&
		last.depth <= Math.min(prior.depth * 0.7, 0.15) &&
		last.high <= prior.high * 1.015 &&
		window.length - last.end <= 40;
	const recentCoil = window.slice(-8);
	const coilHigh = recentCoil.length
		? Math.max(...recentCoil.map((bar) => bar.high))
		: 0;
	const coilLow = recentCoil.length
		? Math.min(...recentCoil.map((bar) => bar.low))
		: 0;
	const coilDepth = coilHigh > 0 ? (coilHigh - coilLow) / coilHigh : 1;
	const hasTightHandle =
		valid &&
		recentCoil.length >= 5 &&
		window.length - last.end > 6 &&
		coilHigh <= last.high * 1.015 &&
		coilDepth > 0 &&
		coilDepth <= Math.min(last.depth * 0.85, 0.08);
	const pivotRaw = hasTightHandle ? coilHigh : last?.high;
	const lowRaw = hasTightHandle ? coilLow : last?.low;
	const pivot = valid && pivotRaw ? roundToIdxTick(pivotRaw, "up") : null;
	const tick = lowRaw ? getIdxPriceTick(lowRaw - 1) : 1;
	const stopBuffer = Math.max(2 * tick, Math.round((atr14 ?? 0) * 0.2));
	const stop =
		valid && lowRaw ? roundToIdxTick(lowRaw - stopBuffer, "down") : null;
	const crossed =
		pivot != null && window.at(-1)!.close <= pivot && today.close > pivot;
	return {
		pivot,
		stop,
		crossed,
		volumeDryUp,
		breakoutVolume,
		contractions: contractions.slice(-4).map((c) => c.depth * 100),
	};
}

export function evaluateIdxResearch(
	universe: ResearchInstrument[],
	rows: BarsBySymbol,
	benchmark: Record<string, number>,
	session: string,
): ResearchSnapshot {
	const sessions = Object.keys(benchmark)
		.filter((date) => date <= session)
		.sort();
	const results: Record<string, StockResearch> = {};
	const participation = () => ({
		advancers: 0,
		decliners: 0,
		unchanged: 0,
		total: 0,
		above50: 0,
		covered50: 0,
		above200: 0,
		covered200: 0,
	});
	const breadth: ResearchSnapshot["breadth"] = {
		...participation(),
		sectors: {},
	};
	for (const stock of universe) {
		const bars = seriesThrough(
			rows[stock.symbol] ?? [],
			sessions,
			260,
			session,
		);
		const close = bars.at(-1)?.close ?? null;
		const sma = (n: number, end = bars.length) =>
			end >= n ? mean(bars.slice(end - n, end).map((b) => b.close)) : null;
		const sma50 = sma(50);
		const sma150 = sma(150);
		const sma200 = sma(200);
		const earlier200 = sma(200, bars.length - 22);
		const low52 =
			bars.length >= 252
				? Math.min(...bars.slice(-252).map((b) => b.low))
				: null;
		const high52 =
			bars.length >= 252
				? Math.max(...bars.slice(-252).map((b) => b.high))
				: null;
		const rankBase = bars.at(-64);
		const rankBase21 = bars.at(-22);
		const rankBase126 = bars.at(-127);
		const latest = bars.at(-1);
		const comparable =
			close != null &&
			Math.abs(close - stock.close) <= getIdxPriceTick(stock.close);
		const excessReturn = (base: DailyBar | undefined) =>
			latest &&
			base &&
			base.close > 0 &&
			benchmark[session] > 0 &&
			benchmark[base.session] > 0
				? pct(latest.close, base.close) -
					pct(benchmark[session], benchmark[base.session])
				: null;
		const rs21 = comparable ? excessReturn(rankBase21) : null;
		const rs63 = comparable ? excessReturn(rankBase) : null;
		const rs126 = comparable ? excessReturn(rankBase126) : null;
		const relativeStrength =
			rs21 != null && rs63 != null && rs126 != null
				? 0.25 * rs21 + 0.5 * rs63 + 0.25 * rs126
				: rs63;
		const atr14 =
			bars.length >= 15
				? mean(
						bars.slice(-14).map((b, i, slice) => {
							const prevClose =
								i === 0 ? bars[bars.length - 15].close : slice[i - 1].close;
							return Math.max(
								b.high - b.low,
								Math.abs(b.high - prevClose),
								Math.abs(b.low - prevClose),
							);
						}),
					)
				: null;
		const closeRangePct =
			latest && comparable
				? latest.high > latest.low
					? ((latest.close - latest.low) / (latest.high - latest.low)) * 100
					: 100
				: null;
		const isGreenBar = latest ? latest.close >= latest.open : false;
		const recentForeign = bars
			.slice(-5)
			.map((b) => b.foreign_net)
			.filter((v): v is number => v != null);
		const foreignNet1d = latest?.foreign_net ?? null;
		const foreignNet5d =
			recentForeign.length > 0
				? recentForeign.reduce((sum, v) => sum + v, 0)
				: null;
		const sector = stock.sector;
		const groups: ReturnType<typeof participation>[] = [breadth];
		if (sector !== "Unknown" && sector !== "Unclassified") {
			breadth.sectors[sector] ??= participation();
			groups.push(breadth.sectors[sector]);
		}
		for (const group of groups) {
			group.total++;
			if (stock.change > 0) group.advancers++;
			else if (stock.change < 0) group.decliners++;
			else group.unchanged++;
			if (comparable && sma50 != null) {
				group.covered50++;
				if (close! > sma50) group.above50++;
			}
			if (comparable && sma200 != null) {
				group.covered200++;
				if (close! > sma200) group.above200++;
			}
		}
		const hasHistory =
			sessions.at(-1) === session && bars.length >= 260 && comparable;
		const slope200Pct =
			sma200 != null && earlier200 != null ? pct(sma200, earlier200) : null;
		const rangePositionPct =
			high52 != null && low52 != null && close != null && high52 > low52
				? (100 * (close - low52)) / (high52 - low52)
				: null;
		const criteria: StockResearch["criteria"] = {
			history: hasHistory ? "pass" : "unavailable",
			liquidity: stock.turnover >= 1e9 ? "pass" : "fail",
		};
		const test = (key: string, pass: boolean) => {
			criteria[key] = hasHistory ? (pass ? "pass" : "fail") : "unavailable";
		};
		test("above150And200", close! > sma150! && close! > sma200!);
		test("sma150Above200", sma150! > sma200!);
		test("sma200Rising", slope200Pct! > 0);
		test("aboveSma50", close! > sma50!);
		test("distanceFromLow", close! >= low52! * 1.25);
		test("distanceFromHigh", close! >= high52! * 0.75);
		const pattern = hasHistory ? contractionEvidence(bars, atr14) : null;
		results[stock.symbol] = {
			symbol: stock.symbol,
			sector,
			sessions: bars.length,
			provider: latest?.provider ?? null,
			adjustment: latest?.adjustment ?? null,
			retrievedAt: latest?.retrieved_at ?? null,
			verifiedOverlap: bars.some((bar) => bar.provider !== latest?.provider),
			close: comparable ? close : null,
			sma50,
			sma150,
			sma200,
			slope200Pct,
			rangePositionPct,
			relativeStrength,
			percentile: null,
			criteria,
			trendLeader: false,
			state: "unavailable",
			reason:
				!comparable && bars.length
					? "History does not match the observed IDX close."
					: "A continuous window of 260 completed sessions is required.",
			contractions: pattern?.contractions ?? [],
			pivot: pattern?.pivot ?? null,
			stop: pattern?.stop ?? null,
			volumeDryUp: pattern?.volumeDryUp ?? null,
			breakoutVolume: pattern?.breakoutVolume ?? null,
			atr14,
			closeRangePct,
			foreignNet1d,
			foreignNet5d,
		};
		if (pattern) {
			criteria.pivotCross = pattern.crossed ? "pass" : "fail";
			criteria.candleQuality =
				isGreenBar && (closeRangePct ?? 0) >= 50 ? "pass" : "fail";
		}
	}

	const eligible = Object.values(results).filter(
		(item) =>
			item.relativeStrength != null && item.criteria.liquidity === "pass",
	);
	for (const item of Object.values(results)) {
		if (
			item.relativeStrength != null &&
			item.criteria.liquidity === "pass" &&
			eligible.length > 1
		) {
			const below = eligible.filter(
				(other) => other.relativeStrength! < item.relativeStrength!,
			).length;
			const ties = eligible.filter(
				(other) => other.relativeStrength === item.relativeStrength,
			).length;
			item.percentile =
				(100 * (below + (ties - 1) / 2)) / (eligible.length - 1);
		}
		item.criteria.relativeStrength =
			item.percentile == null
				? "unavailable"
				: item.percentile > 70
					? "pass"
					: "fail";
		if (item.criteria.history !== "pass") continue;
		const trendChecks = [
			"above150And200",
			"sma150Above200",
			"sma200Rising",
			"aboveSma50",
			"distanceFromLow",
			"distanceFromHigh",
			"relativeStrength",
		];
		item.trendLeader =
			item.criteria.liquidity === "pass" &&
			item.percentile != null &&
			item.criteria.above150And200 === "pass" &&
			item.criteria.sma200Rising === "pass" &&
			trendChecks.filter((key) => item.criteria[key] === "pass").length >= 6;
		item.criteria.contraction = item.pivot == null ? "fail" : "pass";
		item.criteria.volumeDryUp =
			item.volumeDryUp != null && item.volumeDryUp <= 0.7 ? "pass" : "fail";
		item.criteria.breakoutVolume =
			item.breakoutVolume != null && item.breakoutVolume >= 1.5
				? "pass"
				: "fail";
		if (!item.trendLeader || item.pivot == null || item.stop == null) {
			item.state = "no_setup";
			item.reason = "The trend, liquidity, or contraction check did not pass.";
		} else if (item.close! <= item.stop) {
			item.state = "damaged";
			item.reason = "The close breached the contraction low.";
		} else if (item.close! > item.pivot * 1.05) {
			item.state = "extended";
			item.reason = "The close is more than 5% above the pivot.";
		} else if (
			item.criteria.pivotCross === "pass" &&
			item.criteria.breakoutVolume === "pass" &&
			item.criteria.candleQuality !== "fail" &&
			(item.volumeDryUp == null || item.volumeDryUp <= 1.05)
		) {
			item.state = "confirmed";
			item.reason =
				"The completed session crossed the pivot with a strong green close on at least 1.5 times average volume.";
		} else {
			item.state = "developing";
			item.reason =
				item.criteria.pivotCross === "pass"
					? "Pivot crossed, but candle close or dry-up quality did not confirm."
					: "The base meets the contraction check. Await a confirmed breakout.";
		}
	}
	return { session, version: IDX_RESEARCH_VERSION, results, breadth };
}

export function researchOutcome(
	signal: StockResearch,
	series: DailyBar[],
	session: string,
	followUp: string[],
) {
	const observed = series.filter(
		(bar) => bar.provider === "idx" && bar.adjustment === "observed",
	);
	const matching = observed.some(
		(bar) => bar.session === session && bar.close === signal.close,
	)
		? observed
		: series.filter(
				(bar) =>
					bar.provider === signal.provider &&
					bar.adjustment === signal.adjustment,
			);
	const origin = matching.find(
		(bar) => bar.session === session && bar.close === signal.close,
	);
	const byDate = new Map(matching.map((bar) => [bar.session, bar]));
	const after = followUp.slice(0, 20).map((date) => byDate.get(date));
	const valid = (count: number) =>
		!!origin &&
		after.length >= count &&
		after
			.slice(0, count)
			.every(
				(bar, i) =>
					bar &&
					bar.volume > 0 &&
					!bar.discontinuity &&
					Math.abs(pct(bar.close, i ? after[i - 1]!.close : origin.close)) <=
						35.001 &&
					(bar.open !== bar.high ||
						bar.open !== bar.low ||
						Math.abs(pct(bar.close, i ? after[i - 1]!.close : origin.close)) <
							19.9),
			);
	const forward5 = valid(5) ? pct(after[4]!.close, origin!.close) : null;
	const forward20 = valid(20) ? pct(after[19]!.close, origin!.close) : null;
	const entry = after[0]?.open;
	const stop = signal.stop;
	const pivot = signal.pivot;
	if (
		!valid(20) ||
		!entry ||
		!stop ||
		!pivot ||
		entry <= stop ||
		entry > pivot * 1.05
	) {
		return { forward5, forward20, replayNetR: null, replayExit: null };
	}
	const target = roundToIdxTick(entry + 3 * (entry - stop), "up");
	const cost = modeledFill(entry, "buy");
	const risk = cost - modeledFill(stop, "sell");
	for (const bar of after) {
		if (bar!.low <= stop)
			return {
				forward5,
				forward20,
				replayNetR:
					(modeledFill(Math.min(bar!.open, stop), "sell") - cost) / risk,
				replayExit: "stop",
			};
		if (bar!.high >= target)
			return {
				forward5,
				forward20,
				replayNetR: (modeledFill(target, "sell") - cost) / risk,
				replayExit: "target",
			};
	}
	return {
		forward5,
		forward20,
		replayNetR: (modeledFill(after[19]!.close, "sell") - cost) / risk,
		replayExit: "time",
	};
}
