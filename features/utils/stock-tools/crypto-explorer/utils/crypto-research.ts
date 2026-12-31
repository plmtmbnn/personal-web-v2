import type {
	CryptoCompassCondition,
	CryptoDailyBar,
	CryptoDevelopingCandidate,
	CryptoPerpSnapshot,
	CryptoPillarScores,
	CryptoPlaybookType,
	CryptoReplayOutcome,
	CryptoReplaySummary,
	CryptoResearch,
	CryptoSetupState,
	CryptoSwingCandidate,
	CryptoTokenomicsMeta,
} from "../types";
import {
	CRYPTO_SPOT_FEES,
	MIN_CRYPTO_NET_RR,
	netCryptoTradeRisk,
} from "./crypto-risk";
import { roundCryptoPrice } from "./formatters";

export const CRYPTO_RESEARCH_VERSION = "crypto-dual-v2";
export const LEVERAGE_TRAP_FUNDING_8H_PCT = 0.045;
export const LEVERAGE_TRAP_TAKER_BUY_MAX_PCT = 49.0;
export const DILUTION_OVERHANG_RATIO = 0.35;
export const PERP_OVERHEAT_BASIS_PCT = 0.5;

function sma(values: number[], period: number): number | null {
	if (values.length < period || period <= 0) return null;
	let sum = 0;
	for (let i = values.length - period; i < values.length; i++) {
		sum += values[i];
	}
	return sum / period;
}

function emaSeries(values: number[], period: number): Array<number | null> {
	const result: Array<number | null> = new Array(values.length).fill(null);
	if (values.length < period || period <= 0) return result;
	let prev = 0;
	for (let i = 0; i < period; i++) prev += values[i];
	prev /= period;
	result[period - 1] = prev;
	const k = 2 / (period + 1);
	for (let i = period; i < values.length; i++) {
		prev = values[i] * k + prev * (1 - k);
		result[i] = prev;
	}
	return result;
}

function smaSeries(values: number[], period: number): Array<number | null> {
	const result: Array<number | null> = new Array(values.length).fill(null);
	if (values.length < period || period <= 0) return result;
	let windowSum = 0;
	for (let i = 0; i < values.length; i++) {
		windowSum += values[i];
		if (i >= period) windowSum -= values[i - period];
		if (i >= period - 1) result[i] = windowSum / period;
	}
	return result;
}

function trueRanges(bars: CryptoDailyBar[]): number[] {
	return bars.map((bar, i) => {
		if (i === 0) return Math.max(0, bar.high - bar.low);
		const prevClose = bars[i - 1].close;
		return Math.max(
			bar.high - bar.low,
			Math.abs(bar.high - prevClose),
			Math.abs(bar.low - prevClose),
		);
	});
}

function median(values: number[]): number | null {
	if (values.length === 0) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0
		? (sorted[mid - 1] + sorted[mid]) / 2
		: sorted[mid];
}

function computeContractions(bars: CryptoDailyBar[]): number[] {
	const window = bars.slice(-90, -1);
	if (window.length < 15) return [];
	const depths: number[] = [];
	let peak = 0;
	let trough = 0;
	for (let i = 1; i < window.length; i++) {
		if (window[i].low <= (window[trough]?.low ?? Infinity)) trough = i;
		const high = window[peak].high;
		const low = window[trough].low;
		if (
			high > 0 &&
			trough > peak &&
			trough - peak >= 3 &&
			i > trough &&
			window[i].close >= low + (high - low) * 0.5
		) {
			depths.push(Number((((high - low) / high) * 100).toFixed(1)));
			peak = i;
			trough = i;
		} else if (window[i].high >= high && i !== trough) {
			peak = i;
			trough = i;
		}
	}
	if (depths.length >= 2) return depths.slice(-3);
	return depths;
}

export function fitEntryHighForMinRr(input: {
	entryLow: number;
	entryHigh: number;
	stop: number;
	target: number;
	spreadBps?: number;
}): {
	entryHigh: number;
	riskCheck: ReturnType<typeof netCryptoTradeRisk>;
} {
	const { entryLow, entryHigh, stop, target, spreadBps } = input;
	let bestCheck = netCryptoTradeRisk({
		entry: entryHigh,
		stop,
		target,
		spreadBps,
	});
	if ((bestCheck.netRr ?? 0) >= MIN_CRYPTO_NET_RR || entryLow >= entryHigh) {
		return { entryHigh, riskCheck: bestCheck };
	}

	const steps = 20;
	for (let s = 1; s <= steps; s++) {
		const candidate = roundCryptoPrice(
			entryHigh - ((entryHigh - entryLow) * s) / steps,
		);
		const check = netCryptoTradeRisk({
			entry: candidate,
			stop,
			target,
			spreadBps,
		});
		if ((check.netRr ?? 0) >= MIN_CRYPTO_NET_RR) {
			return { entryHigh: candidate, riskCheck: check };
		}
		bestCheck = check;
	}
	return { entryHigh: entryLow, riskCheck: bestCheck };
}

function findNearestResistance(
	bars: CryptoDailyBar[],
	minPrice: number,
): number | null {
	const history = bars.slice(-181, -1);
	let nearest: number | null = null;
	for (let i = 2; i < history.length - 2; i++) {
		const high = history[i].high;
		if (high <= minPrice) continue;
		if (nearest != null && high >= nearest) continue;
		if (
			history[i - 2].high < high &&
			history[i - 1].high < high &&
			history[i + 1].high < high &&
			history[i + 2].high < high
		) {
			nearest = high;
		}
	}
	return nearest;
}

export function detectLeverageTrap(input: {
	fundingRate8hPct: number | null;
	spotTakerBuyPct: number | null;
}): boolean {
	const { fundingRate8hPct, spotTakerBuyPct } = input;
	return (
		fundingRate8hPct != null &&
		spotTakerBuyPct != null &&
		fundingRate8hPct > LEVERAGE_TRAP_FUNDING_8H_PCT &&
		spotTakerBuyPct < LEVERAGE_TRAP_TAKER_BUY_MAX_PCT
	);
}

