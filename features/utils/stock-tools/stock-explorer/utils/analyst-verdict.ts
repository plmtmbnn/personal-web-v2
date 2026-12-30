import type { ProcessedStock, StockTradePlan } from "../types";
import { roundToIdxTick } from "../utils";
import type {
	DevelopingCandidate,
	StockResearch,
	SwingCandidate,
} from "./idx-research";
import { calculateStockTradePlan } from "./opportunityPredicates";
import { MIN_NET_RR, netTradeRisk } from "./paper-risk";

export type AnalystSetupPosture = "confirmed" | "developing" | "no_entry";

export interface AnalystVerdict {
	posture: AnalystSetupPosture;
	badgeLabel: string;
	headline: string;
	reason: string;
	qualityScore: number | null;
	entryLabel: string | null;
	entryLow: number | null;
	entryHigh: number | null;
	stopPrice: number | null;
	stopPct: number | null;
	targetPrice: number | null;
	targetPct: number | null;
	netRr: number | null;
	isBlueSky: boolean;
	warnings: string[];
	referenceLevels: {
		pivot: number | null;
		stop: number | null;
		vwap: number;
		atr14: number | null;
	};
	simulatorPlan: StockTradePlan;
}

function pctDelta(from: number, to: number): number {
	if (from <= 0) return 0;
	return Number((((to - from) / from) * 100).toFixed(2));
}

function buildWarnings(
	stock: ProcessedStock,
	swingCandidate?: SwingCandidate | DevelopingCandidate | null,
	research?: StockResearch | null,
): string[] {
	const warnings: string[] = [];
	if (
		swingCandidate &&
		"nearAraWarning" in swingCandidate &&
		swingCandidate.nearAraWarning
	) {
		warnings.push("Near-ARA gap risk");
	} else if (stock.ARARisk === "Near ARA") {
		warnings.push("Near ARA ceiling");
	} else if (stock.ARARisk === "Near ARB") {
		warnings.push("Near ARB floor");
	}
	if (stock.NegoRatio >= 25) {
		warnings.push(`High Nego crossing (${stock.NegoRatio}%)`);
	}
	if (stock.FreeFloatPct != null && stock.FreeFloatPct < 15) {
		warnings.push(`Low free float (${stock.FreeFloatPct.toFixed(1)}%)`);
	}
	if (stock.RemarksInfo && stock.RemarksInfo.specialNotations.length > 0) {
		warnings.push(
			`BEI notation: ${stock.RemarksInfo.specialNotations.join(", ")}`,
		);
	}
	if (research?.volumeDryUp != null && research.volumeDryUp > 1.05) {
		warnings.push(
			`Heavy base volume (dry-up ${research.volumeDryUp.toFixed(2)}x)`,
		);
	}
	if (research?.percentile != null && research.percentile < 70) {
		warnings.push(`Lagging RS rank (${Math.round(research.percentile)}th pct)`);
	}
	if (research?.sma50 != null && stock.Close > research.sma50 * 1.2) {
		const extPct = ((stock.Close - research.sma50) / research.sma50) * 100;
		warnings.push(`Extended +${extPct.toFixed(1)}% above 50D SMA`);
	}
	return warnings;
}

function buildTradableSimulatorPlan(
	basePlan: StockTradePlan,
	entryLow: number,
	entryHigh: number,
	stopLoss: number,
	target1: number,
	netRr: number | null,
	netLoss: number | null,
	setupNote: string,
): StockTradePlan {
	const target1Pct = pctDelta(entryHigh, target1);
	const riskPerShare = Math.max(1, entryHigh - stopLoss);
	return {
		...basePlan,
		entryLow,
		entryHigh,
		stopLoss,
		stopLossPct: pctDelta(entryHigh, stopLoss),
		target1,
		target1Pct,
		target2: target1,
		target2Pct: target1Pct,
		riskRewardRatio: Number(((target1 - entryHigh) / riskPerShare).toFixed(2)),
		netRiskRewardRatio: netRr,
		netLossPerShare: netLoss,
		setupBucket: "swing",
		setupNote,
		isTradableSetup: true,
		avoidReason: undefined,
	};
}

