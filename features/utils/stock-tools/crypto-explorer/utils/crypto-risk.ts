import type { CryptoAsset, CryptoPick } from "../types";

export const CRYPTO_SPOT_FEES = {
	buyFeePct: 0.001, // 0.10% spot taker/maker fee
	sellFeePct: 0.001, // 0.10% spot taker/maker fee
	slippagePct: 0.001, // 0.10% modeled spread/slippage
	roundTripPct: 0.003, // 0.30% total spot friction
} as const;

export const MIN_CRYPTO_NET_RR = 2.0;

export function resolveEffectiveSlippagePct(spreadBps?: number): number {
	if (spreadBps == null || !Number.isFinite(spreadBps) || spreadBps <= 0) {
		return CRYPTO_SPOT_FEES.slippagePct;
	}
	return Math.max(CRYPTO_SPOT_FEES.slippagePct, (spreadBps / 10_000) * 1.5);
}

export function netCryptoTradeRisk(input: {
	entry: number;
	stop: number;
	target: number;
	spreadBps?: number;
}): {
	netRiskPerUnit: number;
	netRewardPerUnit: number;
	netRr: number | null;
	stopPct: number;
	targetPct: number;
} {
	const { entry, stop, target, spreadBps } = input;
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

	const halfSlippage = resolveEffectiveSlippagePct(spreadBps) / 2;
	const effectiveEntry =
		entry * (1 + CRYPTO_SPOT_FEES.buyFeePct + halfSlippage);
	const effectiveStop = stop * (1 - CRYPTO_SPOT_FEES.sellFeePct - halfSlippage);
	const effectiveTarget =
		target * (1 - CRYPTO_SPOT_FEES.sellFeePct - halfSlippage);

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
	spreadBps?: number;
	assetAnnualVolPct?: number | null;
	targetAnnualVolPct?: number;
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
		spreadBps,
		assetAnnualVolPct,
		targetAnnualVolPct = 45,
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
		spreadBps,
	});
	if (netRiskPerUnit <= 0) {
		return {
			quantityUnits: 0,
			notionalUsd: 0,
			riskUsd: 0,
			cappedByExposure: false,
		};
	}

	const volMultiplier =
		assetAnnualVolPct != null &&
		Number.isFinite(assetAnnualVolPct) &&
		assetAnnualVolPct > targetAnnualVolPct
			? Math.max(0.25, targetAnnualVolPct / assetAnnualVolPct)
			: 1;
	const effectiveMaxExposurePct = maxExposurePct * volMultiplier;

	const budgetRiskUsd = accountEquityUsd * (riskPerTradePct / 100);
	let units = budgetRiskUsd / netRiskPerUnit;
	let notionalUsd = units * entryPrice;
	let cappedByExposure = false;

	const maxNotionalUsd = accountEquityUsd * (effectiveMaxExposurePct / 100);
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
const FALLBACK_UNSTOPPED_RISK_PCT = 0.12;

export interface CryptoPortfolioGuardrails {
	circuitBreaker: CryptoCircuitBreakerResult;
	openHeatPct: number;
	projectedHeatPct: number;
	heatExceeded: boolean;
	peakCategory: string | null;
	categoryExposurePct: number;
	projectedCategoryPct: number;
	categoryExceeded: boolean;
	avgPairwiseCorr: number | null;
	correlationWarning: boolean;
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
	const len = Math.min(xs.length, ys.length);
	if (len < 6) return null;
	const rx: number[] = [];
	const ry: number[] = [];
	for (let i = 1; i < len; i++) {
		if (xs[i - 1] > 0 && xs[i] > 0 && ys[i - 1] > 0 && ys[i] > 0) {
			rx.push(Math.log(xs[i] / xs[i - 1]));
			ry.push(Math.log(ys[i] / ys[i - 1]));
		}
	}
	if (rx.length < 5) return null;
	const mx = rx.reduce((s, v) => s + v, 0) / rx.length;
	const my = ry.reduce((s, v) => s + v, 0) / ry.length;
	let num = 0;
	let dx = 0;
	let dy = 0;
	for (let i = 0; i < rx.length; i++) {
		const a = rx[i] - mx;
		const b = ry[i] - my;
		num += a * b;
		dx += a * a;
		dy += b * b;
	}
	const denom = Math.sqrt(dx * dy);
	return denom > 0 ? num / denom : null;
}