export function resolveCryptoEntryZone(input: {
	playbook: CryptoPlaybookType;
	pivot: number;
	close: number;
	atr14: number;
}): { entryLow: number; entryHigh: number } {
	const { playbook, pivot, close, atr14 } = input;
	if (playbook === "vcp_breakout") {
		const entryLow = roundCryptoPrice(pivot);
		const entryHigh = roundCryptoPrice(
			Math.max(entryLow, Math.min(close * 1.01, entryLow + 0.8 * atr14)),
		);
		return { entryLow, entryHigh };
	}
	const entryLow = roundCryptoPrice(Math.min(close, pivot + 0.1 * atr14));
	const entryHigh = roundCryptoPrice(
		Math.max(entryLow, close, Math.min(close * 1.01, pivot + 0.9 * atr14)),
	);
	return { entryLow, entryHigh };
}

export interface EvaluateCryptoInput {
	symbol: string;
	category: string;
	bars: CryptoDailyBar[];
	btcBars?: CryptoDailyBar[];
	ethBars?: CryptoDailyBar[];
	vwap24h?: number;
	spreadBps?: number;
	perp?: CryptoPerpSnapshot | null;
	tokenomics?: CryptoTokenomicsMeta | null;
	compass?: CryptoCompassCondition | null;
	retrievedAt?: string;
}