export function resolveAnalystVerdict(input: {
	stock: ProcessedStock;
	swingCandidate?: SwingCandidate | DevelopingCandidate | null;
	research?: StockResearch | null;
}): AnalystVerdict {
	const { stock, swingCandidate, research } = input;
	const basePlan = stock.TradePlan ?? calculateStockTradePlan(stock);
	const vwap =
		stock.VWAP ||
		(stock.Volume > 0 ? Math.round(stock.Value / stock.Volume) : stock.Close);
	const warnings = buildWarnings(stock, swingCandidate, research);

	const referenceLevels = {
		pivot:
			swingCandidate?.pivot ??
			(research?.pivot != null ? roundToIdxTick(research.pivot, "up") : null),
		stop:
			swingCandidate?.stop ??
			(research?.stop != null ? roundToIdxTick(research.stop, "down") : null),
		vwap,
		atr14: research?.atr14 ?? null,
	};

	const hardBlockReason = stock.RemarksInfo?.isWatchlistFca
		? "Watchlist Board (Notasi X, Full Call Auction) is excluded from standard swing execution."
		: stock.ARARisk === "ARA"
			? "Locked at ARA ceiling with zero offer liquidity. Do not chase."
			: stock.ARARisk === "ARB"
				? "Locked at ARB floor with zero bid liquidity. Wait for absorption."
				: stock.Close > 0 && stock.Close < 100
					? "Price is below the Rp 100 minimum swing liquidity floor."
					: null;

	if (hardBlockReason) {
		return {
			posture: "no_entry",
			badgeLabel: "No swing entry",
			headline: "Execution blocked by exchange constraints",
			reason: hardBlockReason,
			qualityScore:
				swingCandidate && "qualityScore" in swingCandidate
					? (swingCandidate.qualityScore ?? null)
					: null,
			entryLabel: null,
			entryLow: null,
			entryHigh: null,
			stopPrice: null,
			stopPct: null,
			targetPrice: null,
			targetPct: null,
			netRr: null,
			isBlueSky: false,
			warnings,
			referenceLevels,
			simulatorPlan: {
				...basePlan,
				isTradableSetup: false,
				avoidReason: hardBlockReason,
			},
		};
	}

	// 1. Confirmed VCP breakout (shortlist candidate or full-universe research)
	if (swingCandidate && "entryHigh" in swingCandidate) {
		const net = netTradeRisk(
			swingCandidate.entryHigh,
			swingCandidate.stop,
			swingCandidate.target,
		);
		const netRr = net?.ratio ?? swingCandidate.netRAtCap;
		return {
			posture: "confirmed",
			badgeLabel: "Confirmed VCP breakout",
			headline: "Opening buy range active above VCP pivot",
			reason:
				research?.reason ??
				"Trend leader cleared its contraction pivot on expanding volume with >= 2.0R net reward.",
			qualityScore: swingCandidate.qualityScore ?? null,
			entryLabel: "Buy range",
			entryLow: swingCandidate.entryLow,
			entryHigh: swingCandidate.entryHigh,
			stopPrice: swingCandidate.stop,
			stopPct: pctDelta(swingCandidate.entryHigh, swingCandidate.stop),
			targetPrice: swingCandidate.target,
			targetPct: pctDelta(swingCandidate.entryHigh, swingCandidate.target),
			netRr,
			isBlueSky: Boolean(swingCandidate.isBlueSky),
			warnings,
			referenceLevels,
			simulatorPlan: buildTradableSimulatorPlan(
				basePlan,
				swingCandidate.entryLow,
				swingCandidate.entryHigh,
				swingCandidate.stop,
				swingCandidate.target,
				netRr,
				net?.loss ?? basePlan.netLossPerShare ?? null,
				"IDX Swing Scanner confirmed VCP breakout levels.",
			),
		};
	}

	if (
		research?.state === "confirmed" &&
		research.pivot != null &&
		research.stop != null &&
		research.close != null
	) {
		const entryLow = roundToIdxTick(research.pivot, "down");
		const atrCap =
			research.atr14 != null
				? research.pivot + research.atr14
				: research.pivot * 1.05;
		const maxCap = roundToIdxTick(
			Math.min(research.pivot * 1.05, atrCap),
			"down",
		);
		const stopPrice = roundToIdxTick(research.stop, "down");
		const riskSpan = Math.max(research.close - stopPrice, research.atr14 ?? 0);
		const isBlueSky = research.resistance === null;
		const targetPrice = research.resistance
			? Math.max(
					research.close,
					roundToIdxTick(Math.ceil(research.resistance) - 1, "down"),
				)
			: roundToIdxTick(research.close + 4 * riskSpan, "up");
		const extendedReason =
			research.close > maxCap
				? "Close is extended above the pivot ATR buy cap. Wait for a pullback."
				: research.close < entryLow
					? "Close slipped back below the breakout pivot."
					: null;
		if (extendedReason) {
			return {
				posture: "no_entry",
				badgeLabel: "No swing entry",
				headline: "Price outside valid pivot buy range",
				reason: extendedReason,
				qualityScore: null,
				entryLabel: null,
				entryLow: null,
				entryHigh: null,
				stopPrice: null,
				stopPct: null,
				targetPrice: null,
				targetPct: null,
				netRr: null,
				isBlueSky: false,
				warnings,
				referenceLevels,
				simulatorPlan: {
					...basePlan,
					isTradableSetup: false,
					avoidReason: extendedReason,
				},
			};
		}

		// Walk down from maxCap to the highest tick preserving >= MIN_NET_RR, matching swing-scanner.
		let entryHigh = roundToIdxTick(Math.min(maxCap, targetPrice - 1), "down");
		let matchedNet: ReturnType<typeof netTradeRisk> = null;
		while (entryHigh >= research.close) {
			const candidateNet = netTradeRisk(entryHigh, stopPrice, targetPrice);
			if (candidateNet?.ratio != null && candidateNet.ratio >= MIN_NET_RR) {
				matchedNet = candidateNet;
				break;
			}
			const nextHigh = roundToIdxTick(entryHigh - 1, "down");
			if (nextHigh >= entryHigh) break;
			entryHigh = nextHigh;
		}
		const netRr = matchedNet?.ratio ?? null;

		if (
			!matchedNet ||
			netRr == null ||
			netRr < MIN_NET_RR ||
			entryHigh <= stopPrice
		) {
			const reason =
				"Confirmed pivot cross, but fee-adjusted Net R is below 2.0R at buy cap.";
			return {
				posture: "no_entry",
				badgeLabel: "No swing entry",
				headline: "Insufficient net reward at buy cap",
				reason,
				qualityScore: null,
				entryLabel: null,
				entryLow: null,
				entryHigh: null,
				stopPrice: null,
				stopPct: null,
				targetPrice: null,
				targetPct: null,
				netRr,
				isBlueSky: false,
				warnings,
				referenceLevels,
				simulatorPlan: {
					...basePlan,
					isTradableSetup: false,
					avoidReason: reason,
				},
			};
		}

		return {
			posture: "confirmed",
			badgeLabel: "Confirmed VCP breakout",
			headline: "Confirmed VCP breakout (outside top-5 shortlist)",
			reason: research.reason,
			qualityScore: null,
			entryLabel: "Buy range",
			entryLow,
			entryHigh,
			stopPrice,
			stopPct: pctDelta(entryHigh, stopPrice),
			targetPrice,
			targetPct: pctDelta(entryHigh, targetPrice),
			netRr,
			isBlueSky,
			warnings,
			referenceLevels,
			simulatorPlan: buildTradableSimulatorPlan(
				basePlan,
				entryLow,
				entryHigh,
				stopPrice,
				targetPrice,
				netRr,
				matchedNet.loss ?? basePlan.netLossPerShare ?? null,
				"260-session VCP confirmed breakout levels.",
			),
		};
	}

	// 2. Developing VCP base (watchlist candidate or full-universe research)
	const developingPivot =
		swingCandidate && !("entryHigh" in swingCandidate)
			? swingCandidate.pivot
			: research?.state === "developing"
				? research.pivot
				: null;
	const developingStop =
		swingCandidate && !("entryHigh" in swingCandidate)
			? swingCandidate.stop
			: research?.state === "developing"
				? research.stop
				: null;

	if (
		developingPivot != null &&
		developingStop != null &&
		developingPivot > developingStop
	) {
		const entryPrice = roundToIdxTick(developingPivot, "up");
		const stopPrice = roundToIdxTick(developingStop, "down");
		const targetPrice = roundToIdxTick(
			entryPrice + 3 * (entryPrice - stopPrice),
			"up",
		);
		const net = netTradeRisk(entryPrice, stopPrice, targetPrice);
		const netRr = net?.ratio ?? null;
		const stopPct = pctDelta(entryPrice, stopPrice);
		const plan = buildTradableSimulatorPlan(
			basePlan,
			entryPrice,
			entryPrice,
			stopPrice,
			targetPrice,
			netRr,
			net?.loss ?? basePlan.netLossPerShare ?? null,
			"Pre-pivot VCP watchlist trigger setup (enter only on breakout confirmation).",
		);
		const withinRiskLimits =
			netRr != null && netRr >= MIN_NET_RR && Math.abs(stopPct) <= 10;

		return {
			posture: "developing",
			badgeLabel: "Developing VCP base",
			headline: "Wait for volume-backed close above pivot",
			reason:
				research?.reason ??
				"Stage-2 base tightening below pivot. Set an alert at the trigger price rather than buying early.",
			qualityScore: null,
			entryLabel: "Pivot trigger (wait for breakout)",
			entryLow: entryPrice,
			entryHigh: entryPrice,
			stopPrice,
			stopPct,
			targetPrice,
			targetPct: pctDelta(entryPrice, targetPrice),
			netRr,
			isBlueSky: false,
			warnings,
			referenceLevels,
			simulatorPlan: withinRiskLimits
				? plan
				: {
						...plan,
						isTradableSetup: false,
						avoidReason:
							Math.abs(stopPct) > 10
								? "Base stop width exceeds the 10% swing risk cap."
								: "Projected fee-adjusted Net R is below 2.0R.",
					},
		};
	}

	// 3. Extended, damaged, no_setup, or unavailable snapshot
	const reason =
		research?.reason ??
		"260-session VCP snapshot unavailable; showing session quote telemetry only.";
	const headline =
		research?.state === "extended"
			? "Price extended above valid pivot buy cap"
			: research?.state === "damaged"
				? "Trend structure or moving average support damaged"
				: research?.state === "no_setup"
					? "No tight VCP contraction setup detected"
					: "260-session VCP research unavailable";

	return {
		posture: "no_entry",
		badgeLabel: "No swing entry",
		headline,
		reason,
		qualityScore: null,
		entryLabel: null,
		entryLow: null,
		entryHigh: null,
		stopPrice: null,
		stopPct: null,
		targetPrice: null,
		targetPct: null,
		netRr: null,
		isBlueSky: false,
		warnings,
		referenceLevels,
		simulatorPlan: {
			...basePlan,
			isTradableSetup: false,
			avoidReason: reason,
		},
	};
}
