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
	seriesDeltaByDays,
	sma,
} from "../indicators";
import { analyzeMarketStructure } from "../market-structure";

const redactHostedNfci = () => process.env.VERCEL === "1";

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
	options?: { redactNfci?: boolean; priorState?: MarketRegimeScore["state"] },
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
					? "Fed net liquidity grew over the past quarter, adding dollar reserves that help risk markets absorb supply."
					: dir === "bearish"
						? "Fed net liquidity shrank over the past quarter as QT, Treasury cash rebuilds, or RRP shifts pulled reserves out."
						: "Fed net liquidity moved sideways over the past quarter, giving neither a clear tailwind nor a drain.",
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
		const hyDelta20 =
			seriesDeltaByDays(hySeries, 28, 14) ?? seriesDelta(hySeries, 20);
		const levelScore = linearRamp(
			spread,
			thresholds.hySpread.rampLow,
			85,
			thresholds.hySpread.rampHigh,
			15,
		);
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
					? "Credit spreads are widening, signaling tighter corporate refinancing and growing stress."
					: "Credit spreads remain contained, showing lenders are comfortable funding corporate risk.",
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
			score = Math.round(
				linearRamp(
					dxyVal,
					thresholds.dxy.fallbackWeak,
					85,
					thresholds.dxy.fallbackStrong,
					15,
				),
			);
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
					? "A rising dollar makes offshore funding pricier and creates a headwind for IDX and crypto inflows."
					: dir === "bullish"
						? "A softer dollar eases offshore funding pressure and gives emerging markets and crypto more room."
						: "The dollar sits near its intermediate trend, leaving liquidity pressure balanced for now.",
			asOf: dxyQuote?.lastTime ?? undefined,
		});
	}

	// 4. US 10Y Real Yield (DFII10 -> contemporaneous DGS10 - T10YIE -> lagged PCE fallback) - Weight 15
	const dfii10Series = data.markets.macro?.DFII10?.data;
	const dfii10Obj = getFredLatest(data, "DFII10");
	const dgs10Obj = getFredLatest(data, "DGS10");
	const t10yieObj = getFredLatest(data, "T10YIE");
	const pceObj = getFredLatest(data, "PCEPILFE");
	const yield10y = dgs10Obj?.value ?? data.markets.quotes.US10Y?.last ?? null;
	const alignedBreakeven =
		dgs10Obj &&
		t10yieObj &&
		Math.abs(Date.parse(dgs10Obj.date) - Date.parse(t10yieObj.date)) <=
			5 * 86_400_000
			? t10yieObj
			: null;
	let realYieldVal: number | null = null;
	let realYieldAsOf: string | undefined;
	let realYieldSourceNote = "";
	if (dfii10Obj != null) {
		realYieldVal = dfii10Obj.value;
		realYieldAsOf = dfii10Obj.date;
	} else if (yield10y != null && alignedBreakeven != null) {
		realYieldVal = yield10y - alignedBreakeven.value;
		realYieldAsOf = alignedBreakeven.date;
		realYieldSourceNote = " (DGS10 minus 10Y breakeven)";
	} else if (yield10y != null && pceObj != null) {
		realYieldVal = yield10y - pceObj.value;
		realYieldAsOf = pceObj.date;
		realYieldSourceNote = " (lagged PCE proxy)";
	}

	if (realYieldVal != null) {
		const levelScore = linearRamp(
			realYieldVal,
			thresholds.realYield.benign,
			85,
			thresholds.realYield.restrictive,
			20,
		);
		const dfiiDelta20 =
			seriesDeltaByDays(dfii10Series, 28, 14) ?? seriesDelta(dfii10Series, 20);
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
			note: `${
				dir === "bearish"
					? "Elevated or rising real yields lift the discount rate on stocks and crypto, weighing on valuations."
					: dir === "bullish"
						? "Lower real yields reduce the cost of capital and support duration and emerging market risk."
						: "Real yields sit in a middle band without strongly pushing valuations either way."
			}${realYieldSourceNote}`,
			asOf: realYieldAsOf,
		});
	}

	// 5. CBOE Volatility (VIX Continuous Ramp) - Weight 10
	const vixQuote = data.markets.quotes.VIX;
	const vixVal = vixQuote?.last ?? null;
	if (vixVal != null) {
		const score = Math.round(
			linearRamp(
				vixVal,
				thresholds.vix.rampLow,
				85,
				thresholds.vix.rampHigh,
				10,
			),
		);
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
					? "Elevated volatility points to rapid institutional risk repricing and wider intraday swings."
					: vixVal <= thresholds.vix.calm
						? "Calm equity volatility leaves positioning orderly and supports steady risk taking."
						: "Volatility sits at a moderate level, keeping swings manageable but worth watching.",
			asOf: vixQuote?.lastTime ?? undefined,
		});
	}

	// 6. Growth & Financial Conditions Gate (Sahm Rule + Chicago Fed NFCI) - Weight 10
	const unrateSeries = data.markets.macro?.UNRATE?.data;
	const sahm = unrateSeries ? sahmRule(unrateSeries) : null;
	const nfciSeries = data.markets.macro?.NFCI?.data;
	const nfciLatest = getFredLatest(data, "NFCI");
	const nfciDelta4w =
		seriesDeltaByDays(nfciSeries, 28, 14) ?? seriesDelta(nfciSeries, 4);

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

		const hideNfciValue = options?.redactNfci ?? redactHostedNfci();
		const fmtSahm = (v: number | null | undefined) => {
			const n = v ?? 0;
			return `Sahm ${n > 0 ? "+" : ""}${n.toFixed(2)} pp`;
		};
		const labelValue =
			sahm?.triggered ||
			(sahmScore != null && (nfciScore == null || sahmScore < nfciScore))
				? fmtSahm(sahm?.value)
				: nfciLatest != null
					? hideNfciValue
						? nfciLatest.value <= 0
							? "NFCI Loose"
							: "NFCI Tight"
						: `NFCI ${nfciLatest.value.toFixed(2)}`
					: fmtSahm(sahm?.value);

		const note = sahm?.triggered
			? `Sahm Rule triggered (+${sahm.value?.toFixed(2)}pp vs 12M low): active US recession signal.`
			: nfciLatest != null && (sahmScore == null || nfciScore! <= sahmScore)
				? nfciLatest.value <= 0
					? hideNfciValue
						? "Looser financial conditions (see FRED NFCI link) with stable employment."
						: `Looser financial conditions (NFCI ${nfciLatest.value.toFixed(2)}) with stable employment.`
					: hideNfciValue
						? "Tightening financial conditions (see FRED NFCI link) weigh on credit growth."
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
	const dgs2Delta20 = seriesDeltaByDays(data.markets.macro?.DGS2?.data, 28, 14);
	const dgs10Delta20 = seriesDeltaByDays(
		data.markets.macro?.DGS10?.data,
		28,
		14,
	);
	const hyDelta20Ctx = seriesDeltaByDays(hySeries, 28, 14);
	if (yieldCurve != null) {
		if (
			dgs2Delta20 != null &&
			dgs2Delta20.delta <= -0.25 &&
			((sahm?.value ?? 0) >= 0.35 || (hyDelta20Ctx?.delta ?? 0) >= 0.25)
		) {
			contextFlags.push(
				`Recessionary Bull Steepener (2Y ${(dgs2Delta20.delta * 100).toFixed(0)} bps 20D)`,
			);
		} else if (dgs10Delta20 != null && dgs10Delta20.delta >= 0.35) {
			contextFlags.push(
				`Term-Premium Bear Steepener (10Y +${(dgs10Delta20.delta * 100).toFixed(0)} bps 20D)`,
			);
		} else if (yieldCurve.value < 0) {
			contextFlags.push("Yield Curve Inverted");
		} else if (yieldCurve.value >= 0 && yieldCurve.value <= 0.25) {
			contextFlags.push("Yield Curve Un-inverting (Late Cycle)");
		}
	}

	// O'Neil market structure on S&P 500 + Minsky low-VIX complacency top check
	const spxPoints = data.markets.history?.["^GSPC"]?.points ?? [];
	const marketStructure = analyzeMarketStructure(spxPoints, {
		volumeProxy: "yahoo",
	});
	if (marketStructure) {
		if (
			vixVal != null &&
			vixVal < 14 &&
			marketStructure.effectiveDistCount >= 5
		) {
			contextFlags.push(
				`Minsky Fragility: Low VIX (${vixVal.toFixed(1)}) with ${marketStructure.effectiveDistCount} US distribution days`,
			);
		} else if (marketStructure.state !== "confirmed_uptrend") {
			contextFlags.push(`US Structure: ${marketStructure.note}`);
		}
	}

	// Display-only Polymarket Fed rate expectations (never distorts core score)
	const poly = data.markets.polymarketFed;
	if (poly) {
		contextFlags.push(
			`Polymarket FOMC (${poly.meetingLabel}): ${poly.cutProbPct.toFixed(0)}% cut, ${poly.holdProbPct.toFixed(0)}% hold, ${poly.hikeProbPct.toFixed(0)}% hike`,
		);
	}

	const curve3m = getFredLatest(data, "T10Y3M");
	if (curve3m != null && curve3m.value < 0) {
		contextFlags.push(`10Y-3M Curve Inverted (${curve3m.value.toFixed(2)}%)`);
	}

	const breakeven = getFredLatest(data, "T10YIE");
	if (breakeven != null) {
		if (breakeven.value >= 2.6) {
			contextFlags.push(
				`Elevated 10Y Breakeven (${breakeven.value.toFixed(2)}%)`,
			);
		} else if (breakeven.value <= 1.8) {
			contextFlags.push(
				`Disinflation Signal: 10Y Breakeven ${breakeven.value.toFixed(2)}%`,
			);
		}
	}

	const moveQuote = data.markets.quotes.MOVE;
	if (moveQuote?.last != null && moveQuote.last >= 120) {
		contextFlags.push(
			`Bond Volatility Elevated (MOVE ${moveQuote.last.toFixed(1)})`,
		);
	}

	const copperQ = data.markets.quotes.COPPER;
	const goldQ = data.markets.quotes.GOLD;
	if (copperQ?.last && goldQ?.last && goldQ.last > 0) {
		const ratio = (copperQ.last / goldQ.last) * 1000;
		const copperPts = data.markets.history?.["HG=F"]?.points ?? [];
		const goldPts = data.markets.history?.["GC=F"]?.points ?? [];
		if (copperPts.length >= 50 && goldPts.length >= 50) {
			const goldByDay = new Map(
				goldPts.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
			);
			const ratioSeries = copperPts
				.map((p) => {
					const g = goldByDay.get(Math.floor((p.t ?? 0) / 86400));
					return g && g > 0 ? { c: (p.c / g) * 1000, t: p.t } : null;
				})
				.filter(Boolean) as Array<{ c: number; t?: number }>;
			const ratioMa50 = sma(ratioSeries, 50);
			const dist50 = ratioMa50 ? distancePct(ratio, ratioMa50) : null;
			contextFlags.push(
				dist50 != null
					? `Copper/Gold ${dist50 >= 0 ? "+" : ""}${dist50.toFixed(1)}% vs 50D (${dist50 >= 0 ? "Industrial Bid" : "Safe-Haven Bid"})`
					: `Copper/Gold Ratio: ${ratio.toFixed(2)}`,
			);
		} else {
			contextFlags.push(`Copper/Gold Ratio: ${ratio.toFixed(2)}`);
		}
	}

	const usdCnyQ = data.markets.quotes.USDCNY;
	const cnyPts = data.markets.history?.["CNY=X"]?.points ?? [];
	const cnyRoc20 =
		usdCnyQ?.last != null && cnyPts.length >= 21
			? distancePct(usdCnyQ.last, cnyPts[cnyPts.length - 21].c)
			: null;
	if (
		(cnyRoc20 != null && cnyRoc20 >= 1.5) ||
		(usdCnyQ?.last != null &&
			usdCnyQ.changePct != null &&
			usdCnyQ.changePct >= 0.5)
	) {
		contextFlags.push(
			cnyRoc20 != null && cnyRoc20 >= 1.5
				? `CNY Weakening (${usdCnyQ?.last?.toFixed(2)}, +${cnyRoc20.toFixed(1)}% 20D)`
				: `CNY Weakening (${usdCnyQ!.last!.toFixed(2)})`,
		);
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

	const hardStressLock = vixVal != null && vixVal >= 32;
	const { state, tone } = determineState(
		compositeScore,
		coverage,
		thresholds,
		options?.priorState,
		hardStressLock,
	);
	const rawResolved = determineState(
		compositeScore,
		coverage,
		thresholds,
	).state;

	const GLOBAL_DRIVER_NAMES: Record<
		string,
		{ bullish: string; bearish: string }
	> = {
		net_liquidity: {
			bullish: "expanding net liquidity",
			bearish: "shrinking net liquidity",
		},
		hy_spread: {
			bullish: "calm credit spreads",
			bearish: "widening credit spreads",
		},
		dxy_trend: {
			bullish: "a softer dollar",
			bearish: "a strong dollar",
		},
		real_yield: {
			bullish: "easing real yields",
			bearish: "elevated real yields",
		},
		vix: {
			bullish: "low equity volatility",
			bearish: "high equity volatility",
		},
		growth_gate: {
			bullish: "loose financial conditions",
			bearish: "tightening growth and credit conditions",
		},
	};
	const bullDrivers = factors
		.filter((f) => f.direction === "bullish")
		.sort((a, b) => b.score * b.weight - a.score * a.weight)
		.slice(0, 2)
		.map((f) => GLOBAL_DRIVER_NAMES[f.key]?.bullish ?? f.label.toLowerCase());
	const bearDrivers = factors
		.filter((f) => f.direction === "bearish")
		.sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight)
		.slice(0, 2)
		.map((f) => GLOBAL_DRIVER_NAMES[f.key]?.bearish ?? f.label.toLowerCase());
	const joinList = (items: string[]) =>
		items.length === 2 ? `${items[0]} and ${items[1]}` : (items[0] ?? "");
	const capFirst = (text: string) =>
		text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

	let headline = "Global liquidity is mixed";
	let diagnosis =
		bullDrivers.length > 0 && bearDrivers.length > 0
			? `${capFirst(joinList(bullDrivers))} offset ${joinList(bearDrivers)}, keeping cross-border risk appetite selective.`
			: "Dollar liquidity, real yields, and credit spreads are pulling in different directions, keeping conviction muted.";

	if (state === "risk_on") {
		headline = "Global liquidity is expanding";
		diagnosis =
			bullDrivers.length > 0
				? `${capFirst(joinList(bullDrivers))}${bearDrivers.length > 0 ? ` outweigh ${bearDrivers[0]}` : " point the same way"}, giving emerging market equities and crypto room for inflows.`
				: "Dollar liquidity is expanding with calm credit spreads, supporting risk assets.";
	} else if (state === "defensive") {
		headline = "Global liquidity is tightening";
		diagnosis =
			bearDrivers.length > 0
				? `${capFirst(joinList(bearDrivers))} are raising the hurdle for foreign inflows into IDX and crypto.`
				: "A firm dollar and elevated real yields are weighing on emerging market and crypto flows.";
	} else if (state === "stress") {
		headline = "Global liquidity squeeze active";
		diagnosis =
			bearDrivers.length > 0
				? `${capFirst(joinList(bearDrivers))} point to active funding stress, keeping conditions hostile for new risk.`
				: "Credit stress or sharp volatility spikes signal broad deleveraging across risk assets.";
	}

	return {
		id: "global",
		title: "Global Liquidity Regime",
		marketName: "Macro & Dollar Liquidity",
		state,
		rawState: rawResolved,
		score: compositeScore,
		coverage,
		headline,
		diagnosis,
		tone,
		factors,
		contextFlags,
		marketStructure,
		transmissionChain: [
			"Fed net liquidity & real yield",
			"HY spreads & DXY",
			marketStructure
				? `US structure (${marketStructure.state.replace(/_/g, " ")})`
				: "Global risk ceiling",
		],
	};
}