export function evaluateCryptoResearch(
	input: EvaluateCryptoInput,
): CryptoResearch {
	const {
		symbol,
		category,
		bars,
		btcBars = [],
		ethBars = [],
		spreadBps,
		perp = null,
		tokenomics = null,
		compass = null,
		retrievedAt = new Date().toISOString(),
	} = input;
	const pair = `${symbol}USDT`;

	if (bars.length < 60) {
		return {
			symbol,
			pair,
			category,
			state: "unavailable",
			playbook: null,
			reason: `Insufficient daily history (${bars.length} sessions; need at least 60).`,
			sessions: bars.length,
			retrievedAt,
			close: bars.at(-1)?.close ?? 0,
			ema21: null,
			sma50: null,
			sma200: null,
			slope200Pct: null,
			atr14: null,
			atrContractionRatio: null,
			closeRangePct: 0,
			rvol30d: null,
			volumeDryUpRatio: null,
			return30dPct: null,
			btcReturn30dPct: null,
			rsVsBtc30dPct: null,
			altBtcAboveSma20: null,
			pivot: null,
			supportFloor: null,
			stop: null,
			target: null,
			isBlueSky: false,
			contractions: [],
			criteria: {},
			pillars: {
				trendAndRs: 0,
				structureAndClose: 0,
				spotFlowAndRvol: 0,
				perpPositioning: 0,
				tokenomicsAndLiquidity: 0,
				total: 0,
			},
			isIntradaySession: false,
			chart: [],
		};
	}

	const closes = bars.map((b) => b.close);
	const latest = bars[bars.length - 1];
	const close = latest.close;
	const vwap24h = input.vwap24h && input.vwap24h > 0 ? input.vwap24h : close;

	const ema21Arr = emaSeries(closes, 21);
	const sma50Arr = smaSeries(closes, 50);
	const sma150 = sma(closes, 150);
	const sma200Arr = smaSeries(closes, 200);

	const ema21 = ema21Arr[closes.length - 1];
	const sma50 = sma50Arr[closes.length - 1];
	const sma200 = sma200Arr[closes.length - 1];
	const sma200Prev20 =
		closes.length >= 220 ? sma200Arr[closes.length - 21] : null;
	const slope200Pct =
		sma200 != null && sma200Prev20 != null && sma200Prev20 > 0
			? Number((((sma200 - sma200Prev20) / sma200Prev20) * 100).toFixed(2))
			: null;

	const trs = trueRanges(bars);
	const atr14 = sma(trs, 14);
	// Measure base contraction on prior closed bars so breakout candle expansion doesn't invalidate the coil
	const trsBase = trs.length > 50 ? trs.slice(0, -1) : trs;
	const atr14Base = sma(trsBase, 14);
	const atr50Base = sma(trsBase, 50);
	const atrContractionRatio =
		atr14Base != null && atr50Base != null && atr50Base > 0
			? Number((atr14Base / atr50Base).toFixed(2))
			: null;

	const barRange = Math.max(0, latest.high - latest.low);
	const closeRangePct =
		barRange > 0
			? Number((((close - latest.low) / barRange) * 100).toFixed(1))
			: 50;

	const prior30Vols = bars.slice(-31, -1).map((b) => b.quoteVolumeUsd);
	const medianVol30d = median(prior30Vols) ?? 0;
	const sessionStartMs = Date.parse(`${latest.session}T00:00:00Z`);
	const retrievedMs = Date.parse(retrievedAt);
	const isIntradaySession =
		Number.isFinite(sessionStartMs) &&
		Number.isFinite(retrievedMs) &&
		retrievedMs >= sessionStartMs &&
		retrievedMs < sessionStartMs + 86_400_000;
	const elapsedDayFraction = isIntradaySession
		? Math.max(0.2, (retrievedMs - sessionStartMs) / 86_400_000)
		: 1;
	const isSettledOrLateSession =
		!isIntradaySession || elapsedDayFraction >= 0.85;
	const effectiveQuoteVolUsd = isIntradaySession
		? latest.quoteVolumeUsd / elapsedDayFraction
		: latest.quoteVolumeUsd;
	const rvol30d =
		medianVol30d > 0
			? Number((effectiveQuoteVolUsd / medianVol30d).toFixed(2))
			: null;

	const prior10Vols = bars.slice(-11, -1).map((b) => b.quoteVolumeUsd);
	const prior50Vols = bars.slice(-51, -1).map((b) => b.quoteVolumeUsd);
	const med10 = median(prior10Vols);
	const avg50 = sma(prior50Vols, Math.min(50, prior50Vols.length));
	const volumeDryUpRatio =
		med10 != null && avg50 != null && avg50 > 0
			? Number((med10 / avg50).toFixed(2))
			: null;

	// 30D Relative Strength vs BTC
	const close30dAgo = bars.length >= 31 ? bars[bars.length - 31].close : null;
	const return30dPct =
		close30dAgo && close30dAgo > 0
			? Number((((close - close30dAgo) / close30dAgo) * 100).toFixed(2))
			: null;

	let btcReturn30dPct: number | null = null;
	let altBtcAboveSma20: boolean | null = null;
	if (symbol === "BTC") {
		btcReturn30dPct = return30dPct;
		altBtcAboveSma20 = true;
	} else if (btcBars.length >= 31) {
		const btcByDate = new Map(btcBars.map((b) => [b.session, b.close]));
		const refSession = bars[bars.length - 31]?.session;
		const btcLatest =
			btcByDate.get(latest.session) ?? btcBars[btcBars.length - 1].close;
		const btc30d =
			(refSession ? btcByDate.get(refSession) : undefined) ??
			btcBars[btcBars.length - 31].close;
		if (btc30d > 0) {
			btcReturn30dPct = Number(
				(((btcLatest - btc30d) / btc30d) * 100).toFixed(2),
			);
		}
		const ratios: number[] = [];
		for (const b of bars.slice(-25)) {
			const btcPx = btcByDate.get(b.session);
			if (btcPx && btcPx > 0) ratios.push(b.close / btcPx);
		}
		if (ratios.length >= 20) {
			const ratioSma20 = sma(ratios, 20);
			altBtcAboveSma20 =
				ratioSma20 != null ? ratios[ratios.length - 1] >= ratioSma20 : null;
		}
	}

	const rsVsBtc30dPct =
		symbol === "BTC"
			? 0
			: return30dPct != null && btcReturn30dPct != null
				? Number((return30dPct - btcReturn30dPct).toFixed(2))
				: null;

	let ethReturn30dPct: number | null = null;
	if (symbol === "ETH") {
		ethReturn30dPct = return30dPct;
	} else if (ethBars.length >= 31) {
		const ethByDate = new Map(ethBars.map((b) => [b.session, b.close]));
		const refSession = bars[bars.length - 31]?.session;
		const ethLatest =
			ethByDate.get(latest.session) ?? ethBars[ethBars.length - 1].close;
		const eth30d =
			(refSession ? ethByDate.get(refSession) : undefined) ??
			ethBars[ethBars.length - 31].close;
		if (eth30d > 0) {
			ethReturn30dPct = Number(
				(((ethLatest - eth30d) / eth30d) * 100).toFixed(2),
			);
		}
	}
	const rsVsEth30dPct =
		symbol === "ETH"
			? 0
			: return30dPct != null && ethReturn30dPct != null
				? Number((return30dPct - ethReturn30dPct).toFixed(2))
				: null;

	let realizedVol30dAnnPct: number | null = null;
	if (bars.length >= 31) {
		const logReturns: number[] = [];
		for (let i = bars.length - 30; i < bars.length; i++) {
			if (bars[i - 1].close > 0 && bars[i].close > 0) {
				logReturns.push(Math.log(bars[i].close / bars[i - 1].close));
			}
		}
		if (logReturns.length >= 20) {
			const meanRet = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
			const variance =
				logReturns.reduce((s, r) => s + (r - meanRet) ** 2, 0) /
				Math.max(1, logReturns.length - 1);
			realizedVol30dAnnPct = Number(
				(Math.sqrt(variance) * Math.sqrt(365) * 100).toFixed(1),
			);
		}
	}

	const avwapWindow = bars.slice(-35);
	let anchorIdx = 0;
	for (let i = 1; i < avwapWindow.length; i++) {
		if (avwapWindow[i].low < avwapWindow[anchorIdx].low) anchorIdx = i;
	}
	let pvSum = 0;
	let vSum = 0;
	for (let i = anchorIdx; i < avwapWindow.length; i++) {
		const b = avwapWindow[i];
		const tp = (b.high + b.low + b.close) / 3;
		pvSum += tp * b.quoteVolumeUsd;
		vSum += b.quoteVolumeUsd;
	}
	const avwapFromBase = vSum > 0 ? roundCryptoPrice(pvSum / vSum) : null;

	const lookbackCycle = bars.slice(-Math.min(260, bars.length));
	const high180 = Math.max(...lookbackCycle.map((b) => b.high));
	const low180 = Math.min(...lookbackCycle.map((b) => b.low));

	// Structural levels from prior 20-35 bars (excluding today's trigger bar)
	const prior20 = bars.slice(-21, -1);
	const prior35 = bars.slice(-36, -1);
	const pivot20d =
		prior20.length > 0
			? roundCryptoPrice(Math.max(...prior20.map((b) => b.high)))
			: null;

	// Support floor for Playbook B (25D-to-5D prior horizontal floor before recent 4-bar sweep window)
	const supportAnchorBars = bars.slice(-35, -4);
	const recentSweepWindow = bars.slice(-5, -1);
	const supportFloor =
		supportAnchorBars.length >= 10
			? roundCryptoPrice(Math.min(...supportAnchorBars.map((b) => b.low)))
			: null;
	const sweepMinLow =
		recentSweepWindow.length > 0
			? Math.min(...recentSweepWindow.map((b) => b.low))
			: null;

	const contractions = computeContractions(bars);
	const maxFinalDepthPct = symbol === "BTC" || symbol === "ETH" ? 18 : 25;
	const isProgressiveContraction =
		contractions.length >= 2 &&
		contractions.every(
			(depth, idx) => idx === 0 || depth <= contractions[idx - 1] * 1.08,
		) &&
		contractions[contractions.length - 1] <= maxFinalDepthPct;

	// Gate checks: require verified 200DMA (or 150DMA on medium history) instead of passing short listings blindly
	const macroTrendPass =
		sma200 != null
			? close > sma200 && (slope200Pct ?? 0) >= -0.1
			: sma150 != null && close > sma150;
	const trendAligned =
		ema21 != null &&
		sma50 != null &&
		close > ema21 &&
		ema21 >= sma50 * 0.99 &&
		(sma200 == null || sma50 > sma200) &&
		macroTrendPass;

	const nearCycleHigh = high180 > 0 && close >= high180 * 0.72;
	const minLowMultiple = symbol === "BTC" || symbol === "ETH" ? 1.15 : 1.25;
	const offCycleLow = low180 > 0 && close >= low180 * minLowMultiple;
	const rsLeader =
		symbol === "BTC" ||
		(rsVsBtc30dPct != null && rsVsBtc30dPct >= 0) ||
		altBtcAboveSma20 === true;

	const volatilityContracted =
		(atrContractionRatio != null && atrContractionRatio <= 0.9) ||
		isProgressiveContraction;
	const volumeDriedUp = volumeDryUpRatio != null && volumeDryUpRatio <= 0.98;
	const strongClose =
		close >= latest.open &&
		closeRangePct >= 60 &&
		close >= vwap24h * 0.998 &&
		(avwapFromBase == null || close >= avwapFromBase * 0.995);
	const liquidSpot = medianVol30d >= 10_000_000;

	const leverageTrap = detectLeverageTrap({
		fundingRate8hPct: perp?.fundingRate8hPct ?? null,
		spotTakerBuyPct: latest.takerBuySharePct,
	});

	const perpOverheated =
		perp?.markOracleBasisPct != null &&
		perp.markOracleBasisPct > PERP_OVERHEAT_BASIS_PCT;
	const fundingHealthy =
		perp?.fundingRate8hPct == null ||
		perp.fundingRate8hPct <= LEVERAGE_TRAP_FUNDING_8H_PCT;
	const squeezeFunding =
		perp?.fundingRate8hPct == null || perp.fundingRate8hPct <= 0.012;
	const mcapFdvRatio = tokenomics?.mcapToFdvRatio ?? null;
	const healthyFloat =
		mcapFdvRatio == null || mcapFdvRatio >= DILUTION_OVERHANG_RATIO;

	// Playbook A evaluation: VCP / Donchian Trend Breakout
	const brokePivot =
		pivot20d != null &&
		close > pivot20d &&
		strongClose &&
		(rvol30d ?? 0) >= 1.5;

	// Playbook B evaluation: HTF Support Deviation & Reclaim
	const prevClose = bars[bars.length - 2]?.close ?? close;
	const macroIntactForReclaim =
		sma200 != null
			? close >= sma200 * 0.92
			: sma150 != null && close >= sma150 * 0.92;
	const sweptSupport =
		supportFloor != null &&
		sweepMinLow != null &&
		atr14 != null &&
		sweepMinLow < supportFloor &&
		supportFloor - sweepMinLow <= 1.6 * atr14;
	const reclaimedSupport =
		sweptSupport &&
		supportFloor != null &&
		atr14 != null &&
		macroIntactForReclaim &&
		close > prevClose &&
		close >= supportFloor + 0.1 * atr14 &&
		close <= supportFloor + 1.5 * atr14 &&
		strongClose &&
		latest.takerBuySharePct >= 52 &&
		squeezeFunding;

	let trendAndRs = 0;
	if (ema21 != null && close > ema21) trendAndRs += 7;
	if (sma50 != null && close > sma50) trendAndRs += 7;
	if (sma200 != null && close > sma200 && (slope200Pct ?? 0) >= 0)
		trendAndRs += 6;
	else if (sma200 == null && nearCycleHigh) trendAndRs += 4;
	if (symbol === "BTC") {
		trendAndRs += 10;
	} else {
		if ((rsVsBtc30dPct ?? -99) >= 5) trendAndRs += 10;
		else if ((rsVsBtc30dPct ?? -99) >= 0 || altBtcAboveSma20) trendAndRs += 7;
		else if ((rsVsBtc30dPct ?? -99) >= -5) trendAndRs += 3;
	}

	let structureAndClose = 0;
	if (volatilityContracted) structureAndClose += 9;
	if (volumeDriedUp) structureAndClose += 5;
	if (closeRangePct >= 75) structureAndClose += 7;
	else if (closeRangePct >= 60) structureAndClose += 5;
	if (close >= vwap24h) structureAndClose += 4;

	let spotFlowAndRvol = 0;
	if ((rvol30d ?? 0) >= 2.0) spotFlowAndRvol += 10;
	else if ((rvol30d ?? 0) >= 1.5) spotFlowAndRvol += 8;
	else if ((rvol30d ?? 0) >= 1.1) spotFlowAndRvol += 4;
	if (latest.takerBuySharePct >= 54) spotFlowAndRvol += 10;
	else if (latest.takerBuySharePct >= 51.5) spotFlowAndRvol += 7;
	else if (latest.takerBuySharePct >= 49.5) spotFlowAndRvol += 4;

	const hasPerpFunding = perp?.fundingRate8hPct != null;
	let perpPositioning = 0;
	if (hasPerpFunding && perp?.fundingRate8hPct != null) {
		if (perp.fundingRate8hPct <= 0)
			perpPositioning = 15; // Short squeeze fuel
		else if (perp.fundingRate8hPct <= 0.015) perpPositioning = 13;
		else if (perp.fundingRate8hPct <= 0.03) perpPositioning = 9;
		else if (perp.fundingRate8hPct <= LEVERAGE_TRAP_FUNDING_8H_PCT)
			perpPositioning = 5;
		else perpPositioning = 0;

		if (perp.markOracleBasisPct != null && perp.markOracleBasisPct > 0.25) {
			perpPositioning = Math.max(0, perpPositioning - 4);
		}
		if (
			perp.openInterestUsd != null &&
			medianVol30d > 0 &&
			perp.openInterestUsd / medianVol30d > 3.0 &&
			perp.fundingRate8hPct > 0.02
		) {
			perpPositioning = Math.max(0, perpPositioning - 3);
		}
	}

	let tokenomicsAndLiquidity = 0;
	if (medianVol30d >= 50_000_000) tokenomicsAndLiquidity += 5;
	else if (medianVol30d >= 15_000_000) tokenomicsAndLiquidity += 4;
	else if (liquidSpot) tokenomicsAndLiquidity += 2;

	const hasFloatRatio = mcapFdvRatio != null;
	if (mcapFdvRatio != null) {
		if (mcapFdvRatio >= 0.75) tokenomicsAndLiquidity += 5;
		else if (mcapFdvRatio >= 0.5) tokenomicsAndLiquidity += 4;
		else if (mcapFdvRatio >= DILUTION_OVERHANG_RATIO)
			tokenomicsAndLiquidity += 2;
	}

	// Redistribute missing perp/FDV weights proportionally instead of awarding phantom baselines
	const rawEarned =
		trendAndRs +
		structureAndClose +
		spotFlowAndRvol +
		perpPositioning +
		tokenomicsAndLiquidity;
	const maxAvailableWeight =
		30 + 25 + 20 + (hasPerpFunding ? 15 : 0) + 5 + (hasFloatRatio ? 5 : 0);

	const pillars: CryptoPillarScores = {
		trendAndRs: Math.min(30, trendAndRs),
		structureAndClose: Math.min(25, structureAndClose),
		spotFlowAndRvol: Math.min(20, spotFlowAndRvol),
		perpPositioning: Math.min(15, perpPositioning),
		tokenomicsAndLiquidity: Math.min(10, tokenomicsAndLiquidity),
		total: Math.min(
			100,
			maxAvailableWeight > 0
				? Math.round((rawEarned / maxAvailableWeight) * 100)
				: 0,
		),
	};

	const criteria: Record<string, "pass" | "fail" | "unavailable"> = {
		stage2Trend:
			ema21 == null || sma50 == null
				? "unavailable"
				: trendAligned
					? "pass"
					: "fail",
		nearCycleHigh: nearCycleHigh && offCycleLow ? "pass" : "fail",
		altBtcRelativeStrength:
			symbol === "BTC"
				? "pass"
				: rsVsBtc30dPct == null && altBtcAboveSma20 == null
					? "unavailable"
					: rsLeader
						? "pass"
						: "fail",
		volatilityContraction:
			atrContractionRatio == null
				? "unavailable"
				: volatilityContracted
					? "pass"
					: "fail",
		volumeDryUp:
			volumeDryUpRatio == null
				? "unavailable"
				: volumeDriedUp
					? "pass"
					: "fail",
		candleCloseStrength: strongClose ? "pass" : "fail",
		spotTakerAbsorption: latest.takerBuySharePct >= 51 ? "pass" : "fail",
		perpFundingHealth:
			perp?.fundingRate8hPct == null
				? "unavailable"
				: fundingHealthy && !leverageTrap
					? "pass"
					: "fail",
		tokenomicsFloat:
			mcapFdvRatio == null ? "unavailable" : healthyFloat ? "pass" : "fail",
		spotLiquidityFloor: liquidSpot ? "pass" : "fail",
	};

	let state: CryptoSetupState = "no_setup";
	let playbook: CryptoPlaybookType | null = null;
	let reason =
		"Price is consolidating without a confirmed VCP breakout or HTF support reclaim.";
	let activePivot = pivot20d;
	let stop: number | null = null;
	let tp1Target: number | null = null;
	let target: number | null = null;
	let isBlueSky = false;
	let isIntradayTrigger = false;

	const maxStopRiskPct = symbol === "BTC" || symbol === "ETH" ? 10.0 : 12.0;
	const vcpBreakoutConfirmedGates =
		volatilityContracted &&
		nearCycleHigh &&
		offCycleLow &&
		healthyFloat &&
		latest.takerBuySharePct >= 50.5;

	if (leverageTrap) {
		state = "vetoed";
		reason = `Perp-led leverage trap: 8h funding is overcrowded (+${perp?.fundingRate8hPct?.toFixed(3)}%) while spot taker buy share is weak (${latest.takerBuySharePct.toFixed(1)}%).`;
	} else if (perpOverheated) {
		state = "vetoed";
		reason = `Perp basis overheat: mark trades +${perp?.markOracleBasisPct?.toFixed(2)}% above oracle (exceeds ${PERP_OVERHEAT_BASIS_PCT}% cap).`;
	} else if (!liquidSpot) {
		state = "vetoed";
		reason =
			"30-day median spot USD volume is below the $10M institutional liquidity floor.";
	} else if (
		symbol !== "BTC" &&
		compass?.isAltcoinGateClosed &&
		(rsVsBtc30dPct ?? -99) < 8
	) {
		state = "vetoed";
		reason = `Altcoin dominance gate is active (BTC.D ${compass.btcDominancePct?.toFixed(1)}% > ${compass.altcoinBtcDominanceMax.toFixed(1)}%) and ${symbol} lacks top-decile RS vs BTC.`;
	} else if (
		trendAligned &&
		rsLeader &&
		brokePivot &&
		pivot20d &&
		atr14 &&
		vcpBreakoutConfirmedGates
	) {
		playbook = "vcp_breakout";
		activePivot = pivot20d;
		const maxChase = pivot20d + 1.25 * atr14;
		if (close > maxChase) {
			state = "extended";
			reason = `Close is extended more than 1.25x ATR above the ${pivot20d} breakout pivot. Wait for a retest.`;
		} else if (!isSettledOrLateSession) {
			state = "developing";
			isIntradayTrigger = true;
			stop = roundCryptoPrice(
				Math.min(
					Math.max(
						Math.min(...bars.slice(-7).map((b) => b.low)) - 0.25 * atr14,
						pivot20d - 1.5 * atr14,
					),
					close - 0.8 * atr14,
				),
			);
			reason = `Intraday trigger forming above 20D pivot (${pivot20d}); awaiting >= 20:24 UTC close confirmation.`;
		} else {
			const recentCoilLow = Math.min(...bars.slice(-7).map((b) => b.low));
			const rawStop = Math.max(
				recentCoilLow - 0.25 * atr14,
				pivot20d - 1.5 * atr14,
			);
			stop = roundCryptoPrice(Math.min(rawStop, close - 0.8 * atr14));
			const zone = resolveCryptoEntryZone({
				playbook: "vcp_breakout",
				pivot: pivot20d,
				close,
				atr14,
			});
			const structuralRisk = Math.max(0.00000001, zone.entryHigh - stop);

			const nearestResistance = findNearestResistance(bars, close * 1.005);
			if (nearestResistance != null) {
				target = roundCryptoPrice(nearestResistance);
				isBlueSky = false;
			} else {
				target = roundCryptoPrice(
					Math.max(close + 3.5 * atr14, zone.entryHigh + 2.5 * structuralRisk),
				);
				isBlueSky = true;
			}
			tp1Target = roundCryptoPrice(
				Math.min(target, zone.entryHigh + 1.5 * structuralRisk),
			);

			const { riskCheck } = fitEntryHighForMinRr({
				entryLow: zone.entryLow,
				entryHigh: zone.entryHigh,
				stop,
				target,
				spreadBps,
			});

			if (riskCheck.stopPct > maxStopRiskPct) {
				state = "vetoed";
				reason = `Structural invalidation stop is ${riskCheck.stopPct.toFixed(1)}% below entry (exceeds ${maxStopRiskPct}% spot swing risk cap).`;
			} else if ((riskCheck.netRr ?? 0) < MIN_CRYPTO_NET_RR) {
				state = "no_setup";
				reason = `Overhead resistance caps Net R:R at ${riskCheck.netRr ?? 0}R (requires >= ${MIN_CRYPTO_NET_RR}R after spot friction).`;
			} else {
				state = "confirmed";
				reason = `Confirmed Stage-2 breakout above 20D pivot on ${rvol30d}x RVOL with ${closeRangePct}% candle close strength and constructive spot/perp alignment.`;
			}
		}
	} else if (reclaimedSupport && supportFloor && sweepMinLow && atr14) {
		playbook = "support_reclaim";
		activePivot = supportFloor;
		stop = roundCryptoPrice(sweepMinLow - 0.25 * atr14);
		const rangeCeiling = roundCryptoPrice(
			Math.max(...prior35.map((b) => b.high)),
		);
		target = rangeCeiling;
		isBlueSky = false;

		if (!isSettledOrLateSession) {
			state = "developing";
			isIntradayTrigger = true;
			reason = `Intraday HTF support reclaim forming above ${supportFloor}; awaiting >= 20:24 UTC close confirmation.`;
		} else {
			const { entryLow, entryHigh } = resolveCryptoEntryZone({
				playbook: "support_reclaim",
				pivot: supportFloor,
				close,
				atr14,
			});
			const { entryHigh: fittedHigh, riskCheck } = fitEntryHighForMinRr({
				entryLow,
				entryHigh,
				stop,
				target,
				spreadBps,
			});
			tp1Target = roundCryptoPrice(
				Math.min(
					target,
					fittedHigh + 1.5 * Math.max(0.00000001, fittedHigh - stop),
				),
			);

			if (riskCheck.stopPct > maxStopRiskPct) {
				state = "vetoed";
				reason = `Sweep low stop requires ${riskCheck.stopPct.toFixed(1)}% risk (exceeds ${maxStopRiskPct}% spot swing risk cap).`;
			} else if ((riskCheck.netRr ?? 0) < MIN_CRYPTO_NET_RR) {
				state = "no_setup";
				reason = `Range ceiling offers ${riskCheck.netRr ?? 0}R net (requires >= ${MIN_CRYPTO_NET_RR}R after spot friction).`;
			} else {
				state = "confirmed";
				reason = `Failed breakdown & high-volume reclaim of HTF support (${supportFloor}) with ${latest.takerBuySharePct.toFixed(1)}% spot taker absorption and neutral/negative perp funding.`;
			}
		}
	} else if (
		trendAligned &&
		rsLeader &&
		volatilityContracted &&
		pivot20d &&
		close <= pivot20d &&
		close >= pivot20d * 0.95
	) {
		state = "developing";
		playbook = "vcp_breakout";
		activePivot = pivot20d;
		stop = atr14
			? roundCryptoPrice(
					Math.min(
						Math.min(...bars.slice(-7).map((b) => b.low)),
						close - 1.2 * atr14,
					),
				)
			: null;
		reason = `Stage-2 leader coiling ${(((pivot20d - close) / pivot20d) * 100).toFixed(1)}% below breakout pivot with contracting volatility.`;
	} else if (
		macroIntactForReclaim &&
		supportFloor &&
		atr14 &&
		close >= supportFloor * 0.985 &&
		close <= supportFloor * 1.03 &&
		squeezeFunding
	) {
		state = "developing";
		playbook = "support_reclaim";
		activePivot = supportFloor;
		stop = roundCryptoPrice(supportFloor - 1.1 * atr14);
		reason = `Testing multi-week HTF support floor with neutral/negative funding; waiting for decisive reclaim candle above 24H VWAP.`;
	}

	const startChartIdx = Math.max(0, bars.length - 60);
	const chart = bars.slice(startChartIdx).map((b, offset) => {
		const idx = startChartIdx + offset;
		return {
			session: b.session,
			close: b.close,
			ema21: ema21Arr[idx] != null ? roundCryptoPrice(ema21Arr[idx]!) : null,
			sma50: sma50Arr[idx] != null ? roundCryptoPrice(sma50Arr[idx]!) : null,
		};
	});

	return {
		symbol,
		pair,
		category,
		state,
		playbook,
		reason,
		sessions: bars.length,
		retrievedAt,
		close,
		ema21: ema21 != null ? roundCryptoPrice(ema21) : null,
		sma50: sma50 != null ? roundCryptoPrice(sma50) : null,
		sma200: sma200 != null ? roundCryptoPrice(sma200) : null,
		slope200Pct,
		atr14: atr14 != null ? roundCryptoPrice(atr14) : null,
		atrContractionRatio,
		closeRangePct,
		rvol30d,
		volumeDryUpRatio,
		return30dPct,
		btcReturn30dPct,
		rsVsBtc30dPct,
		rsVsEth30dPct,
		altBtcAboveSma20,
		realizedVol30dAnnPct,
		avwapFromBase,
		pivot: activePivot,
		supportFloor,
		stop,
		tp1Target,
		target,
		isBlueSky,
		isIntradayTrigger,
		contractions,
		criteria,
		pillars,
		isIntradaySession,
		chart,
	};
}

