import { z } from "zod";
import { MODEL_VERSION } from "@/features/investment/lib/engine/evidence";
import type {
	CompassBridgeSummary,
	StockPick,
	StockPickThesis,
} from "../types";
import { getIdxPriceTick, roundToIdxTick } from "../utils";

export const MIN_NET_RR = 2;
export const IDX_FEES = { buy: 0.0015, sell: 0.0025, slippageTicks: 1 };
export const SHARES_PER_LOT = 100;
export const MAX_IDX_PORTFOLIO_HEAT_PCT = 6.0;
export const MAX_IDX_SECTOR_PCT = 30.0;
export const IDX_TURNOVER_PARTICIPATION_PCT = 0.015;
export const IDX_STOP_COOLDOWN_DAYS = 5;

export function idxCostsWithSpread(bid?: number, offer?: number) {
	if (
		bid != null &&
		offer != null &&
		Number.isFinite(bid) &&
		Number.isFinite(offer) &&
		bid > 0 &&
		offer > bid
	) {
		const tick = getIdxPriceTick(bid);
		const spreadTicks = Math.min(
			6,
			Math.max(1, Math.round((offer - bid) / tick)),
		);
		return { ...IDX_FEES, slippageTicks: spreadTicks };
	}
	return IDX_FEES;
}

export function modeledFill(
	price: number,
	side: "buy" | "sell",
	costs = IDX_FEES,
) {
	let fill = roundToIdxTick(price, side === "buy" ? "up" : "down");
	for (let i = 0; i < costs.slippageTicks; i++) {
		fill =
			side === "buy"
				? fill + getIdxPriceTick(fill)
				: Math.max(1, fill - getIdxPriceTick(fill - 1));
	}
	return fill * (side === "buy" ? 1 + costs.buy : 1 - costs.sell);
}

export function netTradeRisk(
	entry: number,
	stop: number,
	target: number,
	costs = IDX_FEES,
) {
	if (
		!Number.isFinite(entry) ||
		!Number.isFinite(stop) ||
		stop <= 0 ||
		stop >= entry
	)
		return null;
	const outlay = modeledFill(entry, "buy", costs);
	const loss = outlay - modeledFill(stop, "sell", costs);
	const reward =
		Number.isFinite(target) && target > entry
			? modeledFill(target, "sell", costs) - outlay
			: null;
	return { outlay, loss, reward, ratio: reward == null ? null : reward / loss };
}

export function stockPickBucket(thesis?: StockPickThesis) {
	return thesis === "Compass Core Tranche" ||
		thesis === "Foreign Flow Surge" ||
		thesis === "Value Accumulation"
		? "core"
		: "swing";
}

export type EntryCheck =
	| "data"
	| "regime"
	| "liquidity"
	| "invalidation"
	| "size"
	| "capacity"
	| "net_risk_reward";
export function hasBlockingEntryChecks(failed: readonly EntryCheck[]): boolean {
	return failed.some(
		(check) => check !== "liquidity" && check !== "net_risk_reward",
	);
}

export const ENTRY_CHECK_LABELS: Record<EntryCheck, string> = {
	data: "Current market and account data",
	regime: "Compass permission",
	liquidity: "Session turnover",
	invalidation: "Tick-valid entry and stop",
	size: "Risk budget and lot size",
	capacity: "Capital and bucket capacity",
	net_risk_reward: "Net reward to risk of at least 2:1",
};

export const entryRequestSchema = z.object({
	equityIdr: z
		.number()
		.finite()
		.positive()
		.max(Number.MAX_SAFE_INTEGER)
		.describe(
			"Total investable equity excluding emergency reserves, before allocating the trading bucket",
		),
	overrideReason: z.string().trim().min(1).max(500).optional(),
});
export type EntryRequest = z.infer<typeof entryRequestSchema>;

