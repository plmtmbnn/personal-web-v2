import type {
	InvestmentCompassData,
	LeadingBias,
	LeadingPulse,
	LeadingSignalItem,
	RegimeState,
} from "../../types";
import { DEFAULT_THRESHOLDS } from "../../config/thresholds";
import {
	distancePct,
	linearRamp,
	maSlopePct,
	seriesDelta,
	seriesDeltaByDays,
	sma,
} from "../indicators";
import { buildNetLiquiditySeries } from "./global";

const redactHostedNfci = () => process.env.VERCEL === "1";

interface ScoredLeadingSignal extends LeadingSignalItem {
	score: number;
}

const directionOf = (score: number): "bullish" | "bearish" | "neutral" =>
	score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";

const fmtIdrCompact = (val: number) => {
	const abs = Math.abs(val);
	const sign = val >= 0 ? "+" : "-";
	return abs >= 1e12
		? `${sign}Rp ${(abs / 1e12).toFixed(2)}T`
		: `${sign}Rp ${(abs / 1e9).toFixed(0)}B`;
};

function classifyLeadingPulse(
	coreState: RegimeState,
	marketLabel: string,
	scoredSignals: ScoredLeadingSignal[],
): LeadingPulse | null {
	if (scoredSignals.length === 0) return null;

	const score = Math.round(
		scoredSignals.reduce((sum, s) => sum + s.score, 0) / scoredSignals.length,
	);
	const bullCount = scoredSignals.filter(
		(s) => s.direction === "bullish",
	).length;
	const bearCount = scoredSignals.filter(
		(s) => s.direction === "bearish",
	).length;

	let bias: LeadingBias = "mixed";
	let label = "Mixed leads";
	let summary = `Leading indicators for ${marketLabel} point in different directions. Wait for clearer alignment.`;

	if (scoredSignals.length >= 2 && coreState !== "insufficient") {
		if (coreState === "defensive" || coreState === "stress") {
			if (score >= 60 && bullCount >= 2) {
				bias = "early_recovery";
				label = "Early recovery watch";
				summary = `${bullCount} leading signals turned up while ${marketLabel} stays ${coreState}. Build a watchlist, but wait for active risk gates to open.`;
			} else if (score <= 40 && bearCount >= 2) {
				bias = "headwind";
				label = "Continued headwind";
				summary = `${bearCount} leading signals remain weak, confirming ongoing pressure.`;
			}
		} else {
			if (score <= 40 && bearCount >= 2) {
				bias = "early_warning";
				label = "Early inflection warning";
				summary = `${bearCount} leading signals softened while ${marketLabel} remains ${coreState.replace("_", " ")}. Treat extended breakouts carefully and watch trailing stops.`;
			} else if (score >= 60 && bullCount >= 2) {
				bias = "tailwind";
				label = "Leading tailwind";
				summary = `${bullCount} leading signals confirm liquidity and momentum support.`;
			}
		}
	}

	const signals: LeadingSignalItem[] = scoredSignals.map(
		({ score: _score, ...item }) => item,
	);

	return {
		bias,
		score,
		label,
		summary,
		signals,
	};
}

