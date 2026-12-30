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

	// 4. 5D VIX Shock Velocity (replaces duplicated HY 20D & NFCI 4W level factors)
	const vixPts = data.markets.history?.["^VIX"]?.points ?? [];
	const vixQuote = data.markets.quotes.VIX?.last ?? null;
	if (vixQuote != null && vixPts.length >= 20) {
		const vixMa20 = sma(vixPts, 20);
		if (vixMa20 != null && vixMa20 > 0) {
			const ratio = vixQuote / vixMa20;
			const score = Math.round(linearRamp(ratio, 0.85, 85, 1.35, 15));
			const dir = directionOf(score);
			signals.push({
				key: "vix_velocity_5d",
				label: "VIX vs 20D Average",
				valueStr: `${ratio.toFixed(2)}x (${vixQuote.toFixed(1)})`,
				score,
				direction: dir,
				note:
					dir === "bullish"
						? "Volatility compressing below its 20-day mean signals calming equity risk."
						: dir === "bearish"
							? "Volatility expanding rapidly above its 20-day average warns of forced de-risking."
							: "Volatility velocity sits near its 20-day baseline.",
				asOf: data.markets.quotes.VIX?.lastTime ?? undefined,
			});
		}
	}

	// 5. 5D DXY Impulse & Optional Polymarket Rate Divergence
	const dxyPts = data.markets.history?.["DX-Y.NYB"]?.points ?? [];
	if (dxyPts.length >= 6) {
		const roc5 = distancePct(dxyPts.at(-1)!.c, dxyPts[dxyPts.length - 6].c);
		if (roc5 != null) {
			const score = Math.round(linearRamp(roc5, -1.5, 85, 1.5, 15));
			const dir = directionOf(score);
			signals.push({
				key: "dxy_impulse_5d",
				label: "DXY 5D Impulse",
				valueStr: `${roc5 >= 0 ? "+" : ""}${roc5.toFixed(2)}%`,
				score,
				direction: dir,
				note:
					dir === "bullish"
						? "Dollar momentum is rolling over on a 5-day basis."
						: dir === "bearish"
							? "Short-term dollar bid is accelerating against EM and crypto."
							: "5-day dollar momentum is flat.",
				asOf: data.markets.quotes.DXY?.lastTime ?? undefined,
			});
		}
	}

	const poly = data.markets.polymarketFed;
	if (poly) {
		const score = Math.round(
			linearRamp(poly.cutProbPct - poly.hikeProbPct, -40, 20, 60, 80),
		);
		const dir = directionOf(score);
		signals.push({
			key: "polymarket_fed_odds",
			label: "Polymarket FOMC Cut Odds",
			valueStr: `${poly.cutProbPct.toFixed(0)}% cut / ${poly.holdProbPct.toFixed(0)}% hold`,
			score,
			direction: dir,
			note: `Market-implied odds for ${poly.meetingLabel} ($${(poly.volumeUsd / 1e6).toFixed(1)}M vol).`,
			asOf: poly.asOf,
		});
	}

	void options;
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

	// 2. Big-4 Banks Above 20D MA (live-quote stitched for session parity)
	const big4Ids = ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK"];
	const bankStates = big4Ids
		.map((id) => {
			const pts = data.markets.history?.[id]?.points ?? [];
			if (pts.length < 20) return null;
			const live = data.markets.quotes[id]?.last;
			const price =
				live != null && Number.isFinite(live) && live > 0
					? live
					: pts[pts.length - 1].c;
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

	// 4. Foreign Flow Acceleration (1D vs 5D daily avg, orthogonal to 5D level in ihsg.ts)
	const flows = data.markets.ihsgFlows;
	const net1d = flows?.netBuySell1dIdr ?? null;
	const net5d = flows?.netBuySell5dIdr ?? null;
	const avg5d = net5d != null ? net5d / 5 : null;
	const accel = net1d != null && avg5d != null ? net1d - avg5d : null;
	if (accel != null) {
		const score = Math.round(linearRamp(accel, -600e9, 15, 600e9, 85));
		const dir = directionOf(score);
		signals.push({
			key: "foreign_flow_accel",
			label: "Foreign Flow Acceleration",
			valueStr: `${fmtIdrCompact(accel)} vs 5D avg`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Latest foreign demand accelerated above its 5-session pace."
					: dir === "bearish"
						? "Latest foreign flow deteriorated below its 5-session average."
						: "Foreign flow pace is steady versus its 5-session average.",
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

	// 1. BTC.D 30D Velocity (orthogonal to static level and stablecoin 30D in crypto.ts)
	const btcdDelta = data.markets.btcDominance30dDeltaPp ?? null;
	if (btcdDelta != null) {
		const score = Math.round(linearRamp(btcdDelta, 2.0, 20, -2.0, 80));
		const dir = directionOf(score);
		signals.push({
			key: "btcd_30d_velocity",
			label: "BTC.D 30D Velocity",
			valueStr: `${btcdDelta >= 0 ? "+" : ""}${btcdDelta.toFixed(2)} pp`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Falling BTC dominance signals capital rotating out on the risk curve."
					: dir === "bearish"
						? "Rising BTC dominance shows defensive rotation back toward BTC."
						: "BTC dominance trajectory is flat over 30 days.",
		});
	}

	// 2. Cross-Venue Funding Spread / Basis Velocity (orthogonal to level in crypto.ts)
	const bench = data.markets.cryptoPerpBenchmarks?.btc ?? null;
	if (bench?.venueSpread8hPct != null || bench?.markOracleBasisPct != null) {
		const basis = bench.markOracleBasisPct ?? 0;
		const spread = bench.venueSpread8hPct ?? 0;
		const score = Math.round(
			Math.min(
				85,
				Math.max(
					15,
					linearRamp(basis, -0.15, 75, 0.35, 25) - (spread > 0.04 ? 10 : 0),
				),
			),
		);
		const dir = directionOf(score);
		signals.push({
			key: "perp_basis_dispersion",
			label: "3-Venue Perp Basis & Spread",
			valueStr: `${basis >= 0 ? "+" : ""}${basis.toFixed(3)}% basis${spread > 0 ? ` (${spread.toFixed(3)}% spr)` : ""}`,
			score,
			direction: dir,
			note:
				dir === "bullish"
					? "Discounted perp basis indicates low speculative froth."
					: dir === "bearish"
						? "Elevated mark-oracle basis and venue dispersion flag leverage froth."
						: "Cross-venue perp basis sits in normal equilibrium.",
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