const checks = z.enum([
	"data",
	"regime",
	"liquidity",
	"invalidation",
	"size",
	"capacity",
	"net_risk_reward",
]);
export const tradeDecisionSchema = z
	.object({
		version: z.union([z.literal(1), z.literal(2)]),
		modelVersion: z.string().optional(),
		riskCapitalBase: z
			.enum(["allocated_trading_bucket", "total_investable_equity"])
			.optional(),
		riskCapitalIdr: z.number().finite().nonnegative().optional(),
		riskBudgetIdr: z.number().finite().nonnegative().optional(),
		tradingAllocationPct: z.number().min(0).max(100).optional(),
		recordedAt: z.iso.datetime(),
		snapshotId: z.string().nullable(),
		session: z.iso.date().nullable(),
		regime: z.enum([
			"risk_on",
			"selective",
			"defensive",
			"stress",
			"insufficient",
		]),
		setup: z.string(),
		equityIdr: entryRequestSchema.shape.equityIdr,
		entry: z.number().positive(),
		stop: z.number().positive().nullable(),
		target: z.number().positive().nullable(),
		lots: z.number().int().positive(),
		plannedLossIdr: z.number().positive().nullable(),
		plannedNetR: z.number().nullable(),
		failed: z.array(checks).max(7),
		overrideReason: entryRequestSchema.shape.overrideReason,
		costs: z.object({
			buy: z.number().nonnegative(),
			sell: z.number().nonnegative(),
			slippageTicks: z.number().int().nonnegative(),
		}),
	})
	.refine(
		(decision) =>
			decision.version === 1 ||
			(Boolean(decision.modelVersion) &&
				decision.riskCapitalBase != null &&
				decision.riskCapitalIdr != null &&
				decision.riskBudgetIdr != null &&
				decision.tradingAllocationPct != null),
		"Version 2 decisions require their model and capital basis",
	);
export type TradeDecisionSnapshot = z.infer<typeof tradeDecisionSchema>;

export interface DrawdownCircuitBreakerResult {
	tier: "normal" | "warning" | "paused";
	riskMultiplier: number;
	consecutiveLosses: number;
	dailyLossPct: number;
	weeklyLossPct: number;
	monthlyLossPct: number;
	reason: string | null;
}

/** Evaluates realized-loss drawdown circuit breaker (Tier 1: 0.5x risk, Tier 2: paused). */
export function evaluateDrawdownCircuitBreaker(
	closedPicks: ReadonlyArray<{
		status: string;
		realizedPnlIdr?: number;
		realizedPlNominal?: number;
		review?: { netPnlIdr?: number };
		exitDate?: string;
		sellDate?: string;
		closedDate?: string;
	}>,
	equityIdr: number,
	nowIso = new Date().toISOString(),
): DrawdownCircuitBreakerResult {
	const safeEquity = Math.max(equityIdr, 0);
	const closed = closedPicks
		.filter((p) => {
			if (p.status !== "closed") return false;
			const pnl =
				p.review?.netPnlIdr ?? p.realizedPnlIdr ?? p.realizedPlNominal;
			return typeof pnl === "number" && Number.isFinite(pnl);
		})
		.map((p) => ({
			pnl: p.review?.netPnlIdr ?? p.realizedPnlIdr ?? p.realizedPlNominal ?? 0,
			dateMs: Date.parse(p.exitDate ?? p.sellDate ?? p.closedDate ?? ""),
		}))
		.filter((p) => Number.isFinite(p.dateMs))
		.sort((a, b) => b.dateMs - a.dateMs);

	let consecutiveLosses = 0;
	for (const trade of closed) {
		if (trade.pnl < 0) consecutiveLosses++;
		else break;
	}

	const nowMs = Date.parse(nowIso);
	const sumSince = (days: number) =>
		closed
			.filter(
				(t) => nowMs - t.dateMs >= 0 && nowMs - t.dateMs <= days * 86_400_000,
			)
			.reduce((sum, t) => sum + t.pnl, 0);

	const dailyLossPct = safeEquity > 0 ? (sumSince(1) / safeEquity) * 100 : 0;
	const weeklyLossPct = safeEquity > 0 ? (sumSince(7) / safeEquity) * 100 : 0;
	const monthlyLossPct = safeEquity > 0 ? (sumSince(30) / safeEquity) * 100 : 0;

	if (consecutiveLosses >= 5 || monthlyLossPct <= -6.0) {
		return {
			tier: "paused",
			riskMultiplier: 0,
			consecutiveLosses,
			dailyLossPct: Number(dailyLossPct.toFixed(2)),
			weeklyLossPct: Number(weeklyLossPct.toFixed(2)),
			monthlyLossPct: Number(monthlyLossPct.toFixed(2)),
			reason:
				consecutiveLosses >= 5
					? `${consecutiveLosses} consecutive realized losses triggered pause.`
					: `30-day realized drawdown (${monthlyLossPct.toFixed(2)}%) exceeded -6% limit.`,
		};
	}

	if (consecutiveLosses >= 3 || dailyLossPct <= -2.0 || weeklyLossPct <= -4.0) {
		return {
			tier: "warning",
			riskMultiplier: 0.5,
			consecutiveLosses,
			dailyLossPct: Number(dailyLossPct.toFixed(2)),
			weeklyLossPct: Number(weeklyLossPct.toFixed(2)),
			monthlyLossPct: Number(monthlyLossPct.toFixed(2)),
			reason: "Realized drawdown warning halved risk budget per setup.",
		};
	}

	return {
		tier: "normal",
		riskMultiplier: 1,
		consecutiveLosses,
		dailyLossPct: Number(dailyLossPct.toFixed(2)),
		weeklyLossPct: Number(weeklyLossPct.toFixed(2)),
		monthlyLossPct: Number(monthlyLossPct.toFixed(2)),
		reason: null,
	};
}

