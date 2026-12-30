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
import { resolvePolicyTransition } from "@/services/market-data/indonesia-macro";
import { analyzeMarketStructure } from "../market-structure";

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
			const gapPp = jkseTrend.dist50 - eidoTrend.dist50;
			contextFlags.push(
				`Conglomerate Divergence (^JKSE vs EIDO ${gapPp >= 0 ? "+" : ""}${gapPp.toFixed(1)} pp vs 50D)`,
			);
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
					? eidoTrend
						? "The index holds above its 200-day average with offshore EIDO confirming the trend."
						: "The index holds above its 200-day average, keeping the primary trend intact."
					: dir === "bearish"
						? "Trading below the 200-day average leaves rallies running into overhead supply."
						: "Price sits near key moving averages without clear trend conviction.",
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
		let adjBreadthScore = breadthScore;
		const hasFullResearchBreadth =
			idxBreadth != null && idxBreadth.covered50 >= 30;
		const effectiveBreadthWeight = hasFullResearchBreadth
			? wBreadth
			: sectorPerf.length >= 3
				? Math.min(wBreadth, 14)
				: 7;
		if (idxBreadth?.inPinkZone) {
			adjBreadthScore = Math.max(10, adjBreadthScore - 15);
			contextFlags.push("IDX Breadth Pink Zone (8-EMA < 200-EMA declining)");
		}
		if (idxBreadth?.cyclicalVsDefensivePp != null) {
			if (idxBreadth.cyclicalVsDefensivePp >= 10) {
				adjBreadthScore = Math.min(92, adjBreadthScore + 8);
				contextFlags.push(
					`Cyclical Leadership (+${idxBreadth.cyclicalVsDefensivePp.toFixed(1)} pp vs Defensives)`,
				);
			} else if (idxBreadth.cyclicalVsDefensivePp <= -10) {
				adjBreadthScore = Math.max(10, adjBreadthScore - 10);
				contextFlags.push(
					`Defensive Rotation (${idxBreadth.cyclicalVsDefensivePp.toFixed(1)} pp Cyclicals vs Defensives)`,
				);
			}
		}
		const idxSummary = data.markets.idxIndexSummary;
		if (idxSummary?.lq45ChangePct != null && ihsgQuote?.changePct != null) {
			const lqGap = idxSummary.lq45ChangePct - ihsgQuote.changePct;
			if (Math.abs(lqGap) >= 0.75) {
				contextFlags.push(
					`LQ45 vs IHSG ${lqGap >= 0 ? "+" : ""}${lqGap.toFixed(2)} pp (${lqGap > 0 ? "Blue-chip led" : "Narrow/conglomerate led"})`,
				);
			}
		}
		const valueParts = [
			bankPerf.length >= 2
				? `Big-4 Banks ${banksAbove}/${bankPerf.length}`
				: null,
			sectorPerf.length >= 3
				? `Sectors ${sectorsAbove}/${sectorPerf.length}`
				: null,
			idxBreadthPct != null ? `IDX ${idxBreadthPct}% > 50D` : null,
			idxBreadth?.fastBreadth8Pct != null
				? `8-EMA ${idxBreadth.fastBreadth8Pct.toFixed(0)}%`
				: null,
			liqBreadth != null ? `${liqBreadth}% Adv` : null,
		].filter(Boolean);

		factors.push({
			key: "ihsg_breadth",
			label: hasFullResearchBreadth
				? "IDX Breadth & Sector Cycle"
				: "Big-4 Bank & Sector Breadth (Partial)",
			valueStr: valueParts.join(" | "),
			score: adjBreadthScore,
			weight: effectiveBreadthWeight,
			direction:
				adjBreadthScore >= 60
					? "bullish"
					: adjBreadthScore <= 40
						? "bearish"
						: dir,
			note: hasFullResearchBreadth
				? adjBreadthScore >= 60
					? "Broad universe participation and cyclical leadership support index swings."
					: adjBreadthScore <= 40
						? "Weak breadth or Pink Zone pressure leaves index moves vulnerable to fade."
						: "Leadership is split across banks and sectors, favoring rotation over broad beta."
				: "Full 260-session universe breadth is unavailable, so bank-only breadth carries capped weight.",
		});
	}

	// 3. Foreign Institutional Net Flow (5D + 10D Magnitude) - Weight 20
	const ihsgFlows = data.markets.ihsgFlows;
	const net5d = ihsgFlows?.netBuySell5dIdr ?? null;
	const net10d = ihsgFlows?.netBuySell10dIdr ?? null;
	const streak = ihsgFlows?.streakDays ?? null;
	if (ihsgFlows?.crossingDistortionNote) {
		contextFlags.push(ihsgFlows.crossingDistortionNote);
	}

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
					? "Sustained net foreign buying gives large-cap IDX leaders a demand floor."
					: dir === "bearish"
						? "Heavy net foreign selling creates supply overhead across blue chips."
						: "Foreign flows are balanced without clear directional conviction.",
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
					? "A weaker rupiah above its 50-day average weighs on foreign appetite for IDX equities."
					: dir === "bullish"
						? "A stronger rupiah below its 50-day average eases FX pressure on foreign flows."
						: "USD/IDR is trading near its 50-day average without sharp FX stress.",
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
		const rate = latestBi.value;
		const realBiRate = latestIdCpi != null ? rate - latestIdCpi : null;
		const policySpread = latestFedFunds != null ? rate - latestFedFunds : null;
		const transition = resolvePolicyTransition(biRateSeries, data.fetchedAt);
		const recentChange = transition.ageDays != null && transition.ageDays <= 90;
		const isCutting = recentChange && transition.direction === "cutting";
		const isHiking = recentChange && transition.direction === "hiking";

		let score = linearRamp(
			rate,
			thresholds.macro.biRate.neutral,
			68,
			thresholds.macro.biRate.restrictive,
			40,
		);
		if (isCutting) score += 12;
		else if (isHiking) score -= 18;

		if (latestIdCpi != null && realBiRate != null) {
			if (latestIdCpi > thresholds.macro.cpiYoY.sticky) {
				score -= 10;
				contextFlags.push(
					`Elevated Domestic CPI (${latestIdCpi.toFixed(2)}% > ${thresholds.macro.cpiYoY.sticky.toFixed(1)}% Target)`,
				);
			} else if (latestIdCpi >= 1.5 && realBiRate >= 2.0) {
				score += 5;
			}
		}

		if (policySpread != null) {
			const spreadBps = Math.round(policySpread * 100);
			score += linearRamp(spreadBps, 50, -15, 200, 10);
			if (spreadBps < 100) {
				contextFlags.push(`Compressed BI-Fed Policy Spread (${spreadBps} bps)`);
			}
		}

		const id10yVal = data.markets.quotes.ID10Y?.last ?? null;
		const us10yVal =
			data.markets.macro?.DGS10?.data?.at(-1)?.value ??
			data.markets.quotes.US10Y?.last ??
			null;
		if (id10yVal != null && us10yVal != null) {
			const bondSpreadBps = Math.round((id10yVal - us10yVal) * 100);
			if (bondSpreadBps < 200) {
				contextFlags.push(
					`Narrow ID10Y-US10Y Spread (${bondSpreadBps} bps): Bond Outflow Risk`,
				);
			} else if (bondSpreadBps >= 275) {
				contextFlags.push(`Healthy ID10Y-US10Y Spread (${bondSpreadBps} bps)`);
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
			note: `${isCutting ? "BI cutting cycle supports domestic credit." : isHiking ? "BI hiking to defend the rupiah tightens domestic liquidity." : "BI policy rate sits steady."} ${realNote}. ${spreadNote}.`,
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

	// Session-matched 5D EIDO excess premium decomposition: EIDO_adj - (JKSE - USDIDR)
	const eidoPts5 = eidoHistory.slice(-6);
	const jksePts5 = ihsgHistory.slice(-6);
	const fxPts5 = usdIdrHistory.slice(-6);
	if (eidoPts5.length >= 6 && jksePts5.length >= 6 && fxPts5.length >= 6) {
		const eidoBase = eidoPts5[0].adjC ?? eidoPts5[0].c;
		const eidoLast = eidoPts5.at(-1)!.adjC ?? eidoPts5.at(-1)!.c;
		const eidoRet = eidoBase > 0 ? ((eidoLast - eidoBase) / eidoBase) * 100 : 0;
		const jkseRet =
			jksePts5[0].c > 0
				? ((jksePts5.at(-1)!.c - jksePts5[0].c) / jksePts5[0].c) * 100
				: 0;
		const fxRet =
			fxPts5[0].c > 0
				? ((fxPts5.at(-1)!.c - fxPts5[0].c) / fxPts5[0].c) * 100
				: 0;
		const eidoExcess5d = eidoRet - (jkseRet - fxRet);
		if (eidoExcess5d >= 1.5) {
			contextFlags.push(
				`EIDO Offshore Premium (+${eidoExcess5d.toFixed(1)}% 5D excess vs FX-adjusted IHSG)`,
			);
		} else if (eidoExcess5d <= -1.5) {
			contextFlags.push(
				`EIDO Offshore Discount (${eidoExcess5d.toFixed(1)}% 5D excess vs FX-adjusted IHSG)`,
			);
		}
	}

	// O'Neil market structure on ^JKSE (official composite volume if present, else EIDO proxy)
	const idxVolPoints = ihsgHistory.some(
		(p) => typeof p.v === "number" && p.v > 0,
	)
		? ihsgHistory.map((p, i) =>
				i === ihsgHistory.length - 1 &&
				data.markets.idxIndexSummary?.compositeVolume
					? { ...p, v: data.markets.idxIndexSummary.compositeVolume }
					: p,
			)
		: [];
	const marketStructure =
		analyzeMarketStructure(idxVolPoints, {
			volumeProxy: data.markets.idxIndexSummary?.compositeVolume
				? "index"
				: "yahoo",
		}) ??
		analyzeMarketStructure(eidoHistory, {
			volumeProxy: "eido",
		});
	if (marketStructure && marketStructure.state !== "confirmed_uptrend") {
		contextFlags.push(`IDX Structure: ${marketStructure.note}`);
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
	const rawState = determineState(compositeScore, coverage, thresholds).state;

	const IHSG_DRIVER_NAMES: Record<
		string,
		{ bullish: string; bearish: string }
	> = {
		ihsg_trend: {
			bullish: "a primary uptrend",
			bearish: "a downtrend below long-term averages",
		},
		ihsg_breadth: {
			bullish: "broad bank and sector participation",
			bearish: "narrow market breadth",
		},
		ihsg_foreign_flow: {
			bullish: "steady foreign inflows",
			bearish: "net foreign outflows",
		},
		usdidr_trend: {
			bullish: "a firmer rupiah",
			bearish: "rupiah weakness",
		},
		bi_carry: {
			bullish: "supportive BI policy carry",
			bearish: "tight BI rate carry",
		},
		global_liquidity_carry: {
			bullish: "expanding global liquidity",
			bearish: "tight global liquidity",
		},
	};
	const ihsgBull = factors
		.filter((f) => f.direction === "bullish")
		.sort((a, b) => b.score * b.weight - a.score * a.weight)
		.slice(0, 2)
		.map((f) => IHSG_DRIVER_NAMES[f.key]?.bullish ?? f.label.toLowerCase());
	const ihsgBear = factors
		.filter((f) => f.direction === "bearish")
		.sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight)
		.slice(0, 2)
		.map((f) => IHSG_DRIVER_NAMES[f.key]?.bearish ?? f.label.toLowerCase());
	const joinIhsg = (items: string[]) =>
		items.length === 2 ? `${items[0]} and ${items[1]}` : (items[0] ?? "");
	const capIhsg = (text: string) =>
		text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

	let headline = "IHSG is consolidating";
	let diagnosis =
		ihsgBull.length > 0 && ihsgBear.length > 0
			? `${capIhsg(joinIhsg(ihsgBull))} offset ${joinIhsg(ihsgBear)}, keeping index direction range-bound.`
			: "Local trend, foreign flows, and currency signals are mixed, keeping follow-through uneven.";

	if (state === "risk_on") {
		headline = "IHSG trend and breadth align";
		diagnosis =
			ihsgBull.length > 0
				? `${capIhsg(joinIhsg(ihsgBull))} back the move${ihsgBear.length > 0 ? `, outweighing ${ihsgBear[0]}` : ""}, giving liquid leaders healthy follow-through.`
				: "Primary trend, foreign inflows, and banking breadth point higher together.";
	} else if (state === "defensive") {
		headline = "IHSG is under pressure";
		diagnosis =
			ihsgBear.length > 0
				? `${capIhsg(joinIhsg(ihsgBear))} leave rallies prone to fading and raise the hurdle for fresh demand.`
				: "Weakening trend, outflows, or rupiah pressure weigh on domestic blue chips.";
	} else if (state === "stress") {
		headline = "IHSG selling pressure is broad";
		diagnosis =
			ihsgBear.length > 0
				? `${capIhsg(joinIhsg(ihsgBear))} confirm wide risk-off selling across the index.`
				: "A break below long-term support and steady outflows point to broad selling.";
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

	// Orthogonal Dual-Axis: pure price/breadth/flow trend vs extension & yield valuation
	const trendFactorKeys = [
		"ihsg_trend",
		"ihsg_breadth",
		"ihsg_foreign_flow",
		"usdidr_trend",
		"bi_carry",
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
	const sma200Idx = sma(ihsgHistory, 200);
	const sma50Idx = sma(ihsgHistory, 50);
	const extension200dPct =
		ihsgPrice != null && sma200Idx != null && sma200Idx > 0
			? ((ihsgPrice - sma200Idx) / sma200Idx) * 100
			: null;
	const atr14Idx =
		ihsgHistory.length >= 15
			? ihsgHistory.slice(-14).reduce((sum, b, idx, arr) => {
					const prev =
						idx === 0 ? ihsgHistory[ihsgHistory.length - 15].c : arr[idx - 1].c;
					const hi = b.h ?? Math.max(b.c, prev);
					const lo = b.l ?? Math.min(b.c, prev);
					return (
						sum + Math.max(hi - lo, Math.abs(hi - prev), Math.abs(lo - prev))
					);
				}, 0) / 14
			: null;
	const atrMultiple50d =
		ihsgPrice != null && sma50Idx != null && atr14Idx != null && atr14Idx > 0
			? (ihsgPrice - sma50Idx) / atr14Idx
			: null;

	let valuationState: "accumulation" | "fair" | "distribution" | "neutral" =
		"neutral";
	let valuationScore = 50;

	if (dd != null || extension200dPct != null) {
		const ddScore = dd != null ? linearRamp(-dd, 0, 40, 25, 90) : 50;
		const extScore =
			extension200dPct != null
				? linearRamp(extension200dPct, -12, 90, 20, 15)
				: 50;
		valuationScore = Math.round(ddScore * 0.55 + extScore * 0.45);
		const isOverextended =
			(extension200dPct != null && extension200dPct >= 18) ||
			(atrMultiple50d != null && atrMultiple50d >= 4.5) ||
			(marketStructure != null && marketStructure.effectiveDistCount >= 5);
		if (
			(dd != null && dd <= -thresholds.ihsg.bearDrawdownPct) ||
			(extension200dPct != null && extension200dPct <= -5)
		) {
			valuationState = "accumulation";
		} else if (isOverextended) {
			valuationState = "distribution";
		} else {
			valuationState = "fair";
		}
	}

	const causalSummary =
		globalRegime.state === "stress"
			? "Global liquidity stress sets a hard ceiling on local risk even if individual stocks bounce."
			: globalRegime.state === "defensive"
				? "Tight global liquidity limits how far foreign capital chases IDX rallies."
				: globalRegime.state === "risk_on"
					? "Expanding global liquidity gives foreign capital room to rotate into liquid IDX leaders."
					: "Neutral dollar liquidity leaves IHSG driven mainly by foreign flows and rupiah stability.";

	return {
		id: "ihsg",
		title: "IHSG Market Regime",
		marketName: "Indonesian Equities (IDX)",
		state,
		rawState,
		score: compositeScore,
		coverage,
		headline,
		diagnosis,
		causalSummary,
		tone,
		factors,
		contextFlags,
		asymmetryZone,
		marketStructure,
		transmissionChain: [
			"BI carry & USD/IDR",
			"Foreign flow & IDX breadth",
			marketStructure
				? `IDX structure (${marketStructure.state.replace(/_/g, " ")})`
				: "IHSG swing budget",
		],
		dualAxis: {
			trendState,
			valuationState,
			trendScore,
			valuationScore,
			valuationAvailable: dd != null || extension200dPct != null,
			valuationLabel: "Extension & drawdown band",
		},
	};
}