/** Portfolio-level open risk heat (6% max), narrative cluster cap (30% max), and correlation check. */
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
	const categoryNotionals = new Map<string, number>();
	const activeSeries: number[][] = [];

	for (const pick of picks) {
		if (pick.status !== "active") continue;
		const liveAsset = liveMap.get(pick.symbol.toUpperCase());
		const livePx = liveAsset?.price ?? pick.buyPrice;
		const stop = pick.stopLossPrice;
		if (stop && stop > 0 && pick.buyPrice > stop) {
			const riskPerUnit = netCryptoTradeRisk({
				entry: pick.buyPrice,
				stop,
				target: pick.targetPrice ?? pick.buyPrice * 1.15,
				spreadBps: liveAsset?.spreadBps,
			}).netRiskPerUnit;
			openRiskUsd += riskPerUnit * pick.quantityUnits;
		} else {
			openRiskUsd +=
				pick.buyPrice * FALLBACK_UNSTOPPED_RISK_PCT * pick.quantityUnits;
		}
		const catKey = pick.category.trim() || "Digital Asset";
		categoryNotionals.set(
			catKey,
			(categoryNotionals.get(catKey) ?? 0) + livePx * pick.quantityUnits,
		);
		if (liveAsset?.history10d && liveAsset.history10d.length >= 6) {
			activeSeries.push(liveAsset.history10d.map((h) => h.c));
		}
	}

	let peakCategory: string | null = null;
	let peakCatNotional = 0;
	for (const [catName, notional] of categoryNotionals.entries()) {
		if (notional > peakCatNotional) {
			peakCatNotional = notional;
			peakCategory = catName;
		}
	}

	const targetCat = candidateCategory?.trim();
	const currentCatNotional = targetCat
		? (categoryNotionals.get(targetCat) ??
			[...categoryNotionals.entries()].find(
				([k]) => k.toLowerCase() === targetCat.toLowerCase(),
			)?.[1] ??
			0)
		: peakCatNotional;

	const openHeatPct = Number(((openRiskUsd / safeEquity) * 100).toFixed(2));
	const projectedHeatPct = Number(
		(
			((openRiskUsd + Math.max(0, candidateRiskUsd)) / safeEquity) *
			100
		).toFixed(2),
	);
	const categoryExposurePct = Number(
		((currentCatNotional / safeEquity) * 100).toFixed(1),
	);
	const projectedCategoryPct = Number(
		(
			((currentCatNotional +
				(targetCat ? Math.max(0, candidateNotionalUsd) : 0)) /
				safeEquity) *
			100
		).toFixed(1),
	);

	let avgPairwiseCorr: number | null = null;
	if (activeSeries.length >= 3) {
		const corrs: number[] = [];
		for (let i = 0; i < activeSeries.length; i++) {
			for (let j = i + 1; j < activeSeries.length; j++) {
				const rho = pearsonCorrelation(activeSeries[i], activeSeries[j]);
				if (rho != null) corrs.push(rho);
			}
		}
		if (corrs.length > 0) {
			avgPairwiseCorr = Number(
				(corrs.reduce((s, v) => s + v, 0) / corrs.length).toFixed(2),
			);
		}
	}

	return {
		circuitBreaker,
		openHeatPct,
		projectedHeatPct,
		heatExceeded: projectedHeatPct > MAX_CRYPTO_PORTFOLIO_HEAT_PCT,
		peakCategory: targetCat || peakCategory,
		categoryExposurePct,
		projectedCategoryPct,
		categoryExceeded: projectedCategoryPct > MAX_CRYPTO_CATEGORY_PCT,
		avgPairwiseCorr,
		correlationWarning: avgPairwiseCorr != null && avgPairwiseCorr > 0.75,
	};
}

export type CryptoExitAlert = "regime_exit" | "time_stop" | "chandelier_trail";

/** Evaluates deterministic exit alerts (Regime Exit, 12D Time Stop, 2.5x ATR Chandelier Trail). */
export function evaluateCryptoExitAlerts(input: {
	pick: CryptoPickWithMetrics;
	atr14?: number | null;
	regimeState?: string | null;
	breadthAboveSma50Pct?: number | null;
	nowMs?: number;
}): CryptoExitAlert[] {
	const {
		pick,
		atr14,
		regimeState,
		breadthAboveSma50Pct,
		nowMs = Date.now(),
	} = input;
	if (pick.status !== "active") return [];
	const alerts: CryptoExitAlert[] = [];

	if (
		regimeState === "stress" ||
		(breadthAboveSma50Pct != null && breadthAboveSma50Pct < 20)
	) {
		alerts.push("regime_exit");
	}
	const entryMs = Date.parse(pick.entryDate);
	const daysHeld = Number.isFinite(entryMs)
		? Math.max(0, Math.floor((nowMs - entryMs) / 86_400_000))
		: 0;
	if (daysHeld >= 12 && pick.unrealizedPnlPct < 2.0) {
		alerts.push("time_stop");
	}
	const peakPrice = Math.max(pick.highWatermark, pick.currentPrice);
	if (
		atr14 != null &&
		atr14 > 0 &&
		peakPrice > pick.buyPrice &&
		pick.currentPrice <= peakPrice - 2.5 * atr14
	) {
		alerts.push("chandelier_trail");
	}
	return alerts;
}

/** Checks whether a symbol hit Stop Loss within the last N calendar days. */
export function hasRecentStopLossCooldown(
	picks: readonly CryptoPick[],
	symbol: string,
	cooldownDays = 5,
	nowMs = Date.now(),
): boolean {
	const target = symbol.trim().toUpperCase();
	return picks.some((p) => {
		if (
			p.status !== "closed" ||
			p.symbol.toUpperCase() !== target ||
			p.exitReason !== "Stop Loss" ||
			!p.closedDate
		) {
			return false;
		}
		const closedMs = Date.parse(p.closedDate);
		return (
			Number.isFinite(closedMs) &&
			nowMs - closedMs >= 0 &&
			nowMs - closedMs <= cooldownDays * 86_400_000
		);
	});
}
