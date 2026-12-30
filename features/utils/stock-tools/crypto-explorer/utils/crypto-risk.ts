import type { CryptoAsset, CryptoPick } from "../types";

export const CRYPTO_SPOT_FEES = {
	buyFeePct: 0.001, // 0.10% spot taker/maker fee
	sellFeePct: 0.001, // 0.10% spot taker/maker fee
	slippagePct: 0.001, // 0.10% modeled spread/slippage
	roundTripPct: 0.003, // 0.30% total spot friction
} as const;

export const MIN_CRYPTO_NET_RR = 2.0;

export function netCryptoTradeRisk(input: {
	entry: number;
	stop: number;
	target: number;
}): {
	netRiskPerUnit: number;
	netRewardPerUnit: number;
	netRr: number | null;
	stopPct: number;
	targetPct: number;
} {
	const { entry, stop, target } = input;
	if (
		!Number.isFinite(entry) ||
		!Number.isFinite(stop) ||
		!Number.isFinite(target) ||
		entry <= 0 ||
		stop <= 0 ||
		stop >= entry ||
		target <= entry
	) {
		return {
			netRiskPerUnit: 0,
			netRewardPerUnit: 0,
			netRr: null,
			stopPct: 0,
			targetPct: 0,
		};
	}

	const effectiveEntry =
		entry * (1 + CRYPTO_SPOT_FEES.buyFeePct + CRYPTO_SPOT_FEES.slippagePct / 2);
	const effectiveStop =
		stop * (1 - CRYPTO_SPOT_FEES.sellFeePct - CRYPTO_SPOT_FEES.slippagePct / 2);
	const effectiveTarget =
		target *
		(1 - CRYPTO_SPOT_FEES.sellFeePct - CRYPTO_SPOT_FEES.slippagePct / 2);

	const netRiskPerUnit = Math.max(0, effectiveEntry - effectiveStop);
	const netRewardPerUnit = Math.max(0, effectiveTarget - effectiveEntry);
	const netRr =
		netRiskPerUnit > 0 && netRewardPerUnit > 0
			? Number((netRewardPerUnit / netRiskPerUnit).toFixed(2))
			: null;

	const stopPct = Number((((entry - stop) / entry) * 100).toFixed(2));
	const targetPct = Number((((target - entry) / entry) * 100).toFixed(2));

	return {
		netRiskPerUnit,
		netRewardPerUnit,
		netRr,
		stopPct,
		targetPct,
	};
}

export function sizeCryptoPositionByRisk(input: {
	accountEquityUsd: number;
	riskPerTradePct: number;
	maxExposurePct?: number;
	entryPrice: number;
	stopPrice: number;
}): {
	quantityUnits: number;
	notionalUsd: number;
	riskUsd: number;
	cappedByExposure: boolean;
} {
	const {
		accountEquityUsd,
		riskPerTradePct,
		maxExposurePct = 25,
		entryPrice,
		stopPrice,
	} = input;

	if (
		accountEquityUsd <= 0 ||
		riskPerTradePct <= 0 ||
		maxExposurePct <= 0 ||
		entryPrice <= 0 ||
		stopPrice <= 0 ||
		stopPrice >= entryPrice
	) {
		return {
			quantityUnits: 0,
			notionalUsd: 0,
			riskUsd: 0,
			cappedByExposure: false,
		};
	}

	const { netRiskPerUnit } = netCryptoTradeRisk({
		entry: entryPrice,
		stop: stopPrice,
		target: entryPrice * 1.1,
	});
	if (netRiskPerUnit <= 0) {
		return {
			quantityUnits: 0,
			notionalUsd: 0,
			riskUsd: 0,
			cappedByExposure: false,
		};
	}

	const budgetRiskUsd = accountEquityUsd * (riskPerTradePct / 100);
	let units = budgetRiskUsd / netRiskPerUnit;
	let notionalUsd = units * entryPrice;
	let cappedByExposure = false;

	const maxNotionalUsd = accountEquityUsd * (maxExposurePct / 100);
	if (notionalUsd > maxNotionalUsd) {
		notionalUsd = maxNotionalUsd;
		units = notionalUsd / entryPrice;
		cappedByExposure = true;
	}

	return {
		quantityUnits: Number(units.toFixed(6)),
		notionalUsd: Number(notionalUsd.toFixed(2)),
		riskUsd: Number((units * netRiskPerUnit).toFixed(2)),
		cappedByExposure,
	};
}

export interface CryptoCircuitBreakerResult {
	tier: "normal" | "warning" | "paused";
	riskMultiplier: number;
	consecutiveLosses: number;
	dailyLossPct: number;
	weeklyLossPct: number;
	monthlyLossPct: number;
	reason: string | null;
}

