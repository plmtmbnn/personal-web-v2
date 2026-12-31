import { z } from "zod";
import { modeledFill, netTradeRisk } from "./paper-risk";
import { getIdxPriceTick, roundToIdxTick, stepDownOneIdxTick } from "../utils";

export const IDX_RESEARCH_VERSION = "idx-vcp-2";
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
	"pullback_ready",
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
	ema21: z.number().positive().nullable().optional(),
	baseAvwap: z.number().positive().nullable().optional(),
	slope200Pct: z.number().nullable(),
	rangePositionPct: z.number().nullable(),
	relativeStrength: z.number().nullable(),
	rsAcceleration: z.number().nullable().optional(),
	percentile: z.number().nullable(),
	criteria: z.record(z.string(), criterion),
	contractions: z.array(z.number()),
	contractionCount: z.number().int().nonnegative().optional(),
	pivot: z.number().nullable(),
	stop: z.number().nullable(),
	volumeDryUp: z.number().nullable(),
	breakoutVolume: z.number().nullable(),
	atr14: z.number().positive().nullable().optional(),
	closeRangePct: z.number().nullable().optional(),
	foreignNet1d: z.number().nullable().optional(),
	foreignNet5d: z.number().nullable().optional(),
	resistance: z.number().positive().nullable().optional(),
	resistanceSession: z.iso.date().nullable().optional(),
	distressedNotation: z.boolean().optional(),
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
	fastBreadth8Pct: z.number().nullable().optional(),
	slowBreadth200Pct: z.number().nullable().optional(),
	inPinkZone: z.boolean().optional(),
	breadthDivergence20dPp: z.number().nullable().optional(),
	cyclicalVsDefensivePp: z.number().nullable().optional(),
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
	tp1Target: z.number().positive().optional(),
	stopTrailAtr: z.number().positive().optional(),
	timeStopSessions: z.number().int().positive().optional(),
	spreadPct: z.number().nonnegative().nullable().optional(),
	rsAcceleration: z.number().nullable().optional(),
	contractionCount: z.number().int().nonnegative().optional(),
	chart: z.array(
		z.object({
			session: z.iso.date(),
			close: z.number().positive(),
			sma50: z.number().positive().nullable().optional(),
		}),
	),
});
export type SwingCandidate = z.infer<typeof swingCandidateSchema>;
export const pullbackCandidateSchema = z.object({
	symbol: z.string(),
	sector: z.string(),
	close: z.number().positive(),
	entryLow: z.number().positive(),
	entryHigh: z.number().positive(),
	stop: z.number().positive(),
	target: z.number().positive(),
	resistance: z.number().positive(),
	resistanceSession: z.iso.date(),
	pullbackMaLabel: z.string(),
	percentile: z.number().nullable(),
	volumeDryUp: z.number().nullable(),
	foreignNet5d: z.number().nullable(),
	medianTurnover: z.number().positive().optional(),
	netRAtCap: z.number().min(2),
});
export type PullbackCandidate = z.infer<typeof pullbackCandidateSchema>;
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
	maxConcurrentPositions?: number;
	isTradingLocked: boolean;
	message: string;
}
export interface SwingReplaySummary {
	evaluated: number;
	fills: number;
	fillRate: number | null;
	winRate: number | null;
	meanNetR: number | null;
	expectancyR?: number | null;
	profitFactor?: number | null;
	payoffRatio?: number | null;
	avgMfeR: number | null;
	maxDrawdownR: number | null;
	benchmarkReturnPct?: number | null;
	throttleApplied?: boolean;
}
export interface SwingScanResponse {
	closeSession: string | null;
	openingSession: string | null;
	candidates: SwingCandidate[];
	pullbacks?: PullbackCandidate[];
	reason: string | null;
	compassCondition?: SwingCompassCondition | null;
	breadth?: {
		above50: number;
		covered50: number;
		total: number;
		fastBreadth8Pct?: number | null;
		slowBreadth200Pct?: number | null;
		inPinkZone?: boolean;
		breadthDivergence20dPp?: number | null;
		cyclicalVsDefensivePp?: number | null;
	} | null;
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
			pullbacks: z.array(pullbackCandidateSchema).max(5).optional(),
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
const emaSeries = (values: number[], period: number): number[] => {
	if (!values.length) return [];
	const k = 2 / (period + 1);
	const out = [values[0]];
	for (let i = 1; i < values.length; i++) {
		out.push(values[i] * k + out[i - 1] * (1 - k));
	}
	return out;
};
const computeAnchoredVwap = (
	bars: DailyBar[],
	startIndex: number,
): number | null => {
	let pv = 0;
	let vol = 0;
	for (let i = Math.max(0, startIndex); i < bars.length; i++) {
		const b = bars[i];
		if (!b || b.volume <= 0) continue;
		const typical = (b.high + b.low + b.close) / 3;
		pv +=
			b.turnover != null && b.turnover > 0 ? b.turnover : typical * b.volume;
		vol += b.volume;
	}
	return vol > 0 ? pv / vol : null;
};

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
		contractionCount: contractions.length,
		lastContractionEnd: last?.end ?? null,
	};
}