export function computeGlobalLeading(
	data: InvestmentCompassData,
	coreState: RegimeState,
	options?: { redactNfci?: boolean },
): LeadingPulse | null {
	const signals: ScoredLeadingSignal[] = [];
	const macro = data.markets.macro ?? {};

	// 1. 2Y Yield vs Fed Funds (Forward Rate Pricing)
	const dgs2Rows = macro.DGS2?.data;
	const fedFundsRows = macro.FEDFUNDS?.data;
	const dgs2Latest = dgs2Rows?.[dgs2Rows.length - 1];
	const fedLatest = fedFundsRows?.[fedFundsRows.length - 1];
	if (dgs2Latest != null && fedLatest != null) {
		const spread = dgs2Latest.value - fedLatest.value;
		const dgs2Delta20 =
			seriesDeltaByDays(dgs2Rows, 28, 14) ?? seriesDelta(dgs2Rows, 20);
		const spreadScore = linearRamp(spread, -0.75, 85, 0.25, 15);
		const deltaAdj = dgs2Delta20
			? linearRamp(dgs2Delta20.delta, -0.25, 10, 0.3, -15)
			: 0;
		const score = Math.round(
			Math.min(90, Math.max(10, spreadScore + deltaAdj)),
		);
		const dir = directionOf(score);
		const spreadBps = Math.round(spread * 100);
		signals.push({
			key: "fed_pricing_2y",
			label: "2Y Treasury vs Fed Funds",
			valueStr: `${dgs2Latest.value.toFixed(2)}% (${spreadBps >= 0 ? "+" : ""}${spreadBps} bps)`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "The 2Y yield sits below Fed Funds, pricing rate cuts ahead."
					: dir === "bearish"
						? "The 2Y yield trades firm above policy expectations, keeping rate pressure alive."
						: "Short-end Treasury pricing matches the current policy rate.",
			asOf: dgs2Latest.date,
		});
	}

	// 2. US Initial Jobless Claims (Weekly Labor Lead)
	const icsaRows = macro.ICSA?.data;
	if (icsaRows && icsaRows.length >= 4) {
		const avg = (slice: Array<{ value: number }>) =>
			slice.reduce((sum, r) => sum + r.value, 0) / slice.length;
		const latest4w = avg(icsaRows.slice(-4));
		const latestDate = icsaRows[icsaRows.length - 1].date;
		let score: number;
		let valueStr: string;

		if (icsaRows.length >= 17) {
			const prior4w = avg(icsaRows.slice(-17, -13));
			const pctDelta = prior4w > 0 ? ((latest4w - prior4w) / prior4w) * 100 : 0;
			const trendScore = linearRamp(pctDelta, -8.0, 85, 12.0, 15);
			const levelPenalty = latest4w >= 275_000 ? -15 : 0;
			score = Math.round(Math.min(90, Math.max(10, trendScore + levelPenalty)));
			valueStr = `${Math.round(latest4w / 1000)}k (${pctDelta >= 0 ? "+" : ""}${pctDelta.toFixed(1)}% vs 13W)`;
		} else {
			score = Math.round(linearRamp(latest4w, 210_000, 80, 285_000, 20));
			valueStr = `${Math.round(latest4w / 1000)}k (4W avg)`;
		}

		const dir = directionOf(score);
		signals.push({
			key: "jobless_claims",
			label: "Initial Jobless Claims (4W)",
			valueStr,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Falling jobless claims point to resilient hiring ahead of monthly payrolls."
					: dir === "bearish"
						? "Rising jobless claims warn that hiring is cooling ahead of the Sahm trigger."
						: "Weekly jobless claims sit steady inside normal bounds.",
			asOf: latestDate,
		});
	}

	// 3. US Net Liquidity 4W Velocity
	const netLiqSeries = buildNetLiquiditySeries(data);
	const netLiq4w =
		netLiqSeries.length >= 5 ? seriesDelta(netLiqSeries, 4) : null;
	if (netLiq4w) {
		const score = Math.round(linearRamp(netLiq4w.pctChange, -1.5, 15, 1.5, 85));
		const dir = directionOf(score);
		signals.push({
			key: "net_liq_4w",
			label: "US Net Liquidity (4W Velocity)",
			valueStr: `${netLiq4w.pctChange >= 0 ? "+" : ""}${netLiq4w.pctChange.toFixed(2)}%`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Short-term dollar liquidity is expanding as Treasury cash or RRP drains back into markets."
					: dir === "bearish"
						? "A four-week net liquidity drain points to tighter dollar reserves."
						: "Short-term net liquidity momentum is flat.",
			asOf: netLiq4w.date,
		});
	}

	// 4. High-Yield OAS 20D Velocity
	const hyDelta20 =
		seriesDeltaByDays(macro.BAMLH0A0HYM2?.data, 28, 14) ??
		seriesDelta(macro.BAMLH0A0HYM2?.data, 20);
	if (hyDelta20) {
		const score = Math.round(linearRamp(hyDelta20.delta, -0.35, 85, 0.4, 15));
		const dir = directionOf(score);
		const bps = Math.round(hyDelta20.delta * 100);
		signals.push({
			key: "hy_velocity_20d",
			label: "High-Yield Spread (20D Change)",
			valueStr: `${bps >= 0 ? "+" : ""}${bps} bps`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Credit spreads are tightening quickly, showing firmer risk appetite."
					: dir === "bearish"
						? "Widening credit spreads often show up before equity and crypto pullbacks."
						: "Credit spread momentum is flat.",
			asOf: hyDelta20.date,
		});
	}

	// 5. Chicago Fed NFCI 4W Delta
	const nfciDelta4w =
		seriesDeltaByDays(macro.NFCI?.data, 28, 14) ??
		seriesDelta(macro.NFCI?.data, 4);
	if (nfciDelta4w) {
		const score = Math.round(linearRamp(nfciDelta4w.delta, -0.08, 85, 0.1, 15));
		const dir = directionOf(score);
		const hideNfciValue = options?.redactNfci ?? redactHostedNfci();
		signals.push({
			key: "nfci_4w",
			label: "Financial Conditions (4W Delta)",
			valueStr: hideNfciValue
				? nfciDelta4w.delta < 0
					? "Easing"
					: nfciDelta4w.delta > 0
						? "Tightening"
						: "Steady"
				: `${nfciDelta4w.delta >= 0 ? "+" : ""}${nfciDelta4w.delta.toFixed(2)}`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Financial conditions loosening across money and debt markets."
					: dir === "bearish"
						? "Tightening funding conditions signal building cross-asset friction."
						: "Weekly financial conditions impulse is neutral.",
			asOf: nfciDelta4w.date,
		});
	}

	return classifyLeadingPulse(coreState, "Global Liquidity", signals);
}

