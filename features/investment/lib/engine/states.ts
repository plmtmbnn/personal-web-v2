import type { RegimeState, Tone } from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";

export function determineState(
	score: number,
	coverage: number,
	thresholds: InvestmentThresholds,
	priorState?: RegimeState,
	hardStressLock = false,
): { state: RegimeState; tone: Tone } {
	if (coverage < thresholds.scoring.minCoveragePartial) {
		return { state: "insufficient", tone: "neutral" };
	}

	if (hardStressLock || score < 20) {
		return { state: "stress", tone: "negative" };
	}

	// Symmetric +-2 hysteresis across 70 / 45 / 25 boundaries prevents daily churn.
	const buffer = 2;
	const hasPrior = priorState != null && priorState !== "insufficient";
	const riskOnThreshold =
		hasPrior && priorState !== "risk_on"
			? thresholds.scoring.riskOnMin + buffer
			: thresholds.scoring.riskOnMin;
	const selectiveFloor =
		hasPrior && (priorState === "defensive" || priorState === "stress")
			? thresholds.scoring.selectiveMin + buffer
			: hasPrior && (priorState === "selective" || priorState === "risk_on")
				? thresholds.scoring.selectiveMin - buffer
				: thresholds.scoring.selectiveMin;
	const defensiveFloor =
		hasPrior && priorState === "stress"
			? thresholds.scoring.defensiveMin + buffer
			: hasPrior && priorState === "defensive"
				? thresholds.scoring.defensiveMin - buffer
				: thresholds.scoring.defensiveMin;

	if (score >= riskOnThreshold) {
		return { state: "risk_on", tone: "positive" };
	}
	if (score >= selectiveFloor) {
		return { state: "selective", tone: "neutral" };
	}
	if (score >= defensiveFloor) {
		return { state: "defensive", tone: "caution" };
	}
	return { state: "stress", tone: "negative" };
}

export function getStateLabel(state: RegimeState): string {
	switch (state) {
		case "risk_on":
			return "Risk-On (Supportive)";
		case "selective":
			return "Selective (Range / Mixed)";
		case "defensive":
			return "Defensive (Capital Preservation)";
		case "stress":
			return "Severe Stress (Stand Aside)";
		case "insufficient":
			return "Data Stream Degraded";
	}
}

export function getStateShortLabel(state: RegimeState | string): string {
	switch (state) {
		case "risk_on":
			return "Risk-On";
		case "selective":
			return "Selective";
		case "defensive":
			return "Defensive";
		case "stress":
			return "Stress";
		case "insufficient":
			return "Insufficient";
		default:
			return state.replace(/_/g, " ");
	}
}

export function getStateBadge(state: RegimeState | string): string {
	switch (state) {
		case "risk_on":
			return "bg-emerald-50 text-emerald-800 border-emerald-200/80";
		case "selective":
			return "bg-amber-50 text-amber-800 border-amber-200/80";
		case "defensive":
			return "bg-rose-50 text-rose-800 border-rose-200/80";
		case "stress":
			return "bg-rose-100 text-rose-900 border-rose-300";
		default:
			return "bg-slate-100 text-slate-800 border-slate-200";
	}
}
