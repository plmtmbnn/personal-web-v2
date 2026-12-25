import type { IDXStock } from "../types";
import { getIdxAutoRejectionLimits, roundToIdxTick } from "../utils";
import {
	type DailyBar,
	type DevelopingCandidate,
	type ResearchSnapshot,
	seriesThrough,
	type SwingCandidate,
} from "./idx-research";
import { MIN_NET_RR, netTradeRisk } from "./paper-risk";

export const SWING_TURNOVER_SESSIONS = 20;
const MIN_TURNOVER_SESSIONS = 15;
const MIN_MEDIAN_TURNOVER = 5_000_000_000;
const MIN_PRICE_IDR = 100;
const MAX_STOP_LOSS_PCT = 0.1;
const RESISTANCE_SESSIONS = 252;

export function swingTradability(row: IDXStock | undefined) {
	const remarks = row?.Remarks?.trim();
	if (!row || !remarks || !/^[A-Z0-9-]{20,40}$/.test(remarks)) return "unknown";
	// The IDX summary ends its special-notation flags with X for the Watchlist Board.
	if (remarks.endsWith("X")) return "blocked";
	const quantities = [
		row.Volume,
		row.Frequency,
		row.Bid,
		row.BidVolume,
		row.Offer,
		row.OfferVolume,
	];
	if (!quantities.every(Number.isFinite)) return "unknown";
	return quantities.every((quantity) => quantity > 0) && row.OfferVolume >= 100
		? "tradable"
		: "blocked";
}

export function regularTurnoverBySession(bars: DailyBar[]) {
	return new Map(
		bars.flatMap((bar) =>
			bar.provider === "idx" &&
			bar.adjustment === "observed" &&
			bar.turnover != null
				? [[bar.session, bar.turnover] as const]
				: [],
		),
	);
}

function computeQualityScore(input: {
	percentile: number | null;
	breakoutVolume: number;
	closeRangePct: number | null;
	volumeDryUp: number | null;
	foreignNet1d: number | null;
	foreignNet5d: number | null;
	sectorBreadthPct: number | null;
	negoRatio?: number;
	sma50ExtensionPct?: number | null;
}) {
	const rsPts =
		input.percentile != null
			? Math.min(30, Math.max(0, ((input.percentile - 60) / 40) * 30))
			: 15;
	const volPts = Math.min(
		15,
		Math.max(0, ((input.breakoutVolume - 1.5) / 2.0) * 15),
	);
	const rangePts =
		input.closeRangePct != null
			? Math.min(10, Math.max(0, ((input.closeRangePct - 50) / 50) * 10))
			: 5;
	const dryUpPts =
		input.volumeDryUp == null
			? 10
			: input.volumeDryUp <= 0.7
				? 20
				: input.volumeDryUp <= 1.05
					? Math.max(0, ((1.05 - input.volumeDryUp) / 0.35) * 20)
					: 0;
	const f1 = input.foreignNet1d;
	const f5 = input.foreignNet5d;
	const foreignPts =
		f1 == null && f5 == null
			? 7
			: (f5 ?? f1 ?? 0) > 0 && (f1 ?? 0) >= 0
				? 15
				: (f5 ?? 0) > 0 || (f1 ?? 0) > 0
					? 10
					: 0;
	const sectorPts =
		input.sectorBreadthPct != null
			? Math.min(10, Math.max(0, (input.sectorBreadthPct / 100) * 10))
			: 5;
	const negoPenalty = (input.negoRatio ?? 0) >= 25 ? 10 : 0;
	const extensionPenalty =
		input.sma50ExtensionPct != null && input.sma50ExtensionPct > 20 ? 8 : 0;
	return Math.max(
		0,
		Math.round(
			rsPts +
				volPts +
				rangePts +
				dryUpPts +
				foreignPts +
				sectorPts -
				negoPenalty -
				extensionPenalty,
		),
	);
}