export function computeIhsgLeading(
	data: InvestmentCompassData,
	coreState: RegimeState,
): LeadingPulse | null {
	const signals: ScoredLeadingSignal[] = [];

	// 1. IDX Breadth Thrust (50D vs 200D Spread + VCP Pipeline)
	const idxBreadth = data.markets.idxResearchBreadth;
	if (idxBreadth && idxBreadth.covered50 > 0) {
		const above50Pct = (idxBreadth.above50 / idxBreadth.covered50) * 100;
		const pipeline =
			(idxBreadth.developingCount ?? 0) + (idxBreadth.confirmedCount ?? 0);
		let score: number;
		let valueStr: string;

		if (
			idxBreadth.covered200 &&
			idxBreadth.above200 != null &&
			idxBreadth.covered200 > 0
		) {
			const above200Pct = (idxBreadth.above200 / idxBreadth.covered200) * 100;
			const spread = above50Pct - above200Pct;
			const baseScore = linearRamp(spread, -12, 15, 12, 85);
			const pipelineBonus = pipeline >= 5 ? 8 : 0;
			score = Math.round(Math.min(90, Math.max(10, baseScore + pipelineBonus)));
			valueStr = `${spread >= 0 ? "+" : ""}${spread.toFixed(0)} pp (50D vs 200D)${pipeline > 0 ? `, ${pipeline} VCP` : ""}`;
		} else {
			score = Math.round(linearRamp(pipeline, 0, 35, 6, 75));
			valueStr = `${above50Pct.toFixed(0)}% > 50D, ${pipeline} VCP setups`;
		}

		const dir = directionOf(score);
		signals.push({
			key: "idx_breadth_thrust",
			label: "IDX Breadth Thrust & VCP Base Count",
			valueStr,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Medium-term participation and VCP bases expanding ahead of index averages."
					: dir === "bearish"
						? "50D breadth eroding below 200D participation."
						: "Internal IDX breadth and base formation remain mixed.",
			asOf: idxBreadth.session,
		});
	}

	// 2. Big-4 Banks Above 20D MA
	const big4Ids = ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK"];
	const bankStates = big4Ids
		.map((id) => {
			const pts = data.markets.history?.[id]?.points ?? [];
			if (pts.length < 20) return null;
			const price = pts[pts.length - 1].c;
			const ma20 = sma(pts, 20);
			if (ma20 == null) return null;
			return price >= ma20;
		})
		.filter((v): v is boolean => v != null);

	if (bankStates.length >= 2) {
		const above = bankStates.filter(Boolean).length;
		const score = Math.round((above / bankStates.length) * 80 + 10);
		const dir = directionOf(score);
		signals.push({
			key: "big4_banks_20d",
			label: "Big-4 Banks (> 20D MA)",
			valueStr: `${above}/${bankStates.length} banks > 20D`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Institutional banking leaders reclaiming short-term 20D momentum."
					: dir === "bearish"
						? "Core Big-4 banks remain pinned below 20D resistance."
						: "Big-4 bank leadership is split across 20D pivots.",
		});
	}

	// 3. USD/IDR 20D Lead (vs 20D MA + 10D RoC)
	const usdIdrPrice = data.markets.quotes.USDIDR?.last ?? null;
	const usdIdrHistory = data.markets.history?.["IDR=X"]?.points ?? [];
	const idrMa20 = sma(usdIdrHistory, 20);
	if (usdIdrPrice != null && idrMa20 != null) {
		const dist20 = distancePct(usdIdrPrice, idrMa20) ?? 0;
		const roc10 =
			usdIdrHistory.length >= 11
				? (distancePct(
						usdIdrPrice,
						usdIdrHistory[usdIdrHistory.length - 11].c,
					) ?? 0)
				: 0;
		const distScore = linearRamp(dist20, -1.2, 85, 1.2, 15);
		const rocAdj = linearRamp(roc10, -1.2, 10, 1.2, -10);
		const score = Math.round(Math.min(90, Math.max(10, distScore + rocAdj)));
		const dir = directionOf(score);
		signals.push({
			key: "usdidr_20d_lead",
			label: "USD/IDR Fast Trend (20D)",
			valueStr: `${dist20 >= 0 ? "+" : ""}${dist20.toFixed(1)}% vs 20D`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Rupiah cooling below 20D trend removes FX pressure on foreign inflows."
					: dir === "bearish"
						? "USD/IDR spiking above 20D MA precedes foreign equity outflows."
						: "USD/IDR consolidating near its 20-day baseline.",
			asOf: data.markets.quotes.USDIDR?.lastTime ?? undefined,
		});
	}

	// 4. Foreign 5D Flow Inflection
	const flows = data.markets.ihsgFlows;
	const net5d = flows?.netBuySell5dIdr ?? null;
	const streak = flows?.streakDays ?? null;
	if (net5d != null || streak != null) {
		const score =
			net5d != null
				? Math.round(linearRamp(net5d, -1.5e12, 15, 1.5e12, 85))
				: Math.round(linearRamp(streak ?? 0, -3, 15, 3, 85));
		const dir = directionOf(score);
		signals.push({
			key: "foreign_5d_inflection",
			label: "Foreign Flow Inflection (5D)",
			valueStr:
				net5d != null
					? `${fmtIdrCompact(net5d)} 5D`
					: `${streak! > 0 ? "+" : ""}${streak}D streak`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Net foreign inflows returning early across IDX regular sessions."
					: dir === "bearish"
						? "5-day foreign distribution creating early supply pressure."
						: "5-day foreign positioning shows no directional inflection.",
			asOf: flows?.asOf,
		});
	}

	// 5. EIDO 20D Institutional Lead
	const eidoHistory = data.markets.history?.EIDO?.points ?? [];
	const eidoPrice =
		data.markets.quotes.EIDO?.last ??
		(eidoHistory.length > 0 ? eidoHistory[eidoHistory.length - 1].c : null);
	const eidoMa20 = sma(eidoHistory, 20);
	if (eidoPrice != null && eidoMa20 != null) {
		const dist20 = distancePct(eidoPrice, eidoMa20) ?? 0;
		const score = Math.round(linearRamp(dist20, -2.5, 15, 2.5, 85));
		const dir = directionOf(score);
		signals.push({
			key: "eido_20d_lead",
			label: "EIDO Fast Trend (20D)",
			valueStr: `${dist20 >= 0 ? "+" : ""}${dist20.toFixed(1)}% vs 20D`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Offshore MSCI Indonesia ETF leading above 20-day resistance."
					: dir === "bearish"
						? "Offshore USD proxy weakening below 20-day pivot."
						: "EIDO trading near its 20-day equilibrium.",
			asOf: data.markets.quotes.EIDO?.lastTime ?? undefined,
		});
	}

	return classifyLeadingPulse(coreState, "IHSG", signals);
}