export function hasActiveStopCooldown(
	picks: readonly StockPick[],
	stockCode?: string,
	nowIso = new Date().toISOString(),
): boolean {
	if (!stockCode) return false;
	const target = stockCode.trim().toUpperCase();
	const nowMs = Date.parse(nowIso);
	return picks.some((pick) => {
		if (
			pick.status !== "closed" ||
			pick.stockCode.toUpperCase() !== target ||
			pick.exitReason !== "stop_loss_hit"
		)
			return false;
		const exitMs = Date.parse(pick.closedDate ?? "");
		if (!Number.isFinite(exitMs)) return false;
		const diffDays = (nowMs - exitMs) / 86_400_000;
		return diffDays >= 0 && diffDays <= IDX_STOP_COOLDOWN_DAYS;
	});
}

export function evaluatePaperEntry(input: {
	entry: number;
	stop: number;
	target: number;
	lots: number;
	thesis?: StockPickThesis;
	equityIdr: number;
	turnover?: number;
	medianTurnover?: number;
	bid?: number;
	offer?: number;
	stockCode?: string;
	sector?: string;
	nowIso?: string;
	current: boolean;
	posture?: CompassBridgeSummary | null;
	picks: readonly StockPick[];
}) {
	const { entry, stop, target, lots, equityIdr, posture } = input;
	const bucket = stockPickBucket(input.thesis);
	const tactic = /scalp|ara hunter/i.test(input.thesis ?? "")
		? "scalp"
		: bucket;
	const permission = posture?.permissions?.[tactic]?.status;
	const circuitBreaker =
		bucket === "core"
			? { tier: "normal" as const, riskMultiplier: 1 }
			: evaluateDrawdownCircuitBreaker(input.picks, equityIdr, input.nowIso);
	const cooldownActive =
		bucket !== "core" &&
		hasActiveStopCooldown(input.picks, input.stockCode, input.nowIso);
	const maxOpen = posture?.maxConcurrentPositions;
	const openBucketCount = input.picks.filter(
		(p) => p.status === "active" && stockPickBucket(p.thesis) === bucket,
	).length;
	const maxOpenExceeded =
		bucket !== "core" &&
		maxOpen != null &&
		maxOpen > 0 &&
		openBucketCount >= maxOpen;
	const eligible =
		(permission === "allowed" || permission === "selective") &&
		(bucket === "core" ||
			(posture?.isTradingLocked === false &&
				circuitBreaker.tier !== "paused" &&
				!cooldownActive &&
				!maxOpenExceeded));
	const costs = idxCostsWithSpread(input.bid, input.offer);
	const risk = netTradeRisk(entry, stop, target, costs);
	const allocation = posture?.tradingAllocationPct ?? 0;
	const riskCapitalIdr =
		bucket === "core" ? equityIdr : (equityIdr * allocation) / 100;
	const riskPct =
		bucket === "core"
			? (posture?.coreRiskPerTradePct ?? 0)
			: (posture?.riskPerTradePct ?? 0) * circuitBreaker.riskMultiplier;
	const budget = (riskCapitalIdr * riskPct) / 100;
	const cap =
		equityIdr *
		(bucket === "core" ? 0.45 : (posture?.maxExposurePct ?? 0) / 100);
	let totalCost = 0;
	let bucketCost = 0;
	for (const pick of input.picks) {
		if (pick.status !== "active") continue;
		const cost =
			modeledFill(pick.buyPrice, "buy") * SHARES_PER_LOT * pick.quantityLots;
		totalCost += cost;
		if (stockPickBucket(pick.thesis) === bucket) bucketCost += cost;
	}
	const available = Math.max(
		0,
		Math.min(equityIdr - totalCost, cap - bucketCost),
	);
	const validTick = (price: number) =>
		price > 0 && price === roundToIdxTick(price);
	const outlay = modeledFill(entry, "buy", costs) * SHARES_PER_LOT;
	const lossPerLot = risk ? risk.loss * SHARES_PER_LOT : null;
	const current =
		input.current &&
		Boolean(posture?.snapshotId) &&
		equityIdr > 0 &&
		posture?.modelVersion === MODEL_VERSION &&
		posture?.riskCapitalBase === "allocated_trading_bucket" &&
		Number.isFinite(allocation) &&
		allocation > 0 &&
		allocation <= 100 &&
		Number.isFinite(riskPct) &&
		riskPct >= 0 &&
		Number.isFinite(Date.parse(posture?.computedAt ?? "")) &&
		Date.now() - Date.parse(posture?.computedAt ?? "") >= 0 &&
		Date.now() - Date.parse(posture?.computedAt ?? "") <= 24 * 60 * 60 * 1000;
	const turnoverFloor =
		posture?.effectiveState === "defensive" ||
		posture?.effectiveState === "stress"
			? 5e9
			: 1e9;
	const liquid = (input.turnover ?? 0) >= turnoverFloor;
	const validPlan =
		!!risk &&
		validTick(entry) &&
		validTick(stop) &&
		(!target || validTick(target));
	const canSize =
		current &&
		eligible &&
		liquid &&
		validPlan &&
		lossPerLot != null &&
		outlay > 0;
	const liquidityBasis =
		input.medianTurnover && input.medianTurnover > 0
			? input.medianTurnover
			: input.turnover;
	const turnoverCapLots =
		liquidityBasis != null && liquidityBasis > 0 && outlay > 0
			? Math.floor((liquidityBasis * IDX_TURNOVER_PARTICIPATION_PCT) / outlay)
			: Infinity;
	const recommendedLots =
		canSize && lossPerLot != null
			? Math.max(
					0,
					Math.floor(
						Math.min(budget / lossPerLot, available / outlay, turnoverCapLots),
					),
				)
			: 0;
	const guardrails =
		lots > 0 && entry > 0
			? evaluateIdxPortfolioGuardrails({
					picks: input.picks,
					equityIdr,
					candidate: {
						sector: input.sector,
						buyPrice: entry,
						stopLossPrice: stop > 0 ? stop : undefined,
						quantityLots: lots,
					},
					nowIso: input.nowIso,
				})
			: null;
	const failed: EntryCheck[] = [];
	if (!current) failed.push("data");
	if (!eligible) failed.push("regime");
	if (!liquid) failed.push("liquidity");
	if (!validPlan) failed.push("invalidation");
	if (
		lossPerLot == null ||
		lots * lossPerLot > budget ||
		guardrails?.heatExceeded
	)
		failed.push("size");
	if (outlay * lots > available || guardrails?.sectorExceeded)
		failed.push("capacity");
	if (risk?.ratio == null || risk.ratio < MIN_NET_RR)
		failed.push("net_risk_reward");
	return {
		failed,
		costs,
		cooldownActive,
		guardrails,
		riskCapitalBase:
			bucket === "core"
				? ("total_investable_equity" as const)
				: ("allocated_trading_bucket" as const),
		riskCapitalIdr,
		riskBudgetIdr: budget,
		recommendedLots,
		risk,
		plannedLossIdr: lossPerLot == null ? null : lossPerLot * lots,
	};
}