export function buildSwingScan(
	research: Pick<ResearchSnapshot, "session" | "results"> & {
		breadth?: ResearchSnapshot["breadth"];
	},
	history: Record<string, DailyBar[]>,
	sessions: string[],
	stocks: ReadonlyMap<string, IDXStock>,
): NonNullable<ResearchSnapshot["swingScan"]> {
	const priorSessions = sessions
		.filter((date) => date < research.session)
		.slice(-SWING_TURNOVER_SESSIONS);
	const candidates: SwingCandidate[] = [];
	const developing: DevelopingCandidate[] = [];
	let missingEvidence = 0;
	for (const signal of Object.values(research.results)) {
		const { symbol, pivot, stop, close, breakoutVolume } = signal;
		const isConfirmed = signal.state === "confirmed";
		const isDeveloping = signal.state === "developing";
		if (
			(!isConfirmed && !isDeveloping) ||
			!signal.trendLeader ||
			!pivot ||
			!stop ||
			!close
		)
			continue;
		if (close < MIN_PRICE_IDR) continue;
		const maxStopWidth =
			signal.atr14 != null
				? Math.max(
						0.08,
						Math.min(MAX_STOP_LOSS_PCT, (2.2 * signal.atr14) / close),
					)
				: MAX_STOP_LOSS_PCT;
		if (isConfirmed) {
			if ((close - stop) / close > maxStopWidth || (breakoutVolume ?? 0) < 1.5)
				continue;
		} else {
			const distanceToPivotPct = ((pivot - close) / close) * 100;
			if (distanceToPivotPct < 0 || distanceToPivotPct > 6) continue;
		}
		const row = stocks.get(symbol);
		const tradability = swingTradability(row);
		if (tradability === "blocked") continue;
		if (tradability === "unknown" || row?.Close !== close) {
			if (isConfirmed) missingEvidence++;
			continue;
		}
		const bars = history[symbol] ?? [];
		const series = seriesThrough(
			bars,
			sessions,
			RESISTANCE_SESSIONS + 1,
			research.session,
		);
		const turnover = regularTurnoverBySession(bars);
		const turnoverValues = priorSessions.flatMap((day) =>
			turnover.has(day) ? [turnover.get(day)!] : [],
		);
		if (
			series.length < RESISTANCE_SESSIONS + 1 ||
			turnoverValues.length < MIN_TURNOVER_SESSIONS
		) {
			if (isConfirmed) missingEvidence++;
			continue;
		}
		turnoverValues.sort((a, b) => a - b);
		const mid = Math.floor(turnoverValues.length / 2);
		const medianTurnover =
			turnoverValues.length % 2 === 0
				? (turnoverValues[mid - 1] + turnoverValues[mid]) / 2
				: turnoverValues[mid];
		if (medianTurnover < MIN_MEDIAN_TURNOVER) continue;

		if (isDeveloping) {
			developing.push({
				symbol,
				sector: signal.sector,
				close,
				pivot,
				stop,
				percentile: signal.percentile ?? null,
				volumeDryUp: signal.volumeDryUp ?? null,
				distanceToPivotPct: Number(
					(((pivot - close) / close) * 100).toFixed(2),
				),
				foreignNet5d: signal.foreignNet5d ?? null,
				medianTurnover,
			});
			continue;
		}

		const resistance = series
			.slice(2, -2)
			.reduce<DailyBar | null>((nearest, bar, index) => {
				if (bar.high <= close || (nearest && nearest.high <= bar.high))
					return nearest;
				const neighbors = [
					series[index],
					series[index + 1],
					series[index + 3],
					series[index + 4],
				];
				return neighbors.every((other) => other.high < bar.high)
					? bar
					: nearest;
			}, null);
		const isBlueSky = !resistance;
		const target = resistance
			? roundToIdxTick(Math.ceil(resistance.high) - 1)
			: roundToIdxTick(
					Math.max(
						close + 4 * (close - stop),
						signal.atr14
							? close + 4 * signal.atr14
							: close + 4 * (close - stop),
					),
					"up",
				);
		const resistancePrice = resistance ? resistance.high : target;
		const resistanceSession = resistance
			? resistance.session
			: research.session;
		const entryLow = roundToIdxTick(pivot, "down");
		const netRAtClose = netTradeRisk(close, stop, target)?.ratio;
		if (close < entryLow || netRAtClose == null || netRAtClose < MIN_NET_RR)
			continue;

		const atrCap = signal.atr14 != null ? pivot + signal.atr14 : pivot * 1.05;
		let entryHigh = roundToIdxTick(Math.min(pivot * 1.05, atrCap, target - 1));
		const sectorBreadth =
			signal.sector && research.breadth?.sectors?.[signal.sector];
		const sectorBreadthPct =
			sectorBreadth && sectorBreadth.covered50 > 0
				? Math.round((sectorBreadth.above50 / sectorBreadth.covered50) * 100)
				: null;
		const totalRegNego = (row?.Value ?? 0) + (row?.NonRegularValue ?? 0);
		const negoRatio =
			totalRegNego > 0 && row?.NonRegularValue
				? Math.round((row.NonRegularValue / totalRegNego) * 100)
				: 0;
		const sma50ExtensionPct =
			signal.sma50 != null && signal.sma50 > 0
				? ((close - signal.sma50) / signal.sma50) * 100
				: null;
		const qualityScore = computeQualityScore({
			percentile: signal.percentile ?? null,
			breakoutVolume: breakoutVolume!,
			closeRangePct: signal.closeRangePct ?? null,
			volumeDryUp: signal.volumeDryUp ?? null,
			foreignNet1d: signal.foreignNet1d ?? null,
			foreignNet5d: signal.foreignNet5d ?? null,
			sectorBreadthPct,
			negoRatio,
			sma50ExtensionPct,
		});
		const chartStart = Math.max(0, series.length - 60);
		const chart = series.slice(chartStart).map((point, offset) => {
			const end = chartStart + offset + 1;
			const sma50 =
				end >= 50
					? series
							.slice(end - 50, end)
							.reduce((sum, bar) => sum + bar.close, 0) / 50
					: null;
			return { session: point.session, close: point.close, sma50 };
		});

		const araPrice =
			row?.Previous && row.Previous > 0
				? getIdxAutoRejectionLimits(row.Previous).araPrice
				: 0;
		const nearAraWarning = araPrice > 0 && close >= araPrice * 0.985;

		for (; entryHigh >= close; ) {
			const netRAtCap = netTradeRisk(entryHigh, stop, target)?.ratio;
			if (netRAtCap != null && netRAtCap >= MIN_NET_RR) {
				candidates.push({
					symbol,
					sector: signal.sector,
					close,
					pivot,
					entryLow,
					entryHigh,
					stop,
					target,
					resistance: resistancePrice,
					resistanceSession,
					breakoutVolume: breakoutVolume!,
					medianTurnover,
					netRAtClose,
					netRAtCap,
					qualityScore,
					relativeStrength: signal.relativeStrength ?? null,
					percentile: signal.percentile ?? null,
					volumeDryUp: signal.volumeDryUp ?? null,
					closeRangePct: signal.closeRangePct ?? null,
					foreignNet1d: signal.foreignNet1d ?? null,
					foreignNet5d: signal.foreignNet5d ?? null,
					negoRatio,
					isBlueSky,
					nearAraWarning,
					sectorBreadthPct,
					chart,
				});
				break;
			}
			const nextEntryHigh = roundToIdxTick(entryHigh - 1);
			if (nextEntryHigh >= entryHigh) break;
			entryHigh = nextEntryHigh;
		}
	}
	return {
		candidates: candidates
			.sort(
				(a, b) =>
					(b.qualityScore ?? 0) - (a.qualityScore ?? 0) ||
					b.netRAtClose - a.netRAtClose ||
					b.medianTurnover - a.medianTurnover ||
					a.symbol.localeCompare(b.symbol),
			)
			.slice(0, 5),
		developing: developing
			.sort(
				(a, b) =>
					(b.percentile ?? 0) - (a.percentile ?? 0) ||
					(b.foreignNet5d ?? 0) - (a.foreignNet5d ?? 0) ||
					a.distanceToPivotPct - b.distanceToPivotPct ||
					(a.volumeDryUp ?? 9) - (b.volumeDryUp ?? 9) ||
					a.symbol.localeCompare(b.symbol),
			)
			.slice(0, 5),
		missingEvidence,
	};
}
