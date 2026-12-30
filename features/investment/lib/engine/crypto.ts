import type {
	CryptoTrendStackSummary,
	InvestmentCompassData,
	MarketRegimeScore,
	RegimeFactor,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import { determineState } from "./states";
import {
	distancePct,
	ema,
	getHalvingCyclePhase,
	linearRamp,
	maSlopePct,
	resolveAlignedRealizedPrice,
	sma,
} from "../indicators";

function classifyBtcTrendStack(
	btcPrice: number | null,
	btcDaily: Array<{ c: number }>,
	btcd30dDeltaPp: number | null | undefined,
	effectiveDom: number | null,
	domCeiling: number,
): CryptoTrendStackSummary | null {
	if (btcPrice == null || btcDaily.length < 50) return null;
	const ema21 = ema(btcDaily, 21);
	const sma50 = sma(btcDaily, 50);
	const sma200 = sma(btcDaily, 200);
	const slope200 = maSlopePct(btcDaily, 200, 20) ?? 0;

	let state: CryptoTrendStackSummary["state"] = "range";
	let label = "Range / chop";

	if (ema21 != null && sma50 != null && sma200 != null) {
		if (btcPrice > ema21 && ema21 > sma50 && sma50 > sma200 && slope200 >= 0) {
			state = "strong_uptrend";
			label = "Strong uptrend";
		} else if (btcPrice > sma200 && btcPrice <= ema21) {
			state = "weakening_uptrend";
			label = "Weakening uptrend";
		} else if (btcPrice <= sma200 && btcPrice > ema21 && btcPrice >= sma50) {
			state = "recovery_attempt";
			label = "Recovery attempt";
		} else if (btcPrice < ema21 && ema21 < sma50 && sma50 < sma200) {
			state = "confirmed_downtrend";
			label = "Confirmed downtrend";
		} else if (btcPrice < sma200) {
			state = "weakening_downtrend";
			label = "Weakening downtrend";
		}
	} else if (sma50 != null) {
		state = btcPrice > sma50 ? "weakening_uptrend" : "weakening_downtrend";
		label = btcPrice > sma50 ? "Above 50D" : "Below 50D";
	}

	const isUptrend = state === "strong_uptrend" || state === "weakening_uptrend";
	const isDowntrend =
		state === "confirmed_downtrend" || state === "weakening_downtrend";
	let btcdMatrixLabel = "Neutral BTC.D";
	let altcoinGateBias: CryptoTrendStackSummary["altcoinGateBias"] =
		effectiveDom != null && effectiveDom <= domCeiling ? "selective" : "closed";

	if (
		isUptrend &&
		btcd30dDeltaPp != null &&
		btcd30dDeltaPp <= -0.75 &&
		effectiveDom != null &&
		effectiveDom <= domCeiling
	) {
		btcdMatrixLabel = "Altcoin rotation open";
		altcoinGateBias = "open";
	} else if (isUptrend && btcd30dDeltaPp != null && btcd30dDeltaPp >= 1.0) {
		btcdMatrixLabel = "BTC-led advance";
		altcoinGateBias = "selective";
	} else if (isDowntrend && btcd30dDeltaPp != null && btcd30dDeltaPp >= 0.5) {
		btcdMatrixLabel = "Defensive flight to BTC";
		altcoinGateBias = "closed";
	} else if (isDowntrend && btcd30dDeltaPp != null && btcd30dDeltaPp <= -0.5) {
		btcdMatrixLabel = "Broad crypto liquidation";
		altcoinGateBias = "closed";
	}

	// 1Y rolling 30D realized-vol tertiles (when >= 180 bars exist)
	let volTertile: CryptoTrendStackSummary["volTertile"] = null;
	if (btcDaily.length >= 180) {
		const vols: number[] = [];
		for (let end = 31; end <= btcDaily.length; end += 7) {
			const slice = btcDaily.slice(end - 31, end);
			const rets: number[] = [];
			for (let j = 1; j < slice.length; j++) {
				if (slice[j - 1].c > 0 && slice[j].c > 0) {
					rets.push(Math.log(slice[j].c / slice[j - 1].c));
				}
			}
			if (rets.length >= 20) {
				const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
				const sd = Math.sqrt(
					rets.reduce((s, r) => s + (r - mean) ** 2, 0) / (rets.length - 1),
				);
				vols.push(sd * Math.sqrt(365) * 100);
			}
		}
		if (vols.length >= 12) {
			const current = vols[vols.length - 1];
			const sorted = [...vols].sort((a, b) => a - b);
			const p33 = sorted[Math.floor(sorted.length / 3)];
			const p67 = sorted[Math.floor((sorted.length * 2) / 3)];
			volTertile = current <= p33 ? "low" : current >= p67 ? "high" : "normal";
		}
	}

	return { state, label, btcdMatrixLabel, altcoinGateBias, volTertile };
}

export function scoreCrypto(
	data: InvestmentCompassData,
	thresholds: InvestmentThresholds,
	globalRegime: MarketRegimeScore,
	priorState?: MarketRegimeScore["state"],
): MarketRegimeScore {
	const factors: RegimeFactor[] = [];
	const contextFlags: string[] = [];

	const asOf = new Date(data.fetchedAt);
	const halving = getHalvingCyclePhase(asOf);

	// Fixed orthogonal 100-point trend/liquidity budget (MVRV, halving, F&G, seasonality are 0%-weight context)
	const wBtcTrend = 35;
	const wStablecoins = 25;
	const wDerivatives = 20;
	const wMvrv = 0;
	const wMacro = 20;

	const btcQuote = data.markets.quotes.BTC;
	const btcPrice = btcQuote?.last ?? null;
	const btcDaily = data.markets.history?.["BTC-USD"]?.points ?? [];
	const hysteresis = thresholds.technical?.cryptoMaHysteresisPct ?? 3.0;

	// 1. BTC Structural Trend (200D MA w/ +/-3% hysteresis + 50D MA & Slope) - Weight 35
	const ma200 = sma(btcDaily, 200);
	const ma50 = sma(btcDaily, 50);
	const slope50 = maSlopePct(btcDaily, 50, 10);
	const dist200 =
		btcPrice != null && ma200 != null ? distancePct(btcPrice, ma200) : null;

	if (btcPrice != null && ma200 != null && dist200 != null) {
		const dist50 =
			ma50 != null ? (distancePct(btcPrice, ma50) ?? dist200) : dist200;
		const s200 =
			Math.abs(dist200) < hysteresis
				? 50
				: linearRamp(dist200, -8.0, 15, 10.0, 85);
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
					? "BTC holds above its 200-day average with steady intermediate momentum."
					: dir === "bearish"
						? "BTC trades below its 200-day average past the buffer zone, keeping trend risk tilted lower."
						: "BTC sits inside the buffer band around its 200-day average without a clean break.",
			asOf: btcQuote?.lastTime ?? undefined,
		});
	}

	// 2. Stablecoin 30D Net Issuance - Weight 25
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
					? "Net stablecoin issuance is bringing fresh fiat liquidity onto crypto rails."
					: "Stablecoin redemptions are draining spot buying power from crypto markets.",
		});
	}

	// 3. Derivatives Positioning (3-venue Hyperliquid/Binance/Bybit median funding APR + basis, OKX fallback) - Weight 20
	const bench = data.markets.cryptoPerpBenchmarks?.btc ?? null;
	const usedSinglePrintFallback =
		bench?.medianFunding8hPct == null &&
		flows?.btcFundingRate7dAvg8hPct == null &&
		flows?.btcFundingRate8hPct != null;
	const funding =
		bench?.medianFunding8hPct ??
		flows?.btcFundingRate7dAvg8hPct ??
		flows?.btcFundingRate8hPct ??
		null;
	const oiUsd = bench?.hlOpenInterestUsd ?? flows?.btcOpenInterestUsd ?? null;
	const oiDelta14d = flows?.btcOi14dChangePct ?? null;
	const basisPct = bench?.markOracleBasisPct ?? null;

	if (funding != null) {
		const btcAbove200 = dist200 != null && dist200 >= 0;
		let score = thresholds.crypto.fundingNeutralScore;
		let dir: "bullish" | "bearish" | "neutral" = "neutral";
		let note =
			bench && bench.venuesReporting >= 2
				? `Balanced 3-venue perpetual leverage (${bench.venuesReporting} venues); spot demand leads price action.`
				: "Neutral perpetual leverage; spot demand leads price action.";

		if (
			funding >= thresholds.crypto.fundingOverheated ||
			(basisPct != null && basisPct >= 0.5)
		) {
			score =
				(oiDelta14d != null && oiDelta14d > 15) ||
				(basisPct != null && basisPct >= 0.5)
					? 20
					: 30;
			dir = "bearish";
			note =
				basisPct != null && basisPct >= 0.5
					? `Overheated mark-oracle basis (+${basisPct.toFixed(2)}%) warns of crowded leveraged longs.`
					: "Elevated funding APR warns of crowded leveraged longs and liquidation flush risk.";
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
			score = 48;
			dir = "neutral";
			note =
				"Funding remains orderly, though rapid 14D open interest expansion warrants tighter trailing stops.";
		}

		if (usedSinglePrintFallback) {
			score = Math.max(10, score - 5);
			note += " Single-print fallback used (multi-venue average unavailable).";
		}

		const aprStr =
			bench?.medianFundingAprPct != null
				? ` (${bench.medianFundingAprPct >= 0 ? "+" : ""}${bench.medianFundingAprPct.toFixed(1)}% APR)`
				: "";
		const oiPart =
			oiUsd != null && oiUsd > 0
				? ` ($${(oiUsd / 1e9).toFixed(2)}B OI${oiDelta14d != null ? ` ${oiDelta14d >= 0 ? "+" : ""}${oiDelta14d.toFixed(1)}%` : ""})`
				: "";

		factors.push({
			key: "btc_derivatives",
			label:
				bench && bench.venuesReporting >= 2
					? "BTC 3-Venue Funding & Basis"
					: usedSinglePrintFallback
						? "BTC Spot Funding & OI (Fallback)"
						: "BTC 7D Avg Funding & OI",
			valueStr: `${funding >= 0 ? "+" : ""}${funding.toFixed(3)}%${aprStr}${oiPart}`,
			score,
			weight: wDerivatives,
			direction: dir,
			note,
		});
	}

	// 4. On-Chain Valuation (MVRV Ratio w/ Observation-Aligned Realized Price) - Weight 0 (Context)
	const mvrvInput =
		data.markets.cryptoOnChain?.mvrvRatio ??
		data.markets.cryptoOnChain?.mvrvZScore;
	const mvrvVal =
		mvrvInput != null && Number.isFinite(mvrvInput) && mvrvInput > 0
			? mvrvInput
			: null;

	const mvrvAsOf = data.markets.cryptoOnChain?.asOf;
	const impliedRealizedPrice = resolveAlignedRealizedPrice(
		btcPrice,
		btcDaily,
		mvrvVal,
		mvrvAsOf,
	);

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
	const cgTime = data.markets.cryptoGlobal?.retrievedAt
		? Date.parse(data.markets.cryptoGlobal.retrievedAt)
		: NaN;
	const flTime = flows?.stablecoinRetrievedAt
		? Date.parse(flows.stablecoinRetrievedAt)
		: NaN;
	const ttlAligned =
		!Number.isFinite(cgTime) ||
		!Number.isFinite(flTime) ||
		Math.abs(cgTime - flTime) <= 6 * 3_600_000;
	const adjBtcDom =
		ttlAligned &&
		rawBtcDom != null &&
		totalMcap != null &&
		stableSupply != null &&
		totalMcap > stableSupply * 2
			? (rawBtcDom * totalMcap) / (totalMcap - stableSupply)
			: null;
	const btcdCeiling =
		adjBtcDom != null
			? thresholds.crypto.altcoinAdjustedBtcDominanceMax
			: thresholds.crypto.altcoinBtcDominanceMax;
	const cryptoTrendStack = classifyBtcTrendStack(
		btcPrice,
		btcDaily,
		data.markets.btcDominance30dDeltaPp,
		adjBtcDom ?? rawBtcDom,
		btcdCeiling,
	);
	if (cryptoTrendStack) {
		contextFlags.push(
			`BTC Stack: ${cryptoTrendStack.label} (${cryptoTrendStack.btcdMatrixLabel})`,
		);
		if (cryptoTrendStack.volTertile) {
			contextFlags.push(`1Y BTC Vol Tertile: ${cryptoTrendStack.volTertile}`);
		}
	}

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

	const { state, tone } = determineState(
		compositeScore,
		coverage,
		thresholds,
		priorState,
	);
	const rawState = determineState(compositeScore, coverage, thresholds).state;

	const CRYPTO_DRIVER_NAMES: Record<
		string,
		{ bullish: string; bearish: string }
	> = {
		btc_trend: {
			bullish: "BTC holding its primary uptrend",
			bearish: "BTC trading below its 200-day trend",
		},
		stablecoin_supply: {
			bullish: "fresh stablecoin inflows",
			bearish: "stablecoin redemptions",
		},
		btc_derivatives: {
			bullish: "short-squeeze positioning",
			bearish: "crowded leveraged longs",
		},
		crypto_macro_carry: {
			bullish: "expanding global liquidity",
			bearish: "tight global liquidity",
		},
	};
	const cryptoBull = factors
		.filter((f) => f.direction === "bullish")
		.sort((a, b) => b.score * b.weight - a.score * a.weight)
		.slice(0, 2)
		.map((f) => CRYPTO_DRIVER_NAMES[f.key]?.bullish ?? f.label.toLowerCase());
	const cryptoBear = factors
		.filter((f) => f.direction === "bearish")
		.sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight)
		.slice(0, 2)
		.map((f) => CRYPTO_DRIVER_NAMES[f.key]?.bearish ?? f.label.toLowerCase());
	const joinCrypto = (items: string[]) =>
		items.length === 2 ? `${items[0]} and ${items[1]}` : (items[0] ?? "");
	const capCrypto = (text: string) =>
		text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

	let headline = "Crypto is consolidating";
	let diagnosis =
		cryptoBull.length > 0 && cryptoBear.length > 0
			? `${capCrypto(joinCrypto(cryptoBull))} offset ${joinCrypto(cryptoBear)}, keeping price action choppy and range-bound.`
			: "Trend, stablecoin flows, and derivatives are pulling apart, leaving momentum muted.";

	if (state === "risk_on") {
		headline = "Crypto is in expansion";
		diagnosis =
			cryptoBull.length > 0
				? `${capCrypto(joinCrypto(cryptoBull))}${cryptoBear.length > 0 ? ` outweigh ${cryptoBear[0]}` : " align together"}, supporting sustained spot demand.`
				: "BTC holds above its long-term average with growing stablecoin liquidity and macro support.";
	} else if (state === "defensive") {
		headline = "Crypto is risk-off";
		diagnosis =
			cryptoBear.length > 0
				? `${capCrypto(joinCrypto(cryptoBear))} leave bounces vulnerable to fading and keep upside follow-through weak.`
				: "Trend weakness or contracting liquidity keeps risk tilted to the downside.";
	} else if (state === "stress") {
		headline = "Crypto is deleveraging";
		diagnosis =
			cryptoBear.length > 0
				? `${capCrypto(joinCrypto(cryptoBear))} signal broad forced selling and thinning spot bids.`
				: "Trend breakdown and tightening global liquidity point to heavy deleveraging.";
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

	const valuationScore = valuationFactors[0]?.score ?? 50;

	const { state: trendState } = determineState(
		trendScore,
		coverage,
		thresholds,
		priorState,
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
			? "Global liquidity stress weighs heavily on high-beta crypto even when on-chain metrics stabilize."
			: globalRegime.state === "defensive"
				? "Tight global liquidity puts a drag on BTC breakouts and leaves altcoins vulnerable."
				: globalRegime.state === "risk_on"
					? "Expanding global liquidity supports spot BTC inflows and broader trend continuation."
					: "Neutral dollar liquidity leaves crypto driven by stablecoin flows and perpetual positioning.";

	return {
		id: "crypto",
		title: "Crypto Market Regime",
		marketName: "Digital Assets (BTC & Majors)",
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
		cryptoTrendStack,
		transmissionChain: [
			"Stablecoin flows & global liquidity",
			cryptoTrendStack
				? `BTC stack (${cryptoTrendStack.label.toLowerCase()})`
				: "BTC 200D trend",
			cryptoTrendStack
				? cryptoTrendStack.btcdMatrixLabel
				: "BTC vs altcoin gate",
		],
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
