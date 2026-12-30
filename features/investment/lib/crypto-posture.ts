import { DEFAULT_THRESHOLDS } from "../config/thresholds";
import type { InvestmentCompassData } from "../types";
import type { CryptoCompassCondition } from "@/features/utils/stock-tools/crypto-explorer/types";

const STATE_LABELS: Record<string, string> = {
	risk_on: "Risk-On",
	selective: "Selective",
	defensive: "Defensive",
	stress: "Stress",
};

export function getCryptoPosture(
	data: InvestmentCompassData | null | undefined,
): CryptoCompassCondition | null {
	const output = data?.engineOutput;
	if (!data || !output) return null;

	const regime = output.regimes.crypto;
	const permissions = output.permissions.crypto;
	const mandate = permissions.mandate;
	const effectiveState = mandate?.state ?? regime.state;

	const rawDom = data.markets.cryptoGlobal?.btcDominance ?? null;
	const totalMcap = data.markets.cryptoGlobal?.totalMarketCapUsd ?? null;
	const stableSupply =
		data.markets.cryptoFlows?.totalStablecoinSupplyUsd ?? null;

	const exStableMcap =
		totalMcap != null && stableSupply != null && totalMcap > stableSupply
			? totalMcap - stableSupply
			: null;
	const adjDom =
		rawDom != null && totalMcap != null && exStableMcap != null
			? Number(((((rawDom / 100) * totalMcap) / exStableMcap) * 100).toFixed(2))
			: null;

	const btcDominancePct = adjDom ?? rawDom;
	const altcoinBtcDominanceMax =
		adjDom != null
			? DEFAULT_THRESHOLDS.crypto.altcoinAdjustedBtcDominanceMax
			: DEFAULT_THRESHOLDS.crypto.altcoinBtcDominanceMax;

	const isAltcoinGateClosed =
		btcDominancePct != null && btcDominancePct > altcoinBtcDominanceMax;

	return {
		modelVersion: output.modelVersion ?? "6.0.0",
		state: effectiveState,
		stateLabel: STATE_LABELS[effectiveState] ?? "Selective",
		score: regime.score,
		headline: regime.headline,
		isTradingLocked: mandate?.isTradingLocked ?? true,
		riskPerTradePct:
			mandate?.effectiveRiskPerTradePct ?? mandate?.maxRiskPerTradePct ?? 0,
		maxExposurePct:
			mandate?.postedExposureTargetPct ?? mandate?.maxPortfolioExposurePct ?? 0,
		maxConcurrentPositions: mandate?.maxConcurrentPositions,
		btcDominancePct,
		altcoinBtcDominanceMax,
		isAltcoinGateClosed,
		mvrvRatio:
			data.markets.cryptoOnChain?.mvrvRatio ??
			data.markets.cryptoOnChain?.mvrvZScore ??
			null,
		permissions: {
			core: permissions.dca,
			swing: permissions.swing,
			scalp: permissions.scalp,
		},
	};
}
