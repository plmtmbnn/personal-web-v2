import type {
	CompassAlert,
	InvestmentCompassData,
	MarketRegimeScore,
	TrackedInvestmentSignal,
} from "../types";
import type { MacroCalendarEvent } from "../data/events";
import type { PricePoint } from "@/services/market-data/types";

function computeReactionZScore(
	points: readonly PricePoint[] | undefined,
	eventDateIso: string,
): { r3dPct: number; z3d: number } | null {
	if (!points || points.length < 25) return null;
	const sorted = [...points]
		.filter((p) => Number.isFinite(p.c) && p.c > 0)
		.sort((a, b) => a.t - b.t);
	const eventMs = Date.parse(eventDateIso);
	if (!Number.isFinite(eventMs)) return null;

	const toMs = (t: number) => (t < 1e11 ? t * 1000 : t);
	const anchorIdx = sorted.findIndex((p) => toMs(p.t) >= eventMs);
	if (anchorIdx < 21 || anchorIdx + 2 >= sorted.length) return null;

	const preReturns: number[] = [];
	for (let i = anchorIdx - 20; i < anchorIdx; i++) {
		preReturns.push((sorted[i].c / sorted[i - 1].c - 1) * 100);
	}
	const mean = preReturns.reduce((s, v) => s + v, 0) / preReturns.length;
	const variance =
		preReturns.reduce((s, v) => s + (v - mean) ** 2, 0) /
		Math.max(1, preReturns.length - 1);
	const sigma1d = Math.sqrt(variance);
	if (!Number.isFinite(sigma1d) || sigma1d <= 0.05) return null;

	const baseClose = sorted[anchorIdx - 1].c;
	const postClose = sorted[Math.min(sorted.length - 1, anchorIdx + 2)].c;
	const r3dPct = (postClose / baseClose - 1) * 100;
	const z3d = r3dPct / (sigma1d * Math.sqrt(3));
	return { r3dPct: Number(r3dPct.toFixed(2)), z3d: Number(z3d.toFixed(2)) };
}

/**
 * Detects 3-session post-catalyst reaction failures ("good news ignored" / "bad news absorbed")
 * inspired by TraderMonty/news-reaction-failure-analyzer.
 */
export function evaluateCatalystReactionFailures(
	data: InvestmentCompassData,
	events: readonly MacroCalendarEvent[],
): CompassAlert[] {
	const alerts: CompassAlert[] = [];
	const nowMs = Date.parse(data.fetchedAt);
	if (!Number.isFinite(nowMs)) return alerts;

	const recentVerified = events.filter((ev) => {
		if (!ev.verified || (ev.impact !== "Critical" && ev.impact !== "High"))
			return false;
		const evMs = Date.parse(ev.date);
		if (!Number.isFinite(evMs)) return false;
		const ageDays = (nowMs - evMs) / 86_400_000;
		return ageDays >= 2 && ageDays <= 8;
	});

	const spx = data.markets.history?.["^GSPC"]?.points;
	const jkse = data.markets.history?.["^JKSE"]?.points;
	const btc = data.markets.history?.["BTC-USD"]?.points;
	const dgs2 = data.markets.macro?.DGS2?.data;
	const dgs2Delta =
		dgs2 && dgs2.length >= 4
			? dgs2.at(-1)!.value - dgs2[dgs2.length - 4].value
			: null;

	const observations: Array<{
		ev: MacroCalendarEvent;
		alignedZ: number;
		r3d: number;
	}> = [];

	for (const ev of recentVerified) {
		const targetPoints =
			ev.market === "ID" ? jkse : ev.market === "Crypto" ? btc : spx;
		const reaction = computeReactionZScore(targetPoints, ev.date);
		if (!reaction) continue;

		// Infer expected direction from rate move (falling 2Y yields = bullish catalyst, rising = bearish).
		let expectedDir = 0;
		if (
			ev.market === "US" &&
			dgs2Delta != null &&
			Math.abs(dgs2Delta) >= 0.05
		) {
			expectedDir = dgs2Delta < 0 ? 1 : -1;
		} else if (ev.market === "ID" && data.markets.macro?.BI_POLICY_RATE) {
			const bi = data.markets.macro.BI_POLICY_RATE.data;
			if (bi.length >= 2) {
				const diff = bi.at(-1)!.value - bi[bi.length - 2].value;
				if (Math.abs(diff) >= 0.05) expectedDir = diff < 0 ? 1 : -1;
			}
		}
		if (expectedDir === 0) continue;

		const alignedZ = expectedDir * reaction.z3d;
		observations.push({ ev, alignedZ, r3d: reaction.r3dPct });
		if (alignedZ <= -1.25) {
			const isGoodIgnored = expectedDir > 0;
			alerts.push({
				id: `reaction_failure_${ev.id}`,
				title: isGoodIgnored
					? `${ev.title}: good news ignored`
					: `${ev.title}: bad news absorbed`,
				message: `3-session response moved ${reaction.r3dPct >= 0 ? "+" : ""}${reaction.r3dPct}% (${reaction.z3d.toFixed(2)} sigma) against expected catalyst direction.`,
				type: isGoodIgnored ? "warning" : "positive",
				asOf: ev.date,
			});
		}
	}

	if (observations.length >= 2) {
		const meanAligned =
			observations.reduce((s, o) => s + o.alignedZ, 0) / observations.length;
		const driftStat = Math.sqrt(observations.length) * meanAligned;
		const respondedRatio =
			observations.filter((o) => o.alignedZ > 0.25).length /
			observations.length;
		if (driftStat <= -1.45 && respondedRatio <= 0.25) {
			alerts.push({
				id: "catalyst_drift_exhaustion",
				title: "Multi-catalyst reaction failure",
				message: `Recent catalysts produced drift stat ${driftStat.toFixed(2)} with ${Math.round(respondedRatio * 100)}% follow-through. Treat directional breakouts with extra caution.`,
				type: "warning",
				asOf: data.fetchedAt,
			});
		}
	}

	return alerts;
}