export function buildCryptoCandidateFromResearch(input: {
	name: string;
	research: CryptoResearch;
	bars: CryptoDailyBar[];
	perp?: CryptoPerpSnapshot | null;
	tokenomics?: CryptoTokenomicsMeta | null;
}): {
	confirmed?: CryptoSwingCandidate;
	developing?: CryptoDevelopingCandidate;
} {
	const { name, research, bars, perp, tokenomics } = input;
	if (
		research.state === "confirmed" &&
		research.playbook &&
		research.pivot &&
		research.stop &&
		research.target
	) {
		const atr = research.atr14 ?? research.close * 0.03;
		const { entryLow, entryHigh: rawHigh } = resolveCryptoEntryZone({
			playbook: research.playbook,
			pivot: research.pivot,
			close: research.close,
			atr14: atr,
		});
		const { entryHigh: fittedHigh, riskCheck: riskAtHigh } =
			fitEntryHighForMinRr({
				entryLow,
				entryHigh: rawHigh,
				stop: research.stop,
				target: research.target,
			});
		const entryHigh = fittedHigh;
		if (riskAtHigh.netRr == null || riskAtHigh.netRr < MIN_CRYPTO_NET_RR) {
			return {};
		}
		const riskAtClose = netCryptoTradeRisk({
			entry: research.close,
			stop: research.stop,
			target: research.target,
		});

		const warnings: string[] = [];
		if (
			tokenomics?.mcapToFdvRatio != null &&
			tokenomics.mcapToFdvRatio < DILUTION_OVERHANG_RATIO
		) {
			warnings.push(
				`High FDV unlock overhang (MCap/FDV ${Math.round(tokenomics.mcapToFdvRatio * 100)}%)`,
			);
		}
		if (perp?.fundingRate8hPct != null && perp.fundingRate8hPct >= 0.03) {
			warnings.push(
				`Elevated 8h funding (+${perp.fundingRate8hPct.toFixed(3)}%)`,
			);
		}

		const chart =
			research.chart && research.chart.length > 0
				? research.chart
				: (() => {
						const closes = bars.map((b) => b.close);
						const ema21Arr = emaSeries(closes, 21);
						const sma50Arr = smaSeries(closes, 50);
						const startIdx = Math.max(0, bars.length - 60);
						return bars.slice(startIdx).map((b, offset) => {
							const idx = startIdx + offset;
							return {
								session: b.session,
								close: b.close,
								ema21:
									ema21Arr[idx] != null
										? roundCryptoPrice(ema21Arr[idx]!)
										: null,
								sma50:
									sma50Arr[idx] != null
										? roundCryptoPrice(sma50Arr[idx]!)
										: null,
							};
						});
					})();

		return {
			confirmed: {
				symbol: research.symbol,
				pair: research.pair,
				name,
				category: research.category,
				playbook: research.playbook,
				playbookLabel:
					research.playbook === "vcp_breakout"
						? "VCP Breakout"
						: "Support Reclaim",
				close: research.close,
				pivot: research.pivot,
				entryLow,
				entryHigh,
				stop: research.stop,
				stopPct: riskAtHigh.stopPct,
				tp1Target: research.tp1Target ?? null,
				target: research.target,
				targetPct: riskAtHigh.targetPct,
				isBlueSky: research.isBlueSky,
				netRAtClose: riskAtClose.netRr ?? riskAtHigh.netRr,
				netRAtEntryHigh: riskAtHigh.netRr,
				qualityScore: research.pillars.total,
				rvol30d: research.rvol30d ?? 1,
				rsVsBtc30dPct: research.rsVsBtc30dPct,
				rsVsEth30dPct: research.rsVsEth30dPct ?? null,
				realizedVol30dAnnPct: research.realizedVol30dAnnPct ?? null,
				spotTakerBuy24hPct: bars.at(-1)?.takerBuySharePct ?? null,
				fundingRate8hPct: perp?.fundingRate8hPct ?? null,
				fundingAprPct: perp?.fundingAprPct ?? null,
				mcapToFdvRatio: tokenomics?.mcapToFdvRatio ?? null,
				warnings,
				chart,
			},
		};
	}

	if (
		research.state === "developing" &&
		research.playbook &&
		research.pivot &&
		research.stop
	) {
		const distanceToTriggerPct = Number(
			(
				(Math.abs(research.pivot - research.close) / research.pivot) *
				100
			).toFixed(2),
		);
		return {
			developing: {
				symbol: research.symbol,
				pair: research.pair,
				name,
				category: research.category,
				playbook: research.playbook,
				playbookLabel: research.isIntradayTrigger
					? "Intraday Forming"
					: research.playbook === "vcp_breakout"
						? "Coiling Below Pivot"
						: "Testing HTF Support",
				close: research.close,
				triggerLevel: research.pivot,
				distanceToTriggerPct,
				stop: research.stop,
				qualityScore: research.pillars.total,
				rsVsBtc30dPct: research.rsVsBtc30dPct,
				isIntradayTrigger: research.isIntradayTrigger,
				reason: research.reason,
			},
		};
	}

	return {};
}

