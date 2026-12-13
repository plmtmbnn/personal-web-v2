import type {
	InvestmentCompassData,
	MarketRegimeScore,
	RegimeFactor,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import { determineState } from "./states";
import {
	distancePct,
	linearRamp,
	sahmRule,
	seriesDelta,
	sma,
} from "../indicators";

function getFredLatest(
	data: InvestmentCompassData,
	seriesId: string,
): { value: number; date: string } | null {
	const series = data.markets.macro?.[seriesId];
	if (!series?.data || series.data.length === 0) return null;
	const item = series.data[series.data.length - 1];
	return { value: item.value, date: item.date };
}

export function buildNetLiquiditySeries(
	data: InvestmentCompassData,
): Array<{ date: string; value: number }> {
	const walcl = data.markets.macro?.WALCL?.data;
	const tga = data.markets.macro?.WTREGEN?.data;
	const rrp = data.markets.macro?.RRPONTSYD?.data;
	if (!walcl?.length || !tga?.length || !rrp?.length) return [];

	const latestOnOrBefore = (
		rows: Array<{ date: string; value: number }>,
		targetDate: string,
	) => {
		let match: number | null = null;
		for (let i = rows.length - 1; i >= 0; i--) {
			if (rows[i].date <= targetDate) {
				match = rows[i].value;
				break;
			}
		}
		return match;
	};

	const result: Array<{ date: string; value: number }> = [];
	for (const row of walcl) {
		if (!Number.isFinite(row.value) || row.value <= 1_000_000) continue;
		const tgaVal = latestOnOrBefore(tga, row.date);
		const rrpBillions = latestOnOrBefore(rrp, row.date);
		if (tgaVal == null || rrpBillions == null) continue;
		// WALCL and WTREGEN are reported in millions USD; RRPONTSYD is in billions USD.
		const netMillions = row.value - tgaVal - rrpBillions * 1000;
		if (Number.isFinite(netMillions)) {
			result.push({ date: row.date, value: netMillions });
		}
	}
	return result;
}

export function scoreGlobalLiquidity(
	data: InvestmentCompassData,
	thresholds: InvestmentThresholds,
): MarketRegimeScore {
	const factors: RegimeFactor[] = [];
	const contextFlags: string[] = [];

	// 1. US Net Liquidity Change (WALCL - TGA - RRP) - Weight 25
	const netLiqSeries = buildNetLiquiditySeries(data);
	const windowWeeks =
		netLiqSeries.length >= 14
			? 13
			: netLiqSeries.length >= 4
				? netLiqSeries.length - 1
				: 0;
	const netLiqDelta =
		windowWeeks > 0 ? seriesDelta(netLiqSeries, windowWeeks) : null;

	if (netLiqDelta) {
		const thresholdPct = Math.max(1.0, (3.0 * windowWeeks) / 13);
		const score = Math.round(
			linearRamp(netLiqDelta.pctChange, -thresholdPct, 15, thresholdPct, 85),
		);
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
		const netTrillions = netLiqDelta.latest / 1_000_000;
		factors.push({
			key: "net_liquidity",
			label: `US Net Liquidity (${windowWeeks}W)`,
			valueStr: `$${netTrillions.toFixed(2)}T (${netLiqDelta.pctChange >= 0 ? "+" : ""}${netLiqDelta.pctChange.toFixed(1)}%)`,
			score,
			weight: 25,
			direction: dir,
			note:
				dir === "bullish"
					? `Net Fed liquidity expanded ${netLiqDelta.pctChange >= 0 ? "+" : ""}${netLiqDelta.pctChange.toFixed(1)}% over ${windowWeeks} weeks, adding dollar reserves to risk markets.`
					: dir === "bearish"
						? `Net Fed liquidity drained ${netLiqDelta.pctChange.toFixed(1)}% over ${windowWeeks} weeks via QT, TGA rebuild, or RRP absorption.`
						: `Net Fed liquidity is range-bound (${netLiqDelta.pctChange >= 0 ? "+" : ""}${netLiqDelta.pctChange.toFixed(1)}% over ${windowWeeks} weeks).`,
			asOf: netLiqDelta.date,
		});
	}

	// 2. US High-Yield Credit Spread (Level + 20D Delta) - Weight 20
	const hySeries = data.markets.macro?.BAMLH0A0HYM2?.data;
	const hyLatest = getFredLatest(data, "BAMLH0A0HYM2");
	let hySpreadValue: number | null = null;
	if (hyLatest) {
		const spread = hyLatest.value;
		hySpreadValue = spread;
		const hyDelta20 = seriesDelta(hySeries, 20);
		const levelScore = linearRamp(spread, 3.2, 85, 5.5, 15);
		const velocityAdj = hyDelta20
			? linearRamp(hyDelta20.delta, -0.3, 10, 0.5, -20)
			: 0;
		const score = Math.round(
			Math.min(95, Math.max(5, levelScore + velocityAdj)),
		);
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
		const deltaStr = hyDelta20
			? ` (${hyDelta20.delta >= 0 ? "+" : ""}${(hyDelta20.delta * 100).toFixed(0)} bps 20D)`
			: "";

		factors.push({
			key: "hy_spread",
			label: "US High-Yield OAS Spread",
			valueStr: `${spread.toFixed(2)}%${deltaStr}`,
			score,
			weight: 20,
			direction: dir,
			note:
				spread >= thresholds.hySpread.stress || (hyDelta20?.delta ?? 0) >= 0.4
					? `Widening credit spreads (${spread.toFixed(2)}%) indicate corporate refinancing stress.`
					: `Contained credit spreads (${spread.toFixed(2)}%) show healthy corporate risk appetite.`,
			asOf: hyLatest.date,
		});
	}

	// 3. US Dollar Index Trend (vs 50D/200D MA + 20D RoC) - Weight 20
	const dxyQuote = data.markets.quotes.DXY;
	const dxyVal = dxyQuote?.last ?? null;
	const dxyHistory = data.markets.history?.["DX-Y.NYB"]?.points ?? [];
	const dxyMa50 = sma(dxyHistory, 50);
	const dxyMa200 = sma(dxyHistory, 200);

	if (dxyVal != null) {
		let score: number;
		let detailNote = "";
		if (dxyMa50 != null) {
			const dist50 = distancePct(dxyVal, dxyMa50) ?? 0;
			const dist200 =
				dxyMa200 != null ? (distancePct(dxyVal, dxyMa200) ?? 0) : 0;
			const roc20 =
				dxyHistory.length >= 21
					? (distancePct(dxyVal, dxyHistory[dxyHistory.length - 21].c) ?? 0)
					: 0;
			const ma50Score = linearRamp(dist50, -2.5, 85, 2.5, 15);
			const ma200Adj =
				dxyMa200 != null ? linearRamp(dist200, -3.0, 5, 3.0, -5) : 0;
			const rocAdj = linearRamp(roc20, -2.0, 5, 2.0, -5);
			score = Math.round(
				Math.min(90, Math.max(10, ma50Score + ma200Adj + rocAdj)),
			);
			detailNote = ` (${dist50 >= 0 ? "+" : ""}${dist50.toFixed(1)}% vs 50D MA)`;
		} else {
			score = Math.round(linearRamp(dxyVal, 98.0, 85, 107.0, 15));
		}

		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

		factors.push({
			key: "dxy_trend",
			label: "US Dollar Index Trend (DXY)",
			valueStr: `${dxyVal.toFixed(2)}${detailNote}`,
			score,
			weight: 20,
			direction: dir,
			note:
				dir === "bearish"
					? `Rising USD (${dxyVal.toFixed(2)}) tightens offshore dollar funding for IDX and Crypto.`
					: dir === "bullish"
						? `Weakening USD (${dxyVal.toFixed(2)}) eases cross-border liquidity pressure.`
						: `Dollar trading near intermediate trend baseline (${dxyVal.toFixed(2)}).`,
			asOf: dxyQuote?.lastTime ?? undefined,
		});
	}

	// 4. US 10Y Real Yield (Level + 20D Direction) - Weight 15
	const dfii10Series = data.markets.macro?.DFII10?.data;
	const dfii10Obj = getFredLatest(data, "DFII10");
	const dgs10Obj = getFredLatest(data, "DGS10");
	const pceObj = getFredLatest(data, "PCEPILFE");
	const yield10y = dgs10Obj?.value ?? data.markets.quotes.US10Y?.last ?? null;
	const realYieldVal =
		dfii10Obj?.value ??
		(yield10y != null && pceObj != null ? yield10y - pceObj.value : null);

	if (realYieldVal != null) {
		const levelScore = linearRamp(realYieldVal, 0.5, 85, 2.4, 20);
		const dfiiDelta20 = seriesDelta(dfii10Series, 20);
		let velAdj = dfiiDelta20
			? linearRamp(dfiiDelta20.delta, -0.25, 10, 0.25, -15)
			: 0;
		// Flight-to-safety yield drops while credit spreads widen are not risk-on tailwinds
		if (velAdj > 0 && hySpreadValue != null && hySpreadValue >= 4.8) {
			velAdj = 0;
		}
		const score = Math.round(Math.min(90, Math.max(10, levelScore + velAdj)));
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
		const deltaStr = dfiiDelta20
			? ` (${dfiiDelta20.delta >= 0 ? "+" : ""}${(dfiiDelta20.delta * 100).toFixed(0)} bps 20D)`
			: "";

		factors.push({
			key: "real_yield",
			label: "US 10Y Real Yield",
			valueStr: `${realYieldVal.toFixed(2)}%${deltaStr}`,
			score,
			weight: 15,
			direction: dir,
			note:
				dir === "bearish"
					? `Elevated or rising real yield (${realYieldVal.toFixed(2)}%) raises the discount rate on equities and BTC.`
					: dir === "bullish"
						? `Easing real cost of capital (${realYieldVal.toFixed(2)}%) supports duration and EM risk assets.`
						: `Real cost of capital is balanced (${realYieldVal.toFixed(2)}%).`,
			asOf: dfii10Obj?.date ?? pceObj?.date ?? dgs10Obj?.date ?? undefined,
		});
	}

	// 5. CBOE Volatility (VIX Continuous Ramp) - Weight 10
	const vixQuote = data.markets.quotes.VIX;
	const vixVal = vixQuote?.last ?? null;
	if (vixVal != null) {
		const score = Math.round(linearRamp(vixVal, 14.0, 85, 30.0, 10));
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

		factors.push({
			key: "vix",
			label: "CBOE Volatility Index (VIX)",
			valueStr: vixVal.toFixed(2),
			score,
			weight: 10,
			direction: dir,
			note:
				vixVal >= thresholds.vix.panic
					? `Elevated implied volatility (${vixVal.toFixed(1)}) signals rapid institutional risk repricing.`
					: vixVal <= thresholds.vix.calm
						? `Calm equity volatility (${vixVal.toFixed(1)}) supports systematic risk taking.`
						: `Moderate implied volatility (${vixVal.toFixed(1)}).`,
			asOf: vixQuote?.lastTime ?? undefined,
		});
	}

	// 6. Growth & Financial Conditions Gate (Sahm Rule + Chicago Fed NFCI) - Weight 10
	const unrateSeries = data.markets.macro?.UNRATE?.data;
	const sahm = unrateSeries ? sahmRule(unrateSeries) : null;
	const nfciSeries = data.markets.macro?.NFCI?.data;
	const nfciLatest = getFredLatest(data, "NFCI");
	const nfciDelta4w = seriesDelta(nfciSeries, 4);

	if (sahm?.value != null || nfciLatest != null) {
		let sahmScore: number | null = null;
		if (sahm?.triggered) {
			sahmScore = 10;
			contextFlags.push("Sahm Rule Triggered (Recession Risk)");
		} else if (sahm?.value != null) {
			sahmScore =
				sahm.value >= 0.3
					? 35
					: Math.round(linearRamp(sahm.value, 0.0, 75, 0.3, 45));
		}

		let nfciScore: number | null = null;
		if (nfciLatest != null) {
			const baseNfci = linearRamp(nfciLatest.value, -0.5, 85, 0.5, 20);
			const dirAdj =
				nfciDelta4w && nfciDelta4w.delta <= -0.05
					? 5
					: nfciDelta4w && nfciDelta4w.delta >= 0.08
						? -10
						: 0;
			nfciScore = Math.round(Math.min(90, Math.max(15, baseNfci + dirAdj)));
		}

		const score =
			sahmScore != null && nfciScore != null
				? Math.min(sahmScore, nfciScore)
				: (nfciScore ?? sahmScore ?? 60);

		const labelValue =
			sahm?.triggered ||
			(sahmScore != null && (nfciScore == null || sahmScore < nfciScore))
				? `Sahm +${sahm?.value?.toFixed(2) ?? "0.00"}%`
				: nfciLatest != null
					? `NFCI ${nfciLatest.value.toFixed(2)}`
					: `Sahm +${sahm?.value?.toFixed(2) ?? "0.00"}%`;

		const note = sahm?.triggered
			? `Sahm Rule triggered (+${sahm.value?.toFixed(2)}pp vs 12M low): active US recession signal.`
			: nfciLatest != null && (sahmScore == null || nfciScore! <= sahmScore)
				? nfciLatest.value <= 0
					? `Looser financial conditions (NFCI ${nfciLatest.value.toFixed(2)}) with stable employment.`
					: `Tightening financial conditions (NFCI ${nfciLatest.value.toFixed(2)}) weigh on credit growth.`
				: sahm?.value != null && sahm.value >= 0.3
					? `Labor market softening (+${sahm.value.toFixed(2)}pp on Sahm gauge) approaching recession threshold.`
					: "Employment remains resilient below the 0.50pp Sahm recession trigger.";

		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

		factors.push({
			key: "growth_gate",
			label: "Growth & Financial Conditions",
			valueStr: labelValue,
			score,
			weight: 10,
			direction: dir,
			note,
			asOf: nfciLatest?.date ?? unrateSeries?.[unrateSeries.length - 1]?.date,
		});
	}

	// Context Checks (0% Weight)
	if (pceObj && pceObj.value >= 3.0) {
		contextFlags.push(`Sticky Core PCE (${pceObj.value.toFixed(1)}%)`);
	}

	const yieldCurve = getFredLatest(data, "T10Y2Y");
	if (yieldCurve != null) {
		if (yieldCurve.value < 0) {
			contextFlags.push("Yield Curve Inverted");
		} else if (yieldCurve.value >= 0 && yieldCurve.value <= 0.25) {
			contextFlags.push("Yield Curve Un-inverting (Late Cycle)");
		}
	}

	const copperQ = data.markets.quotes.COPPER;
	const goldQ = data.markets.quotes.GOLD;
	if (copperQ?.last && goldQ?.last && goldQ.last > 0) {
		const ratio = (copperQ.last / goldQ.last) * 1000;
		contextFlags.push(`Copper/Gold Ratio: ${ratio.toFixed(2)}`);
	}

	const usdCnyQ = data.markets.quotes.USDCNY;
	if (
		usdCnyQ?.last != null &&
		usdCnyQ.changePct != null &&
		usdCnyQ.changePct >= 0.5
	) {
		contextFlags.push(`CNY Weakening (${usdCnyQ.last.toFixed(2)})`);
	}

	const totalWeight = 100;
	const availableWeight = factors.reduce((sum, f) => sum + f.weight, 0);
	const coverage = availableWeight / totalWeight;

	const compositeScore =
		availableWeight > 0
			? Math.round(
					factors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						availableWeight,
				)
			: 50;

	const { state, tone } = determineState(compositeScore, coverage, thresholds);

	const bullDrivers = factors
		.filter((f) => f.direction === "bullish")
		.sort((a, b) => b.score * b.weight - a.score * a.weight)
		.slice(0, 2)
		.map((f) => `${f.label} (${f.valueStr})`);
	const bearDrivers = factors
		.filter((f) => f.direction === "bearish")
		.sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight)
		.slice(0, 2)
		.map((f) => `${f.label} (${f.valueStr})`);

	let headline = "Global liquidity is mixed";
	let diagnosis =
		bullDrivers.length > 0 && bearDrivers.length > 0
			? `Support from ${bullDrivers.join(" and ")} offsets pressure from ${bearDrivers.join(" and ")}.`
			: "Cross-currents between dollar liquidity, real yields, and credit spreads.";

	if (state === "risk_on") {
		headline = "Global liquidity is expanding";
		diagnosis =
			bullDrivers.length > 0
				? `Driven by ${bullDrivers.join(" and ")}${bearDrivers.length > 0 ? `, offsetting ${bearDrivers[0]}` : ""}. Supports EM equity and BTC inflows.`
				: "Expanding dollar liquidity and tight credit spreads support risk assets.";
	} else if (state === "defensive") {
		headline = "Global liquidity is tightening";
		diagnosis =
			bearDrivers.length > 0
				? `Pressured by ${bearDrivers.join(" and ")}. Foreign inflows into IDX and Crypto face resistance.`
				: "Firm dollar or rising real yields restrict emerging market and crypto flows.";
	} else if (state === "stress") {
		headline = "Global liquidity squeeze active";
		diagnosis =
			bearDrivers.length > 0
				? `Triggered by ${bearDrivers.join(" and ")}. Hold cash and avoid new swing risk.`
				: "Credit stress or volatility spikes force strict capital defense.";
	}

	return {
		id: "global",
		title: "Global Liquidity Regime",
		marketName: "Macro & Dollar Liquidity",
		state,
		score: compositeScore,
		coverage,
		headline,
		diagnosis,
		tone,
		factors,
		contextFlags,
	};
}
