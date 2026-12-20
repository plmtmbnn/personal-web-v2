import type {
	InvestmentCompassData,
	MarketRegimeScore,
	RegimeFactor,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import { determineState } from "./states";
import {
	distancePct,
	drawdownFromHigh,
	linearRamp,
	maSlopePct,
	sma,
	trailingHigh,
} from "../indicators";

function scoreIndexTrend(
	price: number,
	history: Array<{ c: number; t?: number }>,
	hysteresisPct: number,
) {
	const ma200 = sma(history, 200);
	const ma50 = sma(history, 50);
	const slope50 = maSlopePct(history, 50, 10);
	if (ma200 == null) return null;

	const dist200 = distancePct(price, ma200) ?? 0;
	const dist50 = ma50 != null ? (distancePct(price, ma50) ?? 0) : dist200;
	const s200 =
		Math.abs(dist200) < hysteresisPct
			? 50
			: linearRamp(dist200, -5.0, 15, 5.0, 85);
	const s50 = linearRamp(dist50, -3.0, 15, 3.0, 85);
	const slopeAdj =
		slope50 != null ? (slope50 > 0 ? 5 : slope50 < 0 ? -5 : 0) : 0;
	const score = Math.round(
		Math.min(90, Math.max(10, s200 * 0.65 + s50 * 0.35 + slopeAdj)),
	);
	const dir: "bullish" | "bearish" | "neutral" =
		dist200 >= hysteresisPct
			? "bullish"
			: dist200 <= -hysteresisPct
				? "bearish"
				: "neutral";

	return { score, dir, ma200, ma50, dist200, dist50 };
}

export function scoreIhsg(
	data: InvestmentCompassData,
	thresholds: InvestmentThresholds,
	globalRegime: MarketRegimeScore,
	priorState?: MarketRegimeScore["state"],
): MarketRegimeScore {
	const factors: RegimeFactor[] = [];
	const contextFlags: string[] = [];

	// Fixed orthogonal 100-point budget (no weight redistribution or leak)
	const wTrend = 25;
	const wBreadth = 20;
	const wForeign = 20;
	const wUsdIdr = 15;
	const wBi = 10;
	const wCarry = 10;

	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	const ihsgPrice = ihsgQuote?.last ?? null;
	const ihsgHistory =
		data.markets.history?.["^JKSE"]?.points ??
		data.markets.history?.JKSE?.points ??
		[];
	const hysteresis =
		thresholds.technical?.ihsgMaHysteresisPct ??
		thresholds.technical?.maHysteresisPct ??
		1.0;

	// 1. IHSG Structural & Institutional Trend (^JKSE + EIDO blend) - Weight 25
	const jkseTrend =
		ihsgPrice != null
			? scoreIndexTrend(ihsgPrice, ihsgHistory, hysteresis)
			: null;
	const eidoHistory = data.markets.history?.EIDO?.points ?? [];
	const eidoPrice =
		data.markets.quotes.EIDO?.last ??
		(eidoHistory.length > 0 ? eidoHistory[eidoHistory.length - 1].c : null);
	const eidoTrend =
		eidoPrice != null
			? scoreIndexTrend(eidoPrice, eidoHistory, hysteresis)
			: null;

	if (jkseTrend) {
		const combinedScore = eidoTrend
			? Math.round(jkseTrend.score * 0.6 + eidoTrend.score * 0.4)
			: jkseTrend.score;
		const dir: "bullish" | "bearish" | "neutral" =
			combinedScore >= 60
				? "bullish"
				: combinedScore <= 40
					? "bearish"
					: "neutral";

		if (
			eidoTrend &&
			((jkseTrend.dist50 > 1.0 && eidoTrend.dist50 < -1.0) ||
				(jkseTrend.dist50 < -1.0 && eidoTrend.dist50 > 1.0))
		) {
			contextFlags.push("Conglomerate Divergence (^JKSE vs EIDO)");
		}

		factors.push({
			key: "ihsg_trend",
			label: "IHSG & EIDO Structural Trend",
			valueStr: `${ihsgPrice?.toLocaleString("en-US", {
				minimumFractionDigits: 2,
				maximumFractionDigits: 2,
			})} (${jkseTrend.dist200 >= 0 ? "+" : ""}${jkseTrend.dist200.toFixed(1)}% vs 200D)${
				eidoTrend
					? ` | EIDO ${eidoTrend.dist200 >= 0 ? "+" : ""}${eidoTrend.dist200.toFixed(1)}%`
					: ""
			}`,
			score: combinedScore,
			weight: wTrend,
			direction: dir,
			note:
				dir === "bullish"
					? `Primary trend intact above 200D MA (${jkseTrend.ma200.toLocaleString("en-US", { maximumFractionDigits: 0 })})${eidoTrend ? " with EIDO institutional confirmation." : "."}`
					: dir === "bearish"
						? "Index trading below 200D baseline; rallies face overhead supply."
						: "Index consolidating near intermediate moving averages.",
			asOf: ihsgQuote?.lastTime ?? undefined,
		});
	}

	// 2. Big-4 Bank & Sector Breadth - Weight 20
	const big4Banks = [
		{ id: "BBCA.JK", label: "BBCA" },
		{ id: "BBRI.JK", label: "BBRI" },
		{ id: "BMRI.JK", label: "BMRI" },
		{ id: "BBNI.JK", label: "BBNI" },
	];
	const sectorBasket = [
		{ id: "PTBA.JK", label: "Energy (PTBA)" },
		{ id: "ICBP.JK", label: "Consumer (ICBP)" },
		{ id: "ANTM.JK", label: "Basic Materials (ANTM)" },
		{ id: "TLKM.JK", label: "Telco/Infra (TLKM)" },
		{ id: "ASII.JK", label: "Industrial/Auto (ASII)" },
	];

	const evalGroup = (items: Array<{ id: string; label: string }>) =>
		items
			.map((item) => {
				const pts = data.markets.history?.[item.id]?.points ?? [];
				const liveQuote = data.markets.quotes[item.id]?.last;
				const price =
					liveQuote != null && Number.isFinite(liveQuote) && liveQuote > 0
						? liveQuote
						: pts.length > 0
							? pts[pts.length - 1].c
							: null;
				if (price == null) return null;
				const ma50 = sma(pts, 50);
				if (ma50 == null) return null;
				const dist = distancePct(price, ma50);
				return dist != null ? { label: item.label, dist } : null;
			})
			.filter(Boolean) as Array<{ label: string; dist: number }>;

	const bankPerf = evalGroup(big4Banks);
	const sectorPerf = evalGroup(sectorBasket);
	const liqBreadth = data.markets.ihsgFlows?.liquidAdvancersPct ?? null;

	if (sectorPerf.length > 1) {
		const sorted = [...sectorPerf].sort((a, b) => b.dist - a.dist);
		const leader = sorted[0];
		const laggard = sorted[sorted.length - 1];
		if (leader && laggard && leader.dist > 1.5 && laggard.dist < -1.5) {
			contextFlags.push(
				`Rotation: Capital favoring ${leader.label}, exiting ${laggard.label}`,
			);
		} else if (leader && leader.dist > 3) {
			contextFlags.push(`Sector Leadership: ${leader.label} Outperforming`);
		}
	}

	const breadthParts: Array<{ score: number; weight: number }> = [];
	const banksAbove = bankPerf.filter((b) => b.dist >= 0).length;
	const sectorsAbove = sectorPerf.filter((s) => s.dist >= 0).length;

	const idxBreadth = data.markets.idxResearchBreadth;
	const idxBreadthPct =
		idxBreadth && idxBreadth.covered50 > 0
			? Math.round((idxBreadth.above50 / idxBreadth.covered50) * 100)
			: null;

	if (bankPerf.length >= 2) {
		breadthParts.push({
			score: (banksAbove / bankPerf.length) * 90 + 5,
			weight: 0.45,
		});
	}
	if (sectorPerf.length >= 3) {
		breadthParts.push({
			score: (sectorsAbove / sectorPerf.length) * 90 + 5,
			weight: 0.25,
		});
		if (sectorsAbove >= sectorPerf.length - 1) {
			contextFlags.push(
				`Broad Sector Expansion (${sectorsAbove}/${sectorPerf.length} > 50D MA)`,
			);
		} else if (sectorsAbove <= 1) {
			contextFlags.push(
				`Broad Sector Contraction (${sectorPerf.length - sectorsAbove}/${sectorPerf.length} < 50D MA)`,
			);
		}
	}
	if (idxBreadthPct != null) {
		breadthParts.push({
			score: Math.round(linearRamp(idxBreadthPct, 20, 15, 70, 85)),
			weight: 0.2,
		});
	}
	if (liqBreadth != null) {
		breadthParts.push({
			score: liqBreadth,
			weight: idxBreadthPct != null ? 0.1 : 0.3,
		});
	}

	if (breadthParts.length > 0) {
		const partWeight = breadthParts.reduce((s, p) => s + p.weight, 0);
		const breadthScore = Math.round(
			breadthParts.reduce((s, p) => s + p.score * p.weight, 0) / partWeight,
		);
		const dir: "bullish" | "bearish" | "neutral" =
			breadthScore >= 60
				? "bullish"
				: breadthScore <= 40
					? "bearish"
					: "neutral";
		const valueParts = [
			bankPerf.length >= 2
				? `Big-4 Banks ${banksAbove}/${bankPerf.length}`
				: null,
			sectorPerf.length >= 3
				? `Sectors ${sectorsAbove}/${sectorPerf.length}`
				: null,
			idxBreadthPct != null ? `IDX ${idxBreadthPct}% > 50D` : null,
			liqBreadth != null ? `${liqBreadth}% Adv` : null,
		].filter(Boolean);

		factors.push({
			key: "ihsg_breadth",
			label: "Big-4 Bank & Sector Breadth",
			valueStr: valueParts.join(" | "),
			score: breadthScore,
			weight: wBreadth,
			direction: dir,
			note:
				dir === "bullish"
					? "Broad banking and sector participation confirms healthy institutional accumulation."
					: dir === "bearish"
						? "Narrow breadth warning: Big-4 banks or broad sectors lag below 50D MA."
						: "Mixed rotation across banking and sector bellwethers.",
		});
	}

	// 3. Foreign Institutional Net Flow (5D + 10D Magnitude) - Weight 20
	const ihsgFlows = data.markets.ihsgFlows;
	const net5d = ihsgFlows?.netBuySell5dIdr ?? null;
	const net10d = ihsgFlows?.netBuySell10dIdr ?? null;
	const streak = ihsgFlows?.streakDays ?? null;

	if (net5d != null || streak != null) {
		let score = 50;
		if (net5d != null) {
			const base = linearRamp(
				net5d,
				thresholds.ihsg.foreignFlow5dBearIdr,
				15,
				thresholds.ihsg.foreignFlow5dBullIdr,
				85,
			);
			const confirm10d =
				net10d != null
					? net10d >= 3e12 && net5d > 0
						? 5
						: net10d <= -3e12 && net5d < 0
							? -5
							: 0
					: 0;
			score = Math.round(Math.min(90, Math.max(10, base + confirm10d)));
		} else if (streak != null) {
			score = Math.round(linearRamp(streak, -5, 15, 5, 85));
		}

		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
		const fmtNet = (val: number) =>
			`${val >= 0 ? "+" : "-"}${
				Math.abs(val) >= 1e12
					? `Rp ${(Math.abs(val) / 1e12).toFixed(2)}T`
					: `Rp ${(Math.abs(val) / 1e9).toFixed(0)}B`
			}`;

		factors.push({
			key: "ihsg_foreign_flow",
			label: "Foreign Institutional Net Flow",
			valueStr:
				net5d != null
					? `${fmtNet(net5d)} 5D${streak != null && streak !== 0 ? ` (${streak > 0 ? `+${streak}D` : `${Math.abs(streak)}D Out`})` : ""}`
					: streak! > 0
						? `+${streak}D Inflow`
						: streak! < 0
							? `${Math.abs(streak!)}D Outflow`
							: "Neutral",
			score,
			weight: wForeign,
			direction: dir,
			note:
				dir === "bullish"
					? "Sustained 5-day net foreign buying provides institutional demand floor."
					: dir === "bearish"
						? "Heavy 5-day net foreign selling creates supply overhead on blue-chips."
						: "Foreign capital flows are balanced without directional conviction.",
			asOf: ihsgFlows?.asOf,
		});
	}

	// 4. USD/IDR Trend & Velocity (No Hardcoded Nominal Ceilings) - Weight 15
	const usdIdrQuote = data.markets.quotes.USDIDR;
	const usdIdrPrice = usdIdrQuote?.last ?? null;
	const usdIdrHistory = data.markets.history?.["IDR=X"]?.points ?? [];
	const idrMa50 = sma(usdIdrHistory, 50);

	if (usdIdrPrice != null) {
		let score = 50;
		let distStr = "";
		if (idrMa50 != null) {
			const dist50 = distancePct(usdIdrPrice, idrMa50) ?? 0;
			const roc20 =
				usdIdrHistory.length >= 21
					? (distancePct(
							usdIdrPrice,
							usdIdrHistory[usdIdrHistory.length - 21].c,
						) ?? 0)
					: 0;
			const maScore = linearRamp(
				dist50,
				-1.5,
				85,
				thresholds.usdIdr.ma50StressPct,
				15,
			);
			const rocAdj = linearRamp(
				roc20,
				-2.0,
				5,
				thresholds.usdIdr.roc20StressPct,
				-10,
			);
			score = Math.round(Math.min(90, Math.max(10, maScore + rocAdj)));
			distStr = ` (${dist50 >= 0 ? "+" : ""}${dist50.toFixed(1)}% vs 50D)`;
		} else {
			score = Math.round(
				linearRamp(usdIdrQuote?.changePct ?? 0, -0.6, 75, 0.8, 20),
			);
		}

		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

		factors.push({
			key: "usdidr_trend",
			label: "USD/IDR Trend & Velocity",
			valueStr: `Rp ${Math.round(usdIdrPrice).toLocaleString("id-ID")}${distStr}`,
			score,
			weight: wUsdIdr,
			direction: dir,
			note:
				dir === "bearish"
					? "Rupiah weakening above its 50-day average pressures foreign equity appetite."
					: dir === "bullish"
						? "Rupiah strengthening below its 50-day average supports domestic liquidity."
						: "USD/IDR trading within normal trend bands around its 50-day average.",
			asOf: usdIdrQuote?.lastTime ?? undefined,
		});
	}

	// 5. Bank Indonesia Policy Rate, Real Rate & BI-Fed Policy Spread - Weight 10
	const biRateSeries = data.markets.macro?.BI_POLICY_RATE?.data;
	const idCpiSeries = data.markets.macro?.ID_CPI_YOY?.data;
	const fedFundsSeries = data.markets.macro?.FEDFUNDS?.data;
	const latestIdCpi =
		idCpiSeries && idCpiSeries.length > 0
			? idCpiSeries[idCpiSeries.length - 1].value
			: null;
	const latestFedFunds =
		fedFundsSeries && fedFundsSeries.length > 0
			? fedFundsSeries[fedFundsSeries.length - 1].value
			: null;

	if (biRateSeries && biRateSeries.length > 0) {
		const latestBi = biRateSeries[biRateSeries.length - 1];
		const prevBi =
			biRateSeries.length > 1 ? biRateSeries[biRateSeries.length - 2] : null;
		const rate = latestBi.value;
		const realBiRate = latestIdCpi != null ? rate - latestIdCpi : null;
		const policySpread = latestFedFunds != null ? rate - latestFedFunds : null;
		const isCutting = prevBi ? rate < prevBi.value : false;
		const isHiking = prevBi ? rate > prevBi.value : false;

		let score = isCutting ? 80 : isHiking ? 25 : 55;
		if (!isCutting && !isHiking) {
			if (rate <= thresholds.macro.biRate.neutral) score = 70;
			else if (rate >= thresholds.macro.biRate.restrictive) score = 40;
		}

		if (latestIdCpi != null && realBiRate != null) {
			if (latestIdCpi > 3.5) {
				score -= 10;
				contextFlags.push(
					`Elevated Domestic CPI (${latestIdCpi.toFixed(2)}% > 3.5% Target)`,
				);
			} else if (latestIdCpi >= 1.5 && realBiRate >= 2.0) {
				score += 5;
			}
		}

		if (policySpread != null) {
			const spreadBps = Math.round(policySpread * 100);
			if (spreadBps < 100) {
				score -= 15;
				contextFlags.push(`Compressed BI-Fed Policy Spread (${spreadBps} bps)`);
			} else if (spreadBps >= 175) {
				score += 10;
			}
		}

		score = Math.round(Math.min(90, Math.max(10, score)));
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

		const spreadNote =
			policySpread != null
				? `BI-Fed spread ${Math.round(policySpread * 100)} bps`
				: "Fed spread unavailable";
		const realNote =
			realBiRate != null
				? `Real BI rate ${realBiRate >= 0 ? "+" : ""}${realBiRate.toFixed(2)}%`
				: "CPI unavailable";

		factors.push({
			key: "bi_carry",
			label: "BI Policy Rate & Carry Spread",
			valueStr: `${rate.toFixed(2)}%${policySpread != null ? ` (${policySpread >= 0 ? "+" : ""}${Math.round(policySpread * 100)} bps vs Fed)` : ""}`,
			score,
			weight: wBi,
			direction: dir,
			note: `${isCutting ? "BI cutting cycle supports domestic credit." : isHiking ? "BI hiking to defend Rupiah tightens liquidity." : "BI policy rate held steady."} ${realNote}. ${spreadNote}.`,
			asOf: latestBi.date,
		});
	}

	// 6. Global Macro Liquidity Carry-In - Weight 10
	if (globalRegime.state !== "insufficient") {
		factors.push({
			key: "global_liquidity_carry",
			label: "Global Liquidity Carry-In",
			valueStr: `${globalRegime.score}/100`,
			score: globalRegime.score,
			weight: wCarry,
			direction:
				globalRegime.score >= 60
					? "bullish"
					: globalRegime.score <= 40
						? "bearish"
						: "neutral",
			note: "Upstream global dollar liquidity conditions foreign participation in IDX.",
		});
	}

	// Compute Weighted Composite
	const totalWeight = 100;
	const availableWeight = factors.reduce((sum, f) => sum + f.weight, 0);
	const carryWeight =
		factors.find((factor) => factor.key === "global_liquidity_carry")?.weight ??
		0;
	const coverage =
		(availableWeight - carryWeight * (1 - globalRegime.coverage)) / totalWeight;

	const compositeScore =
		availableWeight > 0
			? Math.round(
					factors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						availableWeight,
				)
			: 50;

	const { state, tone } = determineState(
		compositeScore,
		coverage,
		thresholds,
		priorState,
	);

	let headline = "IHSG consolidating in mixed regime";
	let diagnosis =
		"Index range-bound. Focus on liquid blue-chips near support with defined stops.";

	if (state === "risk_on") {
		headline = "IHSG trend and breadth aligned";
		diagnosis =
			"Index above key moving averages with supportive foreign inflows and banking breadth.";
	} else if (state === "defensive") {
		headline = "IHSG defensive regime";
		diagnosis =
			"Trend breakdown, foreign outflows, or Rupiah weakness. Close active swings; hold cash or SBN.";
	} else if (state === "stress") {
		headline = "IHSG under broad selling pressure";
		diagnosis =
			"Structural breakdown below 200D MA with heavy outflows. Pause swing entries until stabilization.";
	}

	// Institutional Capital Flow Extremes (5D magnitude + streak)
	let asymmetryZone: MarketRegimeScore["asymmetryZone"] = null;
	if (
		(net5d != null && net5d >= thresholds.ihsg.foreignFlow5dBullIdr) ||
		(streak != null && streak >= 4 && (net5d == null || net5d > 0))
	) {
		asymmetryZone = {
			type: "accumulation",
			title: "Institutional Inflow Surge",
			description:
				"Strong 5-day net foreign accumulation supports Big-4 banks and liquid LQ45 leaders.",
		};
	} else if (
		(net5d != null && net5d <= thresholds.ihsg.foreignFlow5dBearIdr) ||
		(streak != null && streak <= -4 && (net5d == null || net5d < 0))
	) {
		asymmetryZone = {
			type: "distribution",
			title: "Foreign Capital Distribution",
			description:
				"Heavy 5-day net foreign outflow creates overhead supply. Preserve cash and avoid dip-chasing.",
		};
	}

	// Dual-Axis: Trend Gate vs Pure 52W Drawdown Discount Zone
	const trendFactorKeys = [
		"ihsg_trend",
		"ihsg_breadth",
		"ihsg_foreign_flow",
		"usdidr_trend",
		"bi_carry",
		"global_liquidity_carry",
	];
	const trendFactors = factors.filter((f) => trendFactorKeys.includes(f.key));
	const trendWeight = trendFactors.reduce((sum, f) => sum + f.weight, 0);
	const trendScore =
		trendWeight > 0
			? Math.round(
					trendFactors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						trendWeight,
				)
			: compositeScore;

	const { state: trendState } = determineState(
		trendScore,
		coverage,
		thresholds,
		priorState,
	);

	const historyHigh52w = trailingHigh(ihsgHistory, 252);
	const effectiveHigh52w =
		Math.max(ihsgQuote?.high52w ?? 0, historyHigh52w ?? 0, ihsgPrice ?? 0) ||
		null;
	const dd = drawdownFromHigh(ihsgPrice, effectiveHigh52w);
	let valuationState: "accumulation" | "fair" | "distribution" | "neutral" =
		"neutral";
	let valuationScore = 50;

	if (dd != null) {
		valuationScore = Math.round(linearRamp(-dd, 0, 35, 25, 90));
		if (dd <= -thresholds.ihsg.bearDrawdownPct) {
			valuationState = "accumulation";
		} else if (dd <= -thresholds.ihsg.correctionDrawdownPct) {
			valuationState = "fair";
		} else if (dd >= -2.5 && trendScore >= 75) {
			valuationState = "distribution";
		}
	}

	const causalSummary =
		globalRegime.state === "stress"
			? "Global liquidity stress overrides local setups and locks IHSG swing entries."
			: globalRegime.state === "defensive"
				? "Tight global liquidity caps IHSG swing risk at selective even if local breadth improves."
				: globalRegime.state === "risk_on"
					? "Expanding global liquidity gives foreign capital room to rotate into Big-4 banks and LQ45."
					: "Neutral global dollar conditions leave IHSG driven by foreign flow and USD/IDR stability.";

	return {
		id: "ihsg",
		title: "IHSG Market Regime",
		marketName: "Indonesian Equities (IDX)",
		state,
		score: compositeScore,
		coverage,
		headline,
		diagnosis,
		causalSummary,
		tone,
		factors,
		contextFlags,
		asymmetryZone,
		dualAxis: {
			trendState,
			valuationState,
			trendScore,
			valuationScore,
			valuationAvailable: dd != null,
			valuationLabel: "Drawdown zone",
		},
	};
}
