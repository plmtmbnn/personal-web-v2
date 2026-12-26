import type { RegimeState, Tone } from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";

export function determineState(
	score: number,
	coverage: number,
	thresholds: InvestmentThresholds,
	priorState?: RegimeState,
): { state: RegimeState; tone: Tone } {
	if (coverage < thresholds.scoring.minCoveragePartial) {
		return { state: "insufficient", tone: "neutral" };
	}

	// Asymmetric hysteresis: fast downgrade, +2 buffer to upgrade into risk_on
	const upgradeMin =
		priorState && priorState !== "risk_on" && priorState !== "insufficient"
			? thresholds.scoring.riskOnMin + 2
			: thresholds.scoring.riskOnMin;
	if (score >= upgradeMin) {
		return { state: "risk_on", tone: "positive" };
	}
	if (score >= thresholds.scoring.selectiveMin) {
		return { state: "selective", tone: "neutral" };
	}
	if (score >= thresholds.scoring.defensiveMin) {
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