export function computeCryptoLeading(
	data: InvestmentCompassData,
	coreState: RegimeState,
): LeadingPulse | null {
	const signals: ScoredLeadingSignal[] = [];
	const flows = data.markets.cryptoFlows;

	// 1. Stablecoin 30D Net Issuance Velocity
	const stable30d = flows?.stablecoin30dChangePct ?? null;
	if (stable30d != null) {
		const score = Math.round(
			linearRamp(
				stable30d,
				DEFAULT_THRESHOLDS.crypto.stablecoinContractionPct,
				15,
				DEFAULT_THRESHOLDS.crypto.stablecoinExpansionPct,
				85,
			),
		);
		const dir = directionOf(score);
		signals.push({
			key: "stablecoin_30d",
			label: "Stablecoin 30D Supply",
			valueStr: `${stable30d >= 0 ? "+" : ""}${stable30d.toFixed(2)}%`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Fresh fiat-backed stablecoin issuance leads spot accumulation."
					: dir === "bearish"
						? "Net stablecoin redemptions drain spot bid liquidity."
						: "Stablecoin circulation stable over the trailing month.",
			asOf:
				flows?.stablecoinAsOf != null
					? new Date(
							flows.stablecoinAsOf < 1e11
								? flows.stablecoinAsOf * 1000
								: flows.stablecoinAsOf,
						).toISOString()
					: undefined,
		});
	}

	// 2. Perpetual Funding & OI Crowding
	const funding =
		flows?.btcFundingRate7dAvg8hPct ?? flows?.btcFundingRate8hPct ?? null;
	const oiDelta14d = flows?.btcOi14dChangePct ?? null;
	if (funding != null) {
		let score = DEFAULT_THRESHOLDS.crypto.fundingNeutralScore;
		let note = "Balanced perpetual positioning with low liquidation risk.";
		if (
			funding >= DEFAULT_THRESHOLDS.crypto.fundingOverheated &&
			oiDelta14d != null &&
			oiDelta14d >= 15
		) {
			score = 15;
			note = "Crowded leverage and rising OI heighten long-flush risk.";
		} else if (funding >= DEFAULT_THRESHOLDS.crypto.fundingOverheated) {
			score = 30;
			note = "Elevated perpetual funding warns of long crowding.";
		} else if (funding <= -0.01 && (stable30d ?? 0) >= -0.5) {
			score = 80;
			note =
				"Negative funding with steady stablecoins sets up short-squeeze fuel.";
		} else if (funding <= -0.01) {
			score = 50;
			note = "Heavy short crowding alongside muted spot stablecoin demand.";
		} else if (oiDelta14d != null && oiDelta14d >= 25) {
			score = 42;
			note =
				"Rapid 14-day OI expansion increases near-term leverage fragility.";
		}
		const dir = directionOf(score);
		signals.push({
			key: "perp_crowding",
			label: "Perp Funding & OI Lead",
			valueStr: `${funding >= 0 ? "+" : ""}${funding.toFixed(3)}%${oiDelta14d != null ? ` (${oiDelta14d >= 0 ? "+" : ""}${oiDelta14d.toFixed(1)}% OI)` : ""}`,
			score,
			direction: dir,
			note,
			asOf:
				flows?.fundingAsOf != null
					? new Date(
							flows.fundingAsOf < 1e11
								? flows.fundingAsOf * 1000
								: flows.fundingAsOf,
						).toISOString()
					: undefined,
		});
	}

	// 3. BTC 20D Reclaim & Slope
	const btcDaily = data.markets.history?.["BTC-USD"]?.points ?? [];
	const btcPrice = data.markets.quotes.BTC?.last ?? null;
	const btcMa20 = sma(btcDaily, 20);
	const btcSlope20 = maSlopePct(btcDaily, 20, 5);
	if (btcPrice != null && btcMa20 != null) {
		const dist20 = distancePct(btcPrice, btcMa20) ?? 0;
		const slopeAdj =
			btcSlope20 != null ? (btcSlope20 > 0 ? 5 : btcSlope20 < 0 ? -5 : 0) : 0;
		const score = Math.round(
			Math.min(90, Math.max(10, linearRamp(dist20, -5, 15, 5, 85) + slopeAdj)),
		);
		const dir = directionOf(score);
		signals.push({
			key: "btc_20d_reclaim",
			label: "BTC Fast Trend (20D)",
			valueStr: `${dist20 >= 0 ? "+" : ""}${dist20.toFixed(1)}% vs 20D`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "BTC reclaiming short-term 20D trend before slower 200D confirmation."
					: dir === "bearish"
						? "BTC slipping below 20D support ahead of slower averages."
						: "BTC consolidating around its 20-day pivot.",
			asOf: data.markets.quotes.BTC?.lastTime ?? undefined,
		});
	}

	// 4. ETH/BTC 20D Rotation & Adjusted Dominance
	const ethDaily = data.markets.history?.["ETH-USD"]?.points ?? [];
	if (ethDaily.length >= 20 && btcDaily.length >= 20) {
		const btcByDay = new Map(
			btcDaily.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
		);
		const ethBtcSeries = ethDaily
			.map((p) => {
				const btcC = btcByDay.get(Math.floor((p.t ?? 0) / 86400));
				return btcC && btcC > 0 ? { c: p.c / btcC, t: p.t } : null;
			})
			.filter(Boolean) as Array<{ c: number; t?: number }>;
		const ethBtcMa20 = sma(ethBtcSeries, 20);
		const latestRatio = ethBtcSeries[ethBtcSeries.length - 1]?.c ?? null;
		if (latestRatio != null && ethBtcMa20 != null) {
			const dist20 = distancePct(latestRatio, ethBtcMa20) ?? 0;
			const rawDom = data.markets.cryptoGlobal?.btcDominance ?? null;
			const totalMcap = data.markets.cryptoGlobal?.totalMarketCapUsd ?? null;
			const stableSupply = flows?.totalStablecoinSupplyUsd ?? null;
			const adjDom =
				rawDom != null &&
				totalMcap != null &&
				stableSupply != null &&
				totalMcap > stableSupply
					? (rawDom * totalMcap) / (totalMcap - stableSupply)
					: null;
			const domAdj =
				adjDom == null
					? 0
					: adjDom >= DEFAULT_THRESHOLDS.crypto.altcoinAdjustedBtcDominanceMax
						? -10
						: adjDom < DEFAULT_THRESHOLDS.crypto.altcoinBtcDominanceMax
							? 5
							: 0;
			const score = Math.round(
				Math.min(90, Math.max(10, linearRamp(dist20, -3, 20, 3, 80) + domAdj)),
			);
			const dir = directionOf(score);
			signals.push({
				key: "eth_btc_20d",
				label: "ETH/BTC & Risk Appetite (20D)",
				valueStr: `${dist20 >= 0 ? "+" : ""}${dist20.toFixed(1)}% vs 20D`,
				score,
				direction: dir,
				note:
					dir === "bullish"
						? "ETH/BTC outperforming 20D average signals early crypto risk appetite."
						: dir === "bearish"
							? "ETH/BTC lagging below 20D trend with capital rotating back to BTC."
							: "ETH/BTC risk-beta rotation is neutral.",
			});
		}
	}

	return classifyLeadingPulse(coreState, "Crypto", signals);
}