export interface IdxPortfolioGuardrailResult {
	openHeatPct: number;
	projectedHeatPct: number;
	maxHeatPct: number;
	heatExceeded: boolean;
	sectorExposurePct: number;
	projectedSectorExposurePct: number;
	maxSectorPct: number;
	sectorExceeded: boolean;
	peakSectorName: string | null;
	drawdown: DrawdownCircuitBreakerResult;
	warnings: string[];
}

function positionRiskIdr(input: {
	buyPrice: number;
	stopLossPrice?: number;
	quantityLots: number;
}) {
	const lots = Math.max(1, input.quantityLots || 1);
	if (
		input.stopLossPrice &&
		input.stopLossPrice > 0 &&
		input.buyPrice > input.stopLossPrice
	) {
		const risk = netTradeRisk(input.buyPrice, input.stopLossPrice, 0);
		if (risk && risk.loss > 0) return risk.loss * SHARES_PER_LOT * lots;
	}
	return input.buyPrice * 0.1 * SHARES_PER_LOT * lots;
}

/** Evaluates open portfolio heat (6%), single-sector cluster (30%), and realized drawdown breaker. */
export function evaluateIdxPortfolioGuardrails(input: {
	picks: readonly StockPick[];
	equityIdr: number;
	candidate?: {
		sector?: string;
		buyPrice: number;
		stopLossPrice?: number;
		quantityLots: number;
	};
	nowIso?: string;
}): IdxPortfolioGuardrailResult {
	const safeEquity = Math.max(input.equityIdr, 0);
	const closedForBreaker = input.picks
		.filter((p) => p.status === "closed")
		.map((p) => ({
			status: p.status,
			realizedPnlIdr: p.review?.netPnlIdr ?? p.realizedPlNominal ?? 0,
			exitDate: p.closedDate,
		}));
	const drawdown = evaluateDrawdownCircuitBreaker(
		closedForBreaker,
		safeEquity,
		input.nowIso,
	);

	let openRiskIdr = 0;
	const sectorOutlays = new Map<string, number>();
	for (const pick of input.picks) {
		if (pick.status !== "active") continue;
		const lots = Math.max(1, pick.quantityLots || 1);
		openRiskIdr += positionRiskIdr(pick);
		const sectorKey = pick.sector || "Unclassified";
		sectorOutlays.set(
			sectorKey,
			(sectorOutlays.get(sectorKey) ?? 0) +
				pick.buyPrice * SHARES_PER_LOT * lots,
		);
	}

	const openHeatPct = safeEquity > 0 ? (openRiskIdr / safeEquity) * 100 : 0;
	const candidateRiskIdr = input.candidate
		? positionRiskIdr(input.candidate)
		: 0;
	const projectedHeatPct =
		safeEquity > 0 ? ((openRiskIdr + candidateRiskIdr) / safeEquity) * 100 : 0;

	let peakSectorName: string | null = null;
	let peakSectorOutlay = 0;
	for (const [sectorName, outlay] of sectorOutlays.entries()) {
		if (outlay > peakSectorOutlay) {
			peakSectorOutlay = outlay;
			peakSectorName = sectorName;
		}
	}

	const candidateSector = input.candidate?.sector;
	const candidateOutlay = input.candidate
		? input.candidate.buyPrice *
			SHARES_PER_LOT *
			Math.max(1, input.candidate.quantityLots || 1)
		: 0;
	const currentSectorOutlay = candidateSector
		? (sectorOutlays.get(candidateSector) ?? 0)
		: peakSectorOutlay;
	const sectorExposurePct =
		safeEquity > 0 ? (currentSectorOutlay / safeEquity) * 100 : 0;
	const projectedSectorExposurePct =
		safeEquity > 0
			? ((currentSectorOutlay + (candidateSector ? candidateOutlay : 0)) /
					safeEquity) *
				100
			: 0;

	const heatExceeded = projectedHeatPct > MAX_IDX_PORTFOLIO_HEAT_PCT;
	const sectorExceeded = projectedSectorExposurePct > MAX_IDX_SECTOR_PCT;
	const warnings: string[] = [];
	if (drawdown.reason) warnings.push(drawdown.reason);
	if (heatExceeded) {
		warnings.push(
			`Open portfolio risk (${projectedHeatPct.toFixed(1)}%) exceeds ${MAX_IDX_PORTFOLIO_HEAT_PCT}% heat cap.`,
		);
	}
	if (sectorExceeded) {
		const label = candidateSector ?? peakSectorName ?? "Sector";
		warnings.push(
			`${label} concentration (${projectedSectorExposurePct.toFixed(1)}%) exceeds ${MAX_IDX_SECTOR_PCT}% limit.`,
		);
	}

	return {
		openHeatPct: Number(openHeatPct.toFixed(2)),
		projectedHeatPct: Number(projectedHeatPct.toFixed(2)),
		maxHeatPct: MAX_IDX_PORTFOLIO_HEAT_PCT,
		heatExceeded,
		sectorExposurePct: Number(sectorExposurePct.toFixed(2)),
		projectedSectorExposurePct: Number(projectedSectorExposurePct.toFixed(2)),
		maxSectorPct: MAX_IDX_SECTOR_PCT,
		sectorExceeded,
		peakSectorName: candidateSector ?? peakSectorName,
		drawdown,
		warnings,
	};
}