export function replayCryptoSignals(
	symbol: string,
	category: string,
	bars: CryptoDailyBar[],
	btcBars: CryptoDailyBar[],
	windowDays = 20,
): CryptoReplayOutcome[] {
	if (bars.length < 95) return [];
	const outcomes: CryptoReplayOutcome[] = [];
	const startOffset = Math.max(70, bars.length - windowDays);
	const endOffset = bars.length - 4;

	for (let idx = startOffset; idx <= endOffset; idx++) {
		const subBars = bars.slice(0, idx + 1);
		const lastSub = subBars[subBars.length - 1];
		const session = lastSub.session;
		const subBtc = btcBars.filter((b) => b.session <= session);

		// Enforce historical BTC 200D regime gate so bear-market alt rallies do not distort VCP edge
		let btcBearRegime = false;
		if (subBtc.length >= 200) {
			const btcSma200 = sma(
				subBtc.map((b) => b.close),
				200,
			);
			if (
				btcSma200 != null &&
				subBtc[subBtc.length - 1].close < btcSma200 * 0.98
			) {
				btcBearRegime = true;
			}
		}

		const typicalVwap = (lastSub.high + lastSub.low + lastSub.close) / 3;
		const res = evaluateCryptoResearch({
			symbol,
			category,
			bars: subBars,
			btcBars: subBtc,
			vwap24h: typicalVwap,
			retrievedAt: `${session}T23:59:59Z`,
		});

		if (
			res.state !== "confirmed" ||
			!res.playbook ||
			!res.stop ||
			!res.target ||
			(btcBearRegime && res.playbook === "vcp_breakout" && symbol !== "BTC")
		) {
			continue;
		}

		const forward = bars.slice(idx + 1, Math.min(bars.length, idx + 11));
		if (forward.length < 3) continue;

		const entryPrice = forward[0].open;
		const zone = resolveCryptoEntryZone({
			playbook: res.playbook,
			pivot: res.pivot ?? res.close,
			close: res.close,
			atr14: res.atr14 ?? entryPrice * 0.03,
		});
		if (
			entryPrice <= res.stop ||
			entryPrice < zone.entryLow ||
			entryPrice > zone.entryHigh
		) {
			continue;
		}
		const riskCheck = netCryptoTradeRisk({
			entry: entryPrice,
			stop: res.stop,
			target: res.target,
		});
		if (
			riskCheck.netRiskPerUnit <= 0 ||
			(riskCheck.netRr ?? 0) < MIN_CRYPTO_NET_RR
		) {
			continue;
		}

		const buyMult =
			1 + CRYPTO_SPOT_FEES.buyFeePct + CRYPTO_SPOT_FEES.slippagePct / 2;
		const sellMult =
			1 - CRYPTO_SPOT_FEES.sellFeePct - CRYPTO_SPOT_FEES.slippagePct / 2;

		let exitOutcome: CryptoReplayOutcome["exitOutcome"] = "time";
		let exitPrice = forward[forward.length - 1].close;
		let maxHigh = entryPrice;
		let minLow = entryPrice;
		let exitBarOffset = forward.length - 1;

		for (let fIdx = 0; fIdx < forward.length; fIdx++) {
			const fBar = forward[fIdx];
			maxHigh = Math.max(maxHigh, fBar.high);
			minLow = Math.min(minLow, fBar.low);
			if (fBar.low <= res.stop) {
				exitOutcome = "stop";
				exitPrice = Math.min(fBar.open, res.stop);
				exitBarOffset = fIdx;
				break;
			}
			if (fBar.high >= res.target) {
				exitOutcome = "target";
				exitPrice = res.target;
				exitBarOffset = fIdx;
				break;
			}
		}

		const netDelta = exitPrice * sellMult - entryPrice * buyMult;
		const netR = Number((netDelta / riskCheck.netRiskPerUnit).toFixed(2));
		const mfeR = Number(
			(
				Math.max(0, maxHigh * sellMult - entryPrice * buyMult) /
				riskCheck.netRiskPerUnit
			).toFixed(2),
		);
		const maeR = Number(
			(
				Math.min(0, minLow * sellMult - entryPrice * buyMult) /
				riskCheck.netRiskPerUnit
			).toFixed(2),
		);

		outcomes.push({
			symbol,
			playbook: res.playbook,
			entrySession: forward[0].session,
			entryPrice,
			stopPrice: res.stop,
			targetPrice: res.target,
			exitOutcome,
			netR,
			mfeR,
			maeR,
			observedDays: exitBarOffset + 1,
		});

		// Advance past trade exit bar to mirror non-overlapping single-position execution
		idx = Math.max(idx, idx + 1 + exitBarOffset);
	}

	return outcomes;
}