/** Realized-loss circuit breaker mirroring paper-risk.ts (0.5x Tier 1, pause Tier 2). */
export function evaluateCryptoDrawdownCircuitBreaker(
	closedPicks: ReadonlyArray<{
		status: string;
		realizedPnlUsd?: number | null;
		closedAt?: string | null;
	}>,
	equityUsd: number,
	nowIso = new Date().toISOString(),
): CryptoCircuitBreakerResult {
	const safeEquity = Math.max(equityUsd, 0);
	const closed = closedPicks
		.filter(
			(p) => p.status === "closed" && typeof p.realizedPnlUsd === "number",
		)
		.map((p) => ({
			pnl: p.realizedPnlUsd ?? 0,
			dateMs: Date.parse(p.closedAt ?? ""),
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
					? `${consecutiveLosses} consecutive crypto losses triggered pause.`
					: `30-day crypto realized drawdown (${monthlyLossPct.toFixed(2)}%) exceeded -6% limit.`,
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
			reason: "Realized crypto drawdown warning halved risk budget.",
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

export interface CryptoPickWithMetrics extends CryptoPick {
	currentPrice: number;
	unrealizedPnlUsd: number;
	unrealizedPnlPct: number;
	alertStatus: "normal" | "stop_breached" | "target_hit" | "trailing_protect";
}

export function calculateCryptoPickMetrics(
	pick: CryptoPick,
	liveAsset?: CryptoAsset,
): CryptoPickWithMetrics {
	const currentPrice =
		pick.status === "closed"
			? (pick.closedPrice ?? pick.buyPrice)
			: (liveAsset?.price ?? pick.buyPrice);

	const buyFeeMultiplier =
		1 + CRYPTO_SPOT_FEES.buyFeePct + CRYPTO_SPOT_FEES.slippagePct / 2;
	const sellFeeMultiplier =
		1 - CRYPTO_SPOT_FEES.sellFeePct - CRYPTO_SPOT_FEES.slippagePct / 2;
	const costUsd = pick.buyPrice * pick.quantityUnits * buyFeeMultiplier;
	const grossProceedsUsd =
		currentPrice * pick.quantityUnits * sellFeeMultiplier;
	const unrealizedPnlUsd = Number((grossProceedsUsd - costUsd).toFixed(2));
	const unrealizedPnlPct =
		costUsd > 0 ? Number(((unrealizedPnlUsd / costUsd) * 100).toFixed(2)) : 0;

	const peakPrice = Math.max(pick.highWatermark, currentPrice);
	const peakGainPct =
		pick.buyPrice > 0 ? ((peakPrice - pick.buyPrice) / pick.buyPrice) * 100 : 0;

	let alertStatus: CryptoPickWithMetrics["alertStatus"] = "normal";
	if (pick.status === "active") {
		if (pick.stopLossPrice && currentPrice <= pick.stopLossPrice) {
			alertStatus = "stop_breached";
		} else if (pick.targetPrice && currentPrice >= pick.targetPrice) {
			alertStatus = "target_hit";
		} else if (peakGainPct >= 8 && unrealizedPnlPct <= peakGainPct * 0.5) {
			alertStatus = "trailing_protect";
		}
	}

	return {
		...pick,
		currentPrice,
		unrealizedPnlUsd,
		unrealizedPnlPct,
		alertStatus,
	};
}

export const MAX_CRYPTO_PORTFOLIO_HEAT_PCT = 6.0;
export const MAX_CRYPTO_CATEGORY_PCT = 30.0;

export interface CryptoPortfolioGuardrails {
	circuitBreaker: CryptoCircuitBreakerResult;
	openHeatPct: number;
	projectedHeatPct: number;
	heatExceeded: boolean;
	categoryExposurePct: number;
	projectedCategoryPct: number;
	categoryExceeded: boolean;
}

/** Portfolio-level open risk heat (6% max) and narrative cluster cap (30% max). */
export function evaluateCryptoPortfolioGuardrails(input: {
	picks: CryptoPick[];
	liveAssets?: CryptoAsset[];
	accountEquityUsd: number;
	candidateNotionalUsd?: number;
	candidateRiskUsd?: number;
	candidateCategory?: string;
}): CryptoPortfolioGuardrails {
	const {
		picks,
		liveAssets = [],
		accountEquityUsd,
		candidateNotionalUsd = 0,
		candidateRiskUsd = 0,
		candidateCategory,
	} = input;
	const circuitBreaker = evaluateCryptoDrawdownCircuitBreaker(
		picks,
		accountEquityUsd,
	);
	const safeEquity = Math.max(1, accountEquityUsd);
	const liveMap = new Map(liveAssets.map((a) => [a.symbol.toUpperCase(), a]));

	let openRiskUsd = 0;
	let categoryNotionalUsd = 0;
	const targetCat = candidateCategory?.trim().toLowerCase();

	for (const pick of picks) {
		if (pick.status !== "active") continue;
		const livePx =
			liveMap.get(pick.symbol.toUpperCase())?.price ?? pick.buyPrice;
		const stop = pick.stopLossPrice;
		if (stop && stop > 0 && pick.buyPrice > stop) {
			const riskPerUnit = netCryptoTradeRisk({
				entry: pick.buyPrice,
				stop,
				target: pick.targetPrice ?? pick.buyPrice * 1.15,
			}).netRiskPerUnit;
			openRiskUsd += riskPerUnit * pick.quantityUnits;
		}
		if (targetCat && pick.category.trim().toLowerCase() === targetCat) {
			categoryNotionalUsd += livePx * pick.quantityUnits;
		}
	}

	const openHeatPct = Number(((openRiskUsd / safeEquity) * 100).toFixed(2));
	const projectedHeatPct = Number(
		(
			((openRiskUsd + Math.max(0, candidateRiskUsd)) / safeEquity) *
			100
		).toFixed(2),
	);
	const categoryExposurePct = Number(
		((categoryNotionalUsd / safeEquity) * 100).toFixed(1),
	);
	const projectedCategoryPct = Number(
		(
			((categoryNotionalUsd + Math.max(0, candidateNotionalUsd)) / safeEquity) *
			100
		).toFixed(1),
	);

	return {
		circuitBreaker,
		openHeatPct,
		projectedHeatPct,
		heatExceeded: projectedHeatPct > MAX_CRYPTO_PORTFOLIO_HEAT_PCT,
		categoryExposurePct,
		projectedCategoryPct,
		categoryExceeded:
			Boolean(targetCat) && projectedCategoryPct > MAX_CRYPTO_CATEGORY_PCT,
	};
}