export function findNearestSwingResistance(
	series: DailyBar[],
	close: number,
): DailyBar | null {
	if (series.length < 5) return null;
	return series.slice(2, -2).reduce<DailyBar | null>((nearest, bar, index) => {
		if (bar.high < close * 1.01 || (nearest && nearest.high <= bar.high))
			return nearest;
		const neighbors = [
			series[index],
			series[index + 1],
			series[index + 3],
			series[index + 4],
		];
		return neighbors.every((other) => other.high < bar.high) ? bar : nearest;
	}, null);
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
	const barsBySymbol = new Map<string, DailyBar[]>();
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
		const rsAcceleration =
			rs21 != null && rs63 != null ? Number((rs21 - rs63).toFixed(2)) : null;
		const ema21 =
			bars.length >= 21
				? (emaSeries(
						bars.map((b) => b.close),
						21,
					).at(-1) ?? null)
				: null;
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
		test("sma50Above150And200", sma50! > sma150! && sma50! > sma200!);
		test("aboveSma50", close! > sma50!);
		test("distanceFromLow", close! >= low52! * 1.25);
		test("distanceFromHigh", close! >= high52! * 0.75);
		const pattern = hasHistory ? contractionEvidence(bars, atr14) : null;
		const anchorStart =
			pattern?.lastContractionEnd != null
				? Math.max(0, bars.length - 121 + pattern.lastContractionEnd)
				: Math.max(0, bars.length - 20);
		const baseAvwap = hasHistory
			? computeAnchoredVwap(bars, anchorStart)
			: null;
		const sessionVwap =
			latest && latest.volume > 0
				? latest.turnover != null && latest.turnover > 0
					? latest.turnover / latest.volume
					: (latest.high + latest.low + latest.close) / 3
				: null;
		if (hasHistory) barsBySymbol.set(stock.symbol, bars);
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
			ema21,
			baseAvwap,
			slope200Pct,
			rangePositionPct,
			relativeStrength,
			rsAcceleration,
			percentile: null,
			criteria,
			trendLeader: false,
			state: "unavailable",
			reason:
				!comparable && bars.length
					? "History does not match the observed IDX close."
					: "A continuous window of 260 completed sessions is required.",
			contractions: pattern?.contractions ?? [],
			contractionCount: pattern?.contractionCount ?? 0,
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
				isGreenBar &&
				(closeRangePct ?? 0) >= 50 &&
				(sessionVwap == null || (latest?.close ?? 0) >= sessionVwap)
					? "pass"
					: "fail";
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
			"sma50Above150And200",
			"aboveSma50",
			"distanceFromLow",
			"distanceFromHigh",
			"relativeStrength",
		];
		item.trendLeader =
			item.criteria.liquidity === "pass" &&
			item.percentile != null &&
			trendChecks.every((key) => item.criteria[key] === "pass");
		item.criteria.contraction = item.pivot == null ? "fail" : "pass";
		item.criteria.volumeDryUp =
			item.volumeDryUp != null && item.volumeDryUp <= 1.05 ? "pass" : "fail";
		item.criteria.breakoutVolume =
			item.breakoutVolume != null && item.breakoutVolume >= 1.5
				? "pass"
				: "fail";
		const symBars = barsBySymbol.get(item.symbol) ?? [];
		const latestBar = symBars.at(-1);
		const nearestRes =
			item.close != null
				? findNearestSwingResistance(symBars.slice(-252), item.close)
				: null;
		const pbAnchor =
			item.baseAvwap != null &&
			item.ema21 != null &&
			item.sma50 != null &&
			item.baseAvwap >= item.sma50 &&
			item.ema21 >= item.sma50
				? Math.max(item.baseAvwap, item.ema21)
				: (item.ema21 ?? item.baseAvwap ?? null);
		const pbLow =
			latestBar && pbAnchor != null ? Math.min(latestBar.low, pbAnchor) : null;
		const pbTick = pbLow != null ? getIdxPriceTick(Math.max(1, pbLow - 1)) : 1;
		const pbStop =
			pbLow != null ? roundToIdxTick(pbLow - 2 * pbTick, "down") : null;
		const isPullbackReady =
			item.trendLeader &&
			latestBar != null &&
			item.close != null &&
			item.sma50 != null &&
			pbAnchor != null &&
			pbStop != null &&
			(item.percentile ?? 0) >= 75 &&
			(item.foreignNet5d ?? 0) >= 0 &&
			(item.volumeDryUp ?? 9) <= 0.9 &&
			item.close >= item.sma50 &&
			item.criteria.candleQuality === "pass" &&
			latestBar.low <= pbAnchor * 1.015 &&
			latestBar.close >= pbAnchor * 0.99 &&
			(item.pivot == null || item.close <= item.pivot * 1.01) &&
			(item.close - pbStop) / item.close <= 0.1;

		if (
			item.trendLeader &&
			item.pivot != null &&
			item.stop != null &&
			item.close! <= item.stop
		) {
			item.state = "damaged";
			item.reason = "The close breached the contraction low.";
		} else if (
			item.trendLeader &&
			item.pivot != null &&
			item.close! > item.pivot * 1.05
		) {
			item.state = "extended";
			item.reason = "The close is more than 5% above the pivot.";
		} else if (
			item.trendLeader &&
			item.pivot != null &&
			item.stop != null &&
			item.criteria.pivotCross === "pass" &&
			item.criteria.breakoutVolume === "pass" &&
			item.criteria.candleQuality === "pass" &&
			(item.volumeDryUp == null || item.volumeDryUp <= 1.05)
		) {
			item.state = "confirmed";
			item.resistance = nearestRes?.high ?? null;
			item.resistanceSession = nearestRes?.session ?? null;
			item.reason =
				"The completed session crossed the pivot with a strong green close above session VWAP on at least 1.5 times average volume.";
		} else if (isPullbackReady) {
			item.state = "pullback_ready";
			item.stop = item.stop ?? pbStop;
			item.pivot = item.pivot ?? roundToIdxTick(latestBar!.high, "up");
			item.resistance = nearestRes?.high ?? null;
			item.resistanceSession = nearestRes?.session ?? null;
			item.reason =
				"Stage-2 leader pulled back on dry-up volume to EMA21 / Base AVWAP and reversed green.";
		} else if (!item.trendLeader || item.pivot == null || item.stop == null) {
			item.state = "no_setup";
			item.reason = "The trend, liquidity, or contraction check did not pass.";
		} else {
			item.state = "developing";
			item.resistance = nearestRes?.high ?? null;
			item.resistanceSession = nearestRes?.session ?? null;
			item.reason =
				item.criteria.pivotCross === "pass"
					? "Pivot crossed, but candle close, VWAP, or dry-up quality did not confirm."
					: "The base meets the contraction check. Await a confirmed breakout.";
		}
	}

	// Compute rolling 8-EMA (% > SMA50), 20-EMA (% > SMA200), Pink Zone, and cyclical vs defensive spread.
	const CYCLICAL_SECTORS = new Set([
		"Banking",
		"Energy",
		"Basic Materials",
		"Industrials",
		"Property",
		"Technology",
		"Transportation",
	]);
	const DEFENSIVE_SECTORS = new Set([
		"Consumer",
		"Healthcare",
		"Infrastructure",
	]);
	const daily50 = new Array<{ above: number; total: number }>(25)
		.fill(null as never)
		.map(() => ({ above: 0, total: 0 }));
	const daily200 = new Array<{ above: number; total: number }>(25)
		.fill(null as never)
		.map(() => ({ above: 0, total: 0 }));
	for (const stock of universe) {
		const bars = seriesThrough(
			rows[stock.symbol] ?? [],
			sessions,
			285,
			session,
		);
		for (let offset = 0; offset < 25; offset++) {
			const end = bars.length - (24 - offset);
			if (end < 50) continue;
			const closeBar = bars[end - 1]?.close;
			if (!closeBar) continue;
			const avg50 = mean(bars.slice(end - 50, end).map((b) => b.close));
			daily50[offset].total++;
			if (closeBar > avg50) daily50[offset].above++;
			if (end >= 200) {
				const avg200 = mean(bars.slice(end - 200, end).map((b) => b.close));
				daily200[offset].total++;
				if (closeBar > avg200) daily200[offset].above++;
			}
		}
	}
	const pct50Series = daily50
		.filter((d) => d.total >= 20)
		.map((d) => (d.above / d.total) * 100);
	const pct200Series = daily200
		.filter((d) => d.total >= 20)
		.map((d) => (d.above / d.total) * 100);
	const fastSeries = emaSeries(pct50Series, 8);
	const slowSeries = emaSeries(pct200Series, 20);
	const fastBreadth8Pct = fastSeries.length
		? Number(fastSeries.at(-1)!.toFixed(1))
		: null;
	const slowBreadth200Pct = slowSeries.length
		? Number(slowSeries.at(-1)!.toFixed(1))
		: null;
	const slowSlope5d =
		slowSeries.length >= 6
			? slowSeries.at(-1)! - slowSeries[slowSeries.length - 6]
			: 0;
	const inPinkZone =
		fastBreadth8Pct != null &&
		slowBreadth200Pct != null &&
		fastBreadth8Pct < slowBreadth200Pct &&
		slowSlope5d < 0;
	const breadthDivergence20dPp =
		pct50Series.length >= 21
			? Number(
					(pct50Series.at(-1)! - pct50Series[pct50Series.length - 21]).toFixed(
						1,
					),
				)
			: null;
	const cycVals: number[] = [];
	const defVals: number[] = [];
	for (const [sectorName, sBreadth] of Object.entries(breadth.sectors)) {
		if (sBreadth.covered50 < 2) continue;
		const pctAbove = (sBreadth.above50 / sBreadth.covered50) * 100;
		if (CYCLICAL_SECTORS.has(sectorName)) cycVals.push(pctAbove);
		else if (DEFENSIVE_SECTORS.has(sectorName)) defVals.push(pctAbove);
	}
	const cyclicalVsDefensivePp =
		cycVals.length > 0 && defVals.length > 0
			? Number((mean(cycVals) - mean(defVals)).toFixed(1))
			: null;
	breadth.fastBreadth8Pct = fastBreadth8Pct;
	breadth.slowBreadth200Pct = slowBreadth200Pct;
	breadth.inPinkZone = inPinkZone;
	breadth.breadthDivergence20dPp = breadthDivergence20dPp;
	breadth.cyclicalVsDefensivePp = cyclicalVsDefensivePp;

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
	const isLockedBar = (bar: DailyBar, prevClose: number) =>
		bar.volume <= 0 ||
		(bar.open === bar.high &&
			bar.open === bar.low &&
			Math.abs(pct(bar.close, prevClose)) >= 6.8);
	const continuous = (count: number) =>
		!!origin &&
		after.length >= count &&
		after
			.slice(0, count)
			.every(
				(bar, i) =>
					bar &&
					!bar.discontinuity &&
					Math.abs(pct(bar.close, i ? after[i - 1]!.close : origin.close)) <=
						35.001,
			);
	const tradableEnd = (count: number) =>
		continuous(count) &&
		!isLockedBar(
			after[count - 1]!,
			count > 1 ? after[count - 2]!.close : origin!.close,
		);
	const forward5 = tradableEnd(5) ? pct(after[4]!.close, origin!.close) : null;
	const forward20 = tradableEnd(20)
		? pct(after[19]!.close, origin!.close)
		: null;
	const entry = after[0]?.open;
	const stop = signal.stop;
	const pivot = signal.pivot;
	const stopWidthPct =
		signal.close && stop && signal.close > 0
			? (signal.close - stop) / signal.close
			: 0;
	if (
		!continuous(20) ||
		!origin ||
		!entry ||
		!stop ||
		!pivot ||
		entry <= stop ||
		entry > pivot * 1.05 ||
		stopWidthPct > 0.1 ||
		isLockedBar(after[0]!, origin.close) ||
		signal.distressedNotation
	) {
		return { forward5, forward20, replayNetR: null, replayExit: null };
	}
	const target = signal.resistance
		? Math.max(
				roundToIdxTick(entry, "up"),
				stepDownOneIdxTick(signal.resistance),
			)
		: roundToIdxTick(entry + 3 * (entry - stop), "up");
	const tradeRisk = netTradeRisk(entry, stop, target);
	if (!tradeRisk || tradeRisk.loss <= 0 || (tradeRisk.ratio ?? 0) < 2) {
		return { forward5, forward20, replayNetR: null, replayExit: null };
	}
	const cost = tradeRisk.outlay;
	const risk = tradeRisk.loss;
	let queuedStop = false;
	for (let i = 0; i < 20; i++) {
		const bar = after[i]!;
		const prevClose = i === 0 ? origin.close : after[i - 1]!.close;
		if (isLockedBar(bar, prevClose)) {
			queuedStop ||= bar.low <= stop || bar.close <= stop;
			continue;
		}
		if (queuedStop || bar.open <= stop)
			return {
				forward5,
				forward20,
				replayNetR: (modeledFill(bar.open, "sell") - cost) / risk,
				replayExit: "stop" as const,
			};
		if (bar.open >= target)
			return {
				forward5,
				forward20,
				replayNetR: (modeledFill(target, "sell") - cost) / risk,
				replayExit: "target" as const,
			};
		if (bar.low <= stop)
			return {
				forward5,
				forward20,
				replayNetR: (modeledFill(stop, "sell") - cost) / risk,
				replayExit: "stop" as const,
			};
		if (bar.high >= target)
			return {
				forward5,
				forward20,
				replayNetR: (modeledFill(target, "sell") - cost) / risk,
				replayExit: "target" as const,
			};
	}
	return {
		forward5,
		forward20,
		replayNetR: (modeledFill(after[19]!.close, "sell") - cost) / risk,
		replayExit: "time" as const,
	};
}