export function summarizeCryptoReplay(
	outcomes: CryptoReplayOutcome[],
	windowDays = 20,
	btcBars: CryptoDailyBar[] = [],
): CryptoReplaySummary {
	let btcBenchmarkReturnPct: number | null = null;
	if (btcBars.length >= 2) {
		const startIdx = Math.max(0, btcBars.length - 1 - windowDays);
		const startClose = btcBars[startIdx]?.close;
		const endClose = btcBars[btcBars.length - 1]?.close;
		if (startClose > 0 && endClose > 0) {
			btcBenchmarkReturnPct = Number(
				(((endClose - startClose) / startClose) * 100).toFixed(2),
			);
		}
	}

	const emptyByPlaybook = (): CryptoReplaySummary["byPlaybook"] => ({
		vcp_breakout: { count: 0, winRatePct: null, avgNetR: null },
		support_reclaim: { count: 0, winRatePct: null, avgNetR: null },
	});

	if (outcomes.length === 0) {
		return {
			windowDays,
			totalSignals: 0,
			wins: 0,
			winRatePct: null,
			avgNetR: null,
			avgMfeR: null,
			avgMaeR: null,
			profitFactor: null,
			payoffRatio: null,
			maxDrawdownR: null,
			insufficientSample: true,
			btcBenchmarkReturnPct,
			edge5dWinRatePct: null,
			throttleMultiplier: 1,
			byPlaybook: emptyByPlaybook(),
		};
	}

	const wins = outcomes.filter((o) => o.netR > 0);
	const losses = outcomes.filter((o) => o.netR <= 0);
	const winRatePct = Number(((wins.length / outcomes.length) * 100).toFixed(1));
	const fastOutcomes = outcomes.filter((o) => o.observedDays <= 5);
	const fastWins = fastOutcomes.filter((o) => o.netR > 0).length;
	const edge5dWinRatePct =
		fastOutcomes.length >= 3
			? Number(((fastWins / fastOutcomes.length) * 100).toFixed(1))
			: null;
	const insufficientSample = outcomes.length < 15;
	const throttleMultiplier: 1 | 0.5 =
		!insufficientSample && winRatePct < 50 ? 0.5 : 1;

	const grossWinR = wins.reduce((s, o) => s + o.netR, 0);
	const grossLossR = Math.abs(losses.reduce((s, o) => s + o.netR, 0));
	const profitFactor =
		grossLossR > 0
			? Number((grossWinR / grossLossR).toFixed(2))
			: grossWinR > 0
				? 9.99
				: null;
	const avgWinR = wins.length > 0 ? grossWinR / wins.length : 0;
	const avgLossR = losses.length > 0 ? grossLossR / losses.length : 0;
	const payoffRatio =
		avgLossR > 0 ? Number((avgWinR / avgLossR).toFixed(2)) : null;

	const sortedChron = [...outcomes].sort((a, b) =>
		a.entrySession.localeCompare(b.entrySession),
	);
	let cumR = 0;
	let peakR = 0;
	let maxDrawdownR = 0;
	for (const item of sortedChron) {
		cumR += item.netR;
		peakR = Math.max(peakR, cumR);
		maxDrawdownR = Math.max(maxDrawdownR, peakR - cumR);
	}

	const byPlaybook = emptyByPlaybook()!;
	for (const pb of ["vcp_breakout", "support_reclaim"] as const) {
		const group = outcomes.filter((o) => o.playbook === pb);
		if (group.length > 0) {
			const gWins = group.filter((o) => o.netR > 0).length;
			byPlaybook[pb] = {
				count: group.length,
				winRatePct: Number(((gWins / group.length) * 100).toFixed(1)),
				avgNetR: Number(
					(group.reduce((s, o) => s + o.netR, 0) / group.length).toFixed(2),
				),
			};
		}
	}

	const avg = (fn: (o: CryptoReplayOutcome) => number) =>
		Number(
			(
				outcomes.reduce((sum, item) => sum + fn(item), 0) / outcomes.length
			).toFixed(2),
		);

	return {
		windowDays,
		totalSignals: outcomes.length,
		wins: wins.length,
		winRatePct,
		avgNetR: avg((o) => o.netR),
		avgMfeR: avg((o) => o.mfeR),
		avgMaeR: avg((o) => o.maeR),
		profitFactor,
		payoffRatio,
		maxDrawdownR: Number(maxDrawdownR.toFixed(2)),
		insufficientSample,
		btcBenchmarkReturnPct,
		edge5dWinRatePct,
		throttleMultiplier,
		byPlaybook,
	};
}
