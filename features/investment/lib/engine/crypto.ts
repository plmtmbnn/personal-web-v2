import type {
	InvestmentCompassData,
	MarketRegimeScore,
	RegimeFactor,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import { determineState } from "./states";
import {
	distancePct,
	getHalvingCyclePhase,
	linearRamp,
	maSlopePct,
	sma,
} from "../indicators";

export function scoreCrypto(
	data: InvestmentCompassData,
	thresholds: InvestmentThresholds,
	globalRegime: MarketRegimeScore,
): MarketRegimeScore {
	const factors: RegimeFactor[] = [];
	const contextFlags: string[] = [];

	const asOf = new Date(data.fetchedAt);
	const halving = getHalvingCyclePhase(asOf);

	// Fixed orthogonal 100-point budget (halving, F&G, and seasonality are 0%-weight context)
	const wBtcTrend = 30;
	const wStablecoins = 20;
	const wDerivatives = 15;
	const wMvrv = 15;
	const wMacro = 20;

	const btcQuote = data.markets.quotes.BTC;
	const btcPrice = btcQuote?.last ?? null;
	const btcDaily = data.markets.history?.["BTC-USD"]?.points ?? [];
	const hysteresis = thresholds.technical?.cryptoMaHysteresisPct ?? 3.0;

	// 1. BTC Structural Trend (200D MA w/ +/-3% hysteresis + 50D MA & Slope) - Weight 30
	const ma200 = sma(btcDaily, 200);
	const ma50 = sma(btcDaily, 50);
	const slope50 = maSlopePct(btcDaily, 50, 10);
	const dist200 =
		btcPrice != null && ma200 != null ? distancePct(btcPrice, ma200) : null;

	if (btcPrice != null && ma200 != null && dist200 != null) {
		const dist50 =
			ma50 != null ? (distancePct(btcPrice, ma50) ?? dist200) : dist200;
		const s200 = linearRamp(dist200, -8.0, 15, 10.0, 85);
		const s50 = linearRamp(dist50, -5.0, 15, 6.0, 85);
		const slopeAdj =
			slope50 != null ? (slope50 > 0 ? 5 : slope50 < 0 ? -5 : 0) : 0;
		const score = Math.round(
			Math.min(90, Math.max(10, s200 * 0.7 + s50 * 0.3 + slopeAdj)),
		);
		const dir: "bullish" | "bearish" | "neutral" =
			dist200 >= hysteresis
				? "bullish"
				: dist200 <= -hysteresis
					? "bearish"
					: "neutral";

		factors.push({
			key: "btc_trend",
			label: "Bitcoin Structural Trend",
			valueStr: `$${Math.round(btcPrice).toLocaleString("en-US")} (${dist200 >= 0 ? "+" : ""}${dist200.toFixed(1)}% vs 200D)`,
			score,
			weight: wBtcTrend,
			direction: dir,
			note:
				dir === "bullish"
					? `BTC holds above 200D MA ($${Math.round(ma200).toLocaleString("en-US")}) with supportive intermediate trend.`
					: dir === "bearish"
						? `BTC trades below 200D MA ($${Math.round(ma200).toLocaleString("en-US")}) beyond -${hysteresis}% buffer.`
						: `BTC consolidating within ±${hysteresis}% of the 200D MA ($${Math.round(ma200).toLocaleString("en-US")}).`,
			asOf: btcQuote?.lastTime ?? undefined,
		});
	}

	// 2. Stablecoin 30D Net Issuance - Weight 20
	const flows = data.markets.cryptoFlows;
	if (flows?.stablecoin30dChangePct != null) {
		const change = flows.stablecoin30dChangePct;
		const score = Math.round(
			linearRamp(
				change,
				thresholds.crypto.stablecoinContractionPct,
				15,
				thresholds.crypto.stablecoinExpansionPct,
				85,
			),
		);
		const dir: "bullish" | "bearish" | "neutral" =
			score >= 60 ? "bullish" : score <= 40 ? "bearish" : "neutral";
		const supplyUsd = flows.totalStablecoinSupplyUsd ?? 0;
		const supplyStr =
			supplyUsd >= 1e12
				? `$${(supplyUsd / 1e12).toFixed(2)}T`
				: `$${(supplyUsd / 1e9).toFixed(1)}B`;

		factors.push({
			key: "stablecoin_supply",
			label: "Stablecoin 30-Day Liquidity Flow",
			valueStr: `${change >= 0 ? "+" : ""}${change.toFixed(2)}% (${supplyStr})`,
			score,
			weight: wStablecoins,
			direction: dir,
			note:
				change > 0
					? `Net fiat liquidity entering crypto (${supplyStr} circulating supply).`
					: "Stablecoin redemptions drain spot buying power.",
		});
	}

	// 3. Derivatives Positioning (7D Avg Funding + 14D OI Change) - Weight 15
	const funding =
		flows?.btcFundingRate7dAvg8hPct ?? flows?.btcFundingRate8hPct ?? null;
	const oiUsd = flows?.btcOpenInterestUsd ?? null;
	const oiDelta14d = flows?.btcOi14dChangePct ?? null;

	if (funding != null) {
		const btcAbove200 = dist200 != null && dist200 >= 0;
		let score = 75;
		let dir: "bullish" | "bearish" | "neutral" = "bullish";
		let note = "Neutral perpetual leverage; spot demand leads price action.";

		if (funding >= thresholds.crypto.fundingOverheated) {
			score = oiDelta14d != null && oiDelta14d > 15 ? 20 : 30;
			dir = "bearish";
			note =
				"Elevated 7D average funding warns of crowded leveraged longs and liquidation flush risk.";
		} else if (funding <= thresholds.crypto.fundingHeavilyNegative) {
			if (btcAbove200) {
				score = 75;
				dir = "bullish";
				note =
					"Negative funding above 200D MA creates asymmetric short-squeeze fuel.";
			} else {
				score = 40;
				dir = "neutral";
				note =
					"Negative funding below 200D MA reflects heavy short crowding and high volatility.";
			}
		} else if (oiDelta14d != null && oiDelta14d > 25) {
			score = 62;
			dir = "bullish";
			note =
				"Funding remains orderly, though 14D open interest expansion warrants tighter trailing stops.";
		}

		const oiPart =
			oiUsd != null && oiUsd > 0
				? ` ($${(oiUsd / 1e9).toFixed(2)}B OI${oiDelta14d != null ? ` ${oiDelta14d >= 0 ? "+" : ""}${oiDelta14d.toFixed(1)}%` : ""})`
				: "";

		factors.push({
			key: "btc_derivatives",
			label: "BTC 7D Avg Funding & OI",
			valueStr: `${funding >= 0 ? "+" : ""}${funding.toFixed(3)}%${oiPart}`,
			score,
			weight: wDerivatives,
			direction: dir,
			note,
		});
	}

	// 4. On-Chain Valuation (MVRV Ratio w/ Observation-Aligned Realized Price) - Weight 15
	const mvrvInput =
		data.markets.cryptoOnChain?.mvrvRatio ??
		data.markets.cryptoOnChain?.mvrvZScore;
	const mvrvVal =
		mvrvInput != null && Number.isFinite(mvrvInput) && mvrvInput > 0
			? mvrvInput
			: null;

	let mvrvSpotRef = btcPrice;
	const mvrvAsOf = data.markets.cryptoOnChain?.asOf;
	if (mvrvAsOf && btcDaily.length > 0) {
		const targetMs = Date.parse(mvrvAsOf);
		if (Number.isFinite(targetMs)) {
			let bestPt = btcDaily[btcDaily.length - 1];
			let bestDiff = Infinity;
			for (const pt of btcDaily) {
				if (pt.t == null) continue;
				const ptMs = pt.t < 1e11 ? pt.t * 1000 : pt.t;
				const diff = Math.abs(ptMs - targetMs);
				if (diff < bestDiff) {
					bestDiff = diff;
					bestPt = pt;
				}
			}
			if (bestDiff <= 7 * 86_400_000 && bestPt.c > 0) {
				mvrvSpotRef = bestPt.c;
			}
		}
	}

	const impliedRealizedPrice =
		mvrvSpotRef != null && mvrvVal != null && mvrvVal > 0
			? mvrvSpotRef / mvrvVal
			: null;

	if (mvrvVal != null) {
		const score = Math.round(
			linearRamp(
				mvrvVal,
				thresholds.crypto.mvrv.accumulation,
				90,
				thresholds.crypto.mvrv.overheat,
				15,
			),
		);
		const dir: "bullish" | "bearish" | "neutral" =
			mvrvVal <= thresholds.crypto.mvrv.accumulation
				? "bullish"
				: mvrvVal >= thresholds.crypto.mvrv.overheat
					? "bearish"
					: mvrvVal >= thresholds.crypto.mvrv.fairValueMax
						? "neutral"
						: "bullish";

		let note =
			mvrvVal <= thresholds.crypto.mvrv.accumulation
				? `Deep value floor (MVRV <= ${thresholds.crypto.mvrv.accumulation.toFixed(1)}). Spot price near realized cost basis.`
				: mvrvVal >= thresholds.crypto.mvrv.overheat
					? `Overheated cycle multiple (MVRV >= ${thresholds.crypto.mvrv.overheat.toFixed(1)}). Historical distribution band.`
					: mvrvVal >= thresholds.crypto.mvrv.fairValueMax
						? `Elevated MVRV (${mvrvVal.toFixed(2)}) approaching upper distribution band.`
						: "Healthy on-chain valuation relative to realized holder cost basis.";

		if (impliedRealizedPrice != null) {
			const floorPrice = Math.round(
				impliedRealizedPrice * thresholds.crypto.mvrv.accumulation,
			).toLocaleString("en-US");
			const overheatPrice = Math.round(
				impliedRealizedPrice * thresholds.crypto.mvrv.overheat,
			).toLocaleString("en-US");
			note += ` Implied bands: 1.0x Floor $${floorPrice}, ${thresholds.crypto.mvrv.overheat.toFixed(1)}x Overheat $${overheatPrice}.`;
		}

		factors.push({
			key: "crypto_mvrv",
			label: "Bitcoin MVRV Valuation Ratio",
			valueStr: mvrvVal.toFixed(2),
			score,
			weight: wMvrv,
			direction: dir,
			note,
			asOf: mvrvAsOf,
		});
	}

	// 5. Global Macro Liquidity Carry-In - Weight 20
	if (globalRegime.state !== "insufficient") {
		factors.push({
			key: "crypto_macro_carry",
			label: "Global Macro Liquidity Carry-In",
			valueStr: `${globalRegime.score}/100`,
			score: globalRegime.score,
			weight: wMacro,
			direction:
				globalRegime.score >= 60
					? "bullish"
					: globalRegime.score <= 40
						? "bearish"
						: "neutral",
			note: "Global dollar liquidity dictates institutional appetite for high-beta crypto.",
		});
	}

	// Context Checks (0% Score Weight)
	contextFlags.push(
		`Halving Month +${halving.monthsElapsed}: ${halving.phase}`,
	);

	const cryptoFngStr = data.sentiment.crypto?.data?.[0]?.value;
	if (cryptoFngStr) {
		const fngNum = parseInt(cryptoFngStr, 10);
		if (!Number.isNaN(fngNum)) {
			contextFlags.push(`Crypto Fear & Greed: ${fngNum}/100 (Context only)`);
		}
	}

	const rawBtcDom = data.markets.cryptoGlobal?.btcDominance ?? null;
	const totalMcap = data.markets.cryptoGlobal?.totalMarketCapUsd ?? null;
	const stableSupply = flows?.totalStablecoinSupplyUsd ?? null;
	const adjBtcDom =
		rawBtcDom != null &&
		totalMcap != null &&
		stableSupply != null &&
		totalMcap > stableSupply
			? (rawBtcDom * totalMcap) / (totalMcap - stableSupply)
			: null;

	if (adjBtcDom != null) {
		contextFlags.push(
			adjBtcDom >= thresholds.crypto.altcoinAdjustedBtcDominanceMax
				? `Adj BTC.D ${adjBtcDom.toFixed(1)}% (> ${thresholds.crypto.altcoinAdjustedBtcDominanceMax}%): Altcoins Locked`
				: `Adj BTC.D ${adjBtcDom.toFixed(1)}%: Alt-Rotation Eligible`,
		);
	} else if (rawBtcDom != null) {
		contextFlags.push(
			rawBtcDom >= thresholds.crypto.altcoinBtcDominanceMax
				? `High BTC Dominance (${rawBtcDom.toFixed(1)}%): Altcoins Suppressed`
				: `Softening BTC Dominance (${rawBtcDom.toFixed(1)}%): Alt-Rotation Watch`,
		);
	}

	const ethQuote = data.markets.quotes.ETH;
	const ethDaily = data.markets.history?.["ETH-USD"]?.points ?? [];
	if (ethDaily.length >= 50 && btcDaily.length >= 50) {
		const btcByTime = new Map(
			btcDaily.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
		);
		const ethBtcSeries = ethDaily
			.map((p) => {
				const btcC = btcByTime.get(Math.floor((p.t ?? 0) / 86400));
				return btcC && btcC > 0 ? { c: p.c / btcC, t: p.t } : null;
			})
			.filter(Boolean) as Array<{ c: number; t?: number }>;
		const ethBtcMa50 = sma(ethBtcSeries, 50);
		const latestRatio = ethBtcSeries[ethBtcSeries.length - 1]?.c ?? null;
		if (latestRatio != null && ethBtcMa50 != null) {
			contextFlags.push(
				`ETH/BTC ${latestRatio.toFixed(4)} (${latestRatio >= ethBtcMa50 ? "> 50D MA: Alts Rotating" : "< 50D MA: BTC Leading"})`,
			);
		}
	} else if (btcPrice != null && btcPrice > 0 && ethQuote?.last != null) {
		contextFlags.push(`ETH/BTC: ${(ethQuote.last / btcPrice).toFixed(4)}`);
	}

	// Compute Weighted Composite
	const totalWeight = 100;
	const availableWeight = factors.reduce((sum, f) => sum + f.weight, 0);
	const carryWeight =
		factors.find((factor) => factor.key === "crypto_macro_carry")?.weight ?? 0;
	const coverage =
		(availableWeight - carryWeight * (1 - globalRegime.coverage)) / totalWeight;

	const compositeScore =
		availableWeight > 0
			? Math.round(
					factors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						availableWeight,
				)
			: 50;

	const { state, tone } = determineState(compositeScore, coverage, thresholds);

	let headline = "Crypto markets consolidating";
	let diagnosis =
		"BTC range-bound. Spot accumulation allowed near confirmed support with zero leverage.";

	if (state === "risk_on") {
		headline = "Crypto expansion regime";
		diagnosis =
			"BTC trending above 200D MA with expanding stablecoin liquidity and supportive macro tide.";
	} else if (state === "defensive") {
		headline = "Crypto risk-off regime";
		diagnosis =
			"BTC below key trend baselines or liquidity contracting. Hold USDC/USDT and pause altcoins.";
	} else if (state === "stress") {
		headline = "Crypto deleveraging stress";
		diagnosis =
			"Structural trend breakdown and macro tightening. Preserve capital in stablecoins or cash.";
	}

	let asymmetryZone: MarketRegimeScore["asymmetryZone"] = null;
	if (mvrvVal != null && mvrvVal <= thresholds.crypto.mvrv.accumulation) {
		const floorNote =
			impliedRealizedPrice != null
				? ` (Implied Realized Floor ~$${Math.round(impliedRealizedPrice).toLocaleString("en-US")})`
				: "";
		asymmetryZone = {
			type: "accumulation",
			title: "Bitcoin MVRV: Accumulation Zone Active",
			description: `Bitcoin is at a historic valuation floor (MVRV <= ${thresholds.crypto.mvrv.accumulation.toFixed(1)})${floorNote} based on the observed realized cost basis. Valuation context only, not a swing entry trigger.`,
		};
	} else if (mvrvVal != null && mvrvVal >= thresholds.crypto.mvrv.overheat) {
		const overheatNote =
			impliedRealizedPrice != null
				? ` (Overheat Band ~$${Math.round(impliedRealizedPrice * thresholds.crypto.mvrv.overheat).toLocaleString("en-US")})`
				: "";
		asymmetryZone = {
			type: "distribution",
			title: "Cycle Distribution Alert: Overheat Warning",
			description: `On-chain valuation is stretched into upper cycle bands${overheatNote} based on MVRV. Trim extended spot exposure separately from trading gates.`,
		};
	}

	// Dual-Axis: Trend Gate vs MVRV Valuation Band
	const trendFactorKeys = [
		"btc_trend",
		"stablecoin_supply",
		"btc_derivatives",
		"crypto_macro_carry",
	];
	const valuationFactorKeys = ["crypto_mvrv"];

	const trendFactors = factors.filter((f) => trendFactorKeys.includes(f.key));
	const valuationFactors = factors.filter((f) =>
		valuationFactorKeys.includes(f.key),
	);

	const trendWeight = trendFactors.reduce((sum, f) => sum + f.weight, 0);
	const trendScore =
		trendWeight > 0
			? Math.round(
					trendFactors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						trendWeight,
				)
			: compositeScore;

	const valWeight = valuationFactors.reduce((sum, f) => sum + f.weight, 0);
	const valuationScore =
		valWeight > 0
			? Math.round(
					valuationFactors.reduce((sum, f) => sum + f.score * f.weight, 0) /
						valWeight,
				)
			: 50;

	const { state: trendState } = determineState(
		trendScore,
		coverage,
		thresholds,
	);
	const valuationState: "accumulation" | "fair" | "distribution" | "neutral" =
		mvrvVal != null && mvrvVal <= thresholds.crypto.mvrv.accumulation
			? "accumulation"
			: mvrvVal != null && mvrvVal >= thresholds.crypto.mvrv.overheat
				? "distribution"
				: mvrvVal != null &&
						thresholds.crypto.mvrv.fairValueMax &&
						mvrvVal < thresholds.crypto.mvrv.fairValueMax
					? "fair"
					: "neutral";

	const causalSummary =
		globalRegime.state === "stress"
			? "Global liquidity stress locks all new crypto swings and altcoins."
			: globalRegime.state === "defensive"
				? "Tight global liquidity caps BTC swing risk at selective and limits altcoin beta."
				: globalRegime.state === "risk_on"
					? "Expanding global liquidity tailwinds support BTC trend continuation and spot inflows."
					: "Neutral global liquidity leaves crypto driven by stablecoin issuance and derivatives positioning.";

	return {
		id: "crypto",
		title: "Crypto Market Regime",
		marketName: "Digital Assets (BTC & Majors)",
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
			valuationAvailable: mvrvVal != null,
			valuationLabel: "MVRV band",
		},
	};
}
