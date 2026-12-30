"use client";

import { useMemo } from "react";
import type { InvestmentCompassData } from "@/features/investment/types";
import { buildNetLiquiditySeries } from "../lib/engine/global";
import { sahmRule, seriesDelta, seriesDeltaByDays } from "../lib/indicators";

export default function MacroLens({
	data,
	redactNfci = false,
}: {
	data: InvestmentCompassData;
	redactNfci?: boolean;
}) {
	// Helper to extract the latest value from a FRED MacroSeries
	const getLatest = (seriesId: string) => {
		const series = data.markets.macro?.[seriesId];
		if (!series?.data || series.data.length === 0) return null;
		// FRED series are sorted ascending
		const latest = series.data[series.data.length - 1];
		const prev =
			series.data.length > 1 ? series.data[series.data.length - 2] : null;

		return {
			value: latest.value,
			date: latest.date,
			change: prev ? latest.value - prev.value : null,
		};
	};

	const macroTiles = useMemo(() => {
		const fedFunds = getLatest("FEDFUNDS");
		const cpi = getLatest("CPIAUCSL");
		const m2 = getLatest("M2SL");
		const unrate = getLatest("UNRATE");
		const dgs10 = getLatest("DGS10");
		const yieldCurve = getLatest("T10Y2Y");
		const curve3m = getLatest("T10Y3M");
		const breakeven = getLatest("T10YIE");
		const hySpread = getLatest("BAMLH0A0HYM2");
		const hyDelta20 =
			seriesDeltaByDays(data.markets.macro?.BAMLH0A0HYM2?.data, 28, 14) ??
			seriesDelta(data.markets.macro?.BAMLH0A0HYM2?.data, 20);
		const moveQuote = data.markets.quotes.MOVE;

		const sahm = sahmRule(data.markets.macro?.UNRATE?.data ?? []);
		const nfciSeries = data.markets.macro?.NFCI?.data;
		const nfciLatest = getLatest("NFCI");
		const nfciDelta4w =
			seriesDeltaByDays(nfciSeries, 28, 14) ?? seriesDelta(nfciSeries, 4);

		const netLiqRaw = buildNetLiquiditySeries(data);
		const windowWeeks =
			netLiqRaw.length >= 14
				? 13
				: netLiqRaw.length >= 4
					? netLiqRaw.length - 1
					: 0;
		const netLiqDelta =
			windowWeeks > 0 ? seriesDelta(netLiqRaw, windowWeeks) : null;

		const dxy = data.markets.quotes.DXY;
		const vix = data.markets.quotes.VIX;
		const pce = getLatest("PCEPILFE");
		const dfii10 = getLatest("DFII10");
		const dfiiDelta20 =
			seriesDeltaByDays(data.markets.macro?.DFII10?.data, 28, 14) ??
			seriesDelta(data.markets.macro?.DFII10?.data, 20);
		const alignedBe =
			dgs10 &&
			breakeven &&
			Math.abs(Date.parse(dgs10.date) - Date.parse(breakeven.date)) <=
				5 * 86_400_000
				? breakeven
				: null;
		const computedRealYieldVal =
			dgs10 && alignedBe
				? dgs10.value - alignedBe.value
				: dgs10 && pce
					? dgs10.value - pce.value
					: dgs10 && cpi
						? dgs10.value - cpi.value
						: null;
		const realYieldVal = dfii10?.value ?? computedRealYieldVal;
		const realYieldChange = dfii10 ? (dfiiDelta20?.delta ?? null) : null;
		const poly = data.markets.polymarketFed;

		const usTiles = [
			{
				label: `US Net Liquidity (${windowWeeks > 0 ? `${windowWeeks}W` : "13W"})`,
				badge: "Scored 25%",
				value: netLiqDelta
					? `$${(netLiqDelta.latest / 1_000_000).toFixed(2)}T`
					: "---",
				change: netLiqDelta?.pctChange ?? null,
				changeSuffix: `% ${windowWeeks}W`,
				desc: "Fed Assets minus TGA and Reverse Repo.",
				isInverse: false,
				historicalMsg:
					netLiqDelta && netLiqDelta.pctChange <= -2.0
						? "Draining dollar reserves tightens liquidity for BTC and emerging markets."
						: undefined,
			},
			{
				label: "High Yield Spread",
				badge: "Scored 20%",
				value: hySpread ? `${hySpread.value.toFixed(2)}%` : "---",
				change: hyDelta20 != null ? hyDelta20.delta * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 20D",
				desc: "Corporate credit risk appetite (OAS).",
				isInverse: true,
				historicalMsg:
					hySpread && hySpread.value > 5.0
						? "Historically signals severe credit stress and elevated default probabilities."
						: undefined,
			},
			{
				label: "US Dollar Index",
				badge: "Scored 20%",
				value: dxy?.last != null ? dxy.last.toFixed(2) : "---",
				change: dxy?.changePct ?? null,
				changeSuffix: "% 1D",
				desc: "Global liquidity transmission proxy.",
				isInverse: true,
				historicalMsg:
					dxy?.last && dxy.last > 105
						? "A strong USD drains offshore liquidity and pressures Emerging Markets and Crypto."
						: undefined,
			},
			{
				label: "US 10Y Real Yield",
				badge: "Scored 15%",
				value: realYieldVal != null ? `${realYieldVal.toFixed(2)}%` : "---",
				change: realYieldChange != null ? realYieldChange * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 20D",
				desc: dfii10
					? "TIPS yield, true real cost of capital."
					: alignedBe
						? "Computed real yield (DGS10 minus 10Y breakeven)."
						: pce
							? "Lagged proxy (DGS10 minus Core PCE)."
							: cpi
								? "Lagged proxy (DGS10 minus Headline CPI)."
								: "US 10-year real yield proxy.",
				isInverse: true,
				historicalMsg:
					realYieldVal != null && realYieldVal > 2.0
						? "Real yields > 2.0% exert heavy valuation discount compression on equities and crypto."
						: undefined,
			},
			{
				label: "CBOE VIX",
				badge: "Scored 10%",
				value: vix?.last != null ? vix.last.toFixed(2) : "---",
				change: vix?.changePct ?? null,
				changeSuffix: "% 1D",
				desc: "Implied US equity volatility gauge.",
				isInverse: true,
				historicalMsg:
					vix?.last != null && vix.last >= 28
						? "Elevated VIX flags rapid risk repricing across equities and crypto."
						: undefined,
			},
			{
				label: "Chicago Fed NFCI",
				badge: "Gate 10% (min w/ Sahm)",
				value: nfciLatest
					? redactNfci
						? nfciLatest.value <= 0
							? "Loose"
							: "Tight"
						: nfciLatest.value.toFixed(2)
					: "---",
				change: redactNfci ? null : (nfciDelta4w?.delta ?? null),
				changeSuffix: " pts 4W",
				desc: redactNfci
					? "See FRED NFCI source link for raw index values."
					: "Negative values signal loose financial conditions.",
				isInverse: true,
				historicalMsg:
					nfciLatest && nfciLatest.value > 0
						? "Positive NFCI reflects above-average financial stress across credit and money markets."
						: undefined,
			},
			{
				label: "Unemployment Rate",
				badge: "Gate 10% (min w/ NFCI)",
				value: unrate ? `${unrate.value.toFixed(1)}%` : "---",
				change: unrate?.change ?? null,
				changeSuffix: " pp MoM",
				desc: "Labor market health and Sahm rule gate.",
				isInverse: true,
				historicalMsg: sahm.triggered
					? `Sahm Rule Triggered (+${sahm.value}% above 12M low): signals active recession risk.`
					: undefined,
			},
			...(poly
				? [
						{
							label: "Polymarket FOMC Odds",
							badge: "Context 0%",
							value: `${poly.cutProbPct.toFixed(0)}% cut`,
							change: null,
							changeSuffix: "",
							desc: `${poly.meetingLabel}: ${poly.holdProbPct.toFixed(0)}% hold, ${poly.hikeProbPct.toFixed(0)}% hike.`,
							isInverse: false,
							historicalMsg: undefined,
						},
					]
				: []),
			{
				label: "ICE BofA MOVE",
				badge: "Context 0%",
				value: moveQuote?.last != null ? moveQuote.last.toFixed(1) : "---",
				change: moveQuote?.changePct ?? null,
				changeSuffix: "% 1D",
				desc: "US Treasury implied bond volatility.",
				isInverse: true,
				historicalMsg:
					moveQuote?.last != null && moveQuote.last >= 120
						? "Elevated Treasury volatility flags rate stress before VIX spikes."
						: undefined,
			},
			{
				label: "10Y Breakeven (T10YIE)",
				badge: "Context 0%",
				value: breakeven ? `${breakeven.value.toFixed(2)}%` : "---",
				change: breakeven?.change != null ? breakeven.change * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 1D",
				desc: "Market-implied 10Y inflation expectation.",
				isInverse: true,
				historicalMsg:
					breakeven && breakeven.value >= 2.6
						? "Rising inflation expectations limit bond duration support."
						: undefined,
			},
			{
				label: "10Y-3M Curve",
				badge: "Context 0%",
				value: curve3m ? `${curve3m.value.toFixed(2)}%` : "---",
				change: curve3m?.change != null ? curve3m.change * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 1D",
				desc: "Fed-policy recession timing curve.",
				isInverse: false,
				historicalMsg:
					curve3m && curve3m.value < 0
						? "Inverted 10Y-3M curve signals restrictive front-end policy."
						: undefined,
			},
			{
				label: "2s10s Yield Curve",
				badge: "Context 0%",
				value: yieldCurve ? `${yieldCurve.value.toFixed(2)}%` : "---",
				change: yieldCurve?.change != null ? yieldCurve.change * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 1D",
				desc: "Inversion (below 0) signals recession risk.",
				isInverse: false,
				historicalMsg:
					yieldCurve && yieldCurve.value < 0
						? "Curve inversion precedes slowdowns by 6 to 24 months."
						: yieldCurve && yieldCurve.value > 0 && yieldCurve.value < 0.5
							? "Rapid un-inversion after prolonged inversion marks late-cycle risk."
							: undefined,
			},
			{
				label: "10Y Treasury Yield",
				badge: "Context 0%",
				value: dgs10 ? `${dgs10.value.toFixed(2)}%` : "---",
				change: dgs10?.change != null ? dgs10.change * 100 : null,
				changeDecimals: 0,
				changeSuffix: " bps 1D",
				desc: "Benchmark nominal discount rate.",
				isInverse: true,
				historicalMsg:
					dgs10 && dgs10.value > 4.5
						? "Elevated nominal yields compete with equity multiples."
						: undefined,
			},
			{
				label: "Fed Funds Rate",
				badge: "Context 0%",
				value: fedFunds ? `${fedFunds.value.toFixed(2)}%` : "---",
				change: fedFunds?.change ?? null,
				changeSuffix: " pp MoM",
				desc: "Central bank base policy interest rate.",
				isInverse: true,
				historicalMsg:
					fedFunds && fedFunds.value > 5.0
						? "Rates > 5% historically slow credit growth within 12 to 18 months."
						: undefined,
			},
			{
				label: "US CPI (YoY %)",
				badge: "Context 0%",
				value: cpi ? `${cpi.value.toFixed(1)}%` : "---",
				change: cpi?.change ?? null,
				changeSuffix: " pp MoM",
				desc: "Headline inflation rate.",
				isInverse: true,
				historicalMsg:
					cpi && cpi.value > 3.0
						? "Sticky inflation delays central bank rate easing cycles."
						: undefined,
			},
			{
				label: "US M2 Money Supply",
				badge: "Context 0%",
				value: m2 ? `${m2.value > 0 ? "+" : ""}${m2.value.toFixed(1)}%` : "---",
				change: m2?.change ?? null,
				changeSuffix: " pp MoM",
				desc: "Broad liquidity expansion YoY rate.",
				isInverse: false,
				historicalMsg:
					m2 && m2.value < 0
						? "Money supply contraction drains systemic cash."
						: undefined,
			},
		];

		return { usTiles };
	}, [data, redactNfci]);

	const renderTile = (tile: any, i: number) => {
		let isBullish = false;
		let isBearish = false;

		if (tile.change && tile.change !== 0) {
			if (tile.isInverse) {
				isBullish = tile.change < 0;
				isBearish = tile.change > 0;
			} else {
				isBullish = tile.change > 0;
				isBearish = tile.change < 0;
			}
		}

		return (
			<div
				key={i}
				className="bg-slate-50/60 rounded-2xl p-4 border border-slate-200/70 flex flex-col justify-between"
			>
				<div>
					<div className="flex justify-between items-start gap-2 mb-1.5 sm:mb-2">
						<span className="text-xs font-bold text-slate-800">
							{tile.label}
						</span>
						{tile.badge && (
							<span
								className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${
									tile.badge.startsWith("Scored")
										? "bg-indigo-50 text-indigo-800 border-indigo-200/80"
										: "bg-slate-100 text-slate-600 border-slate-200/80"
								}`}
							>
								{tile.badge}
							</span>
						)}
					</div>
					<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
						<span className="text-lg sm:text-xl font-bold tabular-nums text-slate-900 truncate">
							{tile.value}
						</span>
						{tile.change != null && (
							<span
								className={`text-xs font-bold tabular-nums shrink-0 ${
									isBullish
										? "text-emerald-700"
										: isBearish
											? "text-rose-700"
											: "text-slate-500"
								}`}
							>
								{tile.change > 0 ? "+" : ""}
								{tile.change.toFixed(tile.changeDecimals ?? 2)}
								{tile.changeSuffix ?? ""}
							</span>
						)}
					</div>
					<p className="text-xs font-medium text-slate-500 mt-1 leading-snug">
						{tile.desc}
					</p>
				</div>

				{tile.historicalMsg && (
					<div className="mt-3 pt-3 border-t border-slate-200/70">
						<p className="text-xs font-semibold text-slate-700 leading-snug">
							{tile.historicalMsg}
						</p>
					</div>
				)}
			</div>
		);
	};

	return (
		<div className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
				{macroTiles.usTiles.map((tile, i) => renderTile(tile, i))}
			</div>
		</div>
	);
}
