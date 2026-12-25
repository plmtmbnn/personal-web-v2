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