function directionOf(score: number): "bullish" | "bearish" | "neutral" {
	if (score >= 65) return "bullish";
	if (score <= 40) return "bearish";
	return "neutral";
}

function intensityOf(score: number): 1 | 2 | 3 | 4 | 5 {
	const dist = Math.abs(score - 50);
	if (dist >= 35) return 5;
	if (dist >= 25) return 4;
	if (dist >= 15) return 3;
	if (dist >= 8) return 2;
	return 1;
}

/**
 * Reconciles active AlphaEar-style ISQ thesis states and transmission chains
 * across consecutive Compass snapshots.
 */
export function reconcileActiveSignals(
	prevSignals: readonly TrackedInvestmentSignal[] | undefined,
	regimes: {
		global: MarketRegimeScore;
		ihsg: MarketRegimeScore;
		crypto: MarketRegimeScore;
	},
	asOf: string,
	usMacroLabel?: string | null,
): TrackedInvestmentSignal[] {
	const prevMap = new Map((prevSignals ?? []).map((s) => [s.id, s]));

	const specs: Array<{
		id: string;
		label: string;
		score: number;
		summary: string;
		chain: string[];
	}> = [
		{
			id: "global_liquidity",
			label: "Global liquidity",
			score: regimes.global.score,
			summary: regimes.global.headline,
			chain: [
				"Fed balance sheet and real yield",
				"HY credit spread and DXY",
				"Global risk budget",
			],
		},
		{
			id: "us_macro_cycle",
			label: "US macro cycle",
			score:
				usMacroLabel === "Contraction" || usMacroLabel === "Stagflation risk"
					? 30
					: usMacroLabel === "Expansion"
						? 75
						: 50,
			summary: usMacroLabel
				? `Hosted macro model reads ${usMacroLabel}`
				: "No hosted US macro override active",
			chain: [
				"GDP / IP / unemployment",
				"Inflation trajectory",
				"Global Risk-On ceiling",
			],
		},
		{
			id: "idx_breadth_structure",
			label: "IDX trend and breadth",
			score: regimes.ihsg.score,
			summary: regimes.ihsg.headline,
			chain: [
				"Foreign flow and BI rate",
				"EMA breadth and distribution days",
				"IHSG swing exposure",
			],
		},
		{
			id: "crypto_leverage_regime",
			label: "Crypto trend and positioning",
			score: regimes.crypto.score,
			summary: regimes.crypto.headline,
			chain: [
				"Stablecoin velocity and BTC trend",
				"3-venue funding and BTC.D delta",
				"BTC vs altcoin gate",
			],
		},
	];

	return specs.map((spec) => {
		const direction = directionOf(spec.score);
		const intensity = intensityOf(spec.score);
		const prev = prevMap.get(spec.id);
		let status: TrackedInvestmentSignal["status"] = "active";

		if (prev) {
			if (
				prev.direction !== "neutral" &&
				direction !== "neutral" &&
				prev.direction !== direction
			) {
				status = "falsified";
			} else if (intensity > prev.intensity && direction === prev.direction) {
				status = "strengthened";
			} else if (intensity < prev.intensity && direction === prev.direction) {
				status = "weakened";
			} else if (
				direction === "bullish" &&
				spec.score >= 82 &&
				prev.intensity >= 4
			) {
				status = "priced_in";
			}
		}

		return {
			id: spec.id,
			label: spec.label,
			direction,
			status,
			intensity,
			summary: spec.summary,
			transmissionChain: spec.chain,
			asOf,
		};
	});
}
