import { redis } from "@/lib/core/redis";
import { getCachedInvestmentCompass } from "@/features/investment/actions";
import { getCryptoPosture } from "@/features/investment/lib/crypto-posture";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoDailyBar,
	CryptoDevelopingCandidate,
	CryptoPerpSnapshot,
	CryptoReplayOutcome,
	CryptoResearch,
	CryptoScanResponse,
	CryptoSwingCandidate,
	CryptoTokenomicsMeta,
	CryptoUniverseBreadth,
} from "@/features/utils/stock-tools/crypto-explorer/types";
import {
	buildCryptoCandidateFromResearch,
	DILUTION_OVERHANG_RATIO,
	detectLeverageTrap,
	evaluateCryptoResearch,
	replayCryptoSignals,
	summarizeCryptoReplay,
} from "@/features/utils/stock-tools/crypto-explorer/utils/crypto-research";
import {
	type BinanceSpotTicker24h,
	fetchBinanceVisionKlines,
	fetchBinanceVisionSingleTicker,
	fetchBinanceVisionTickers,
} from "./crypto-spot";
import { fetchCryptoPerpMetrics } from "./crypto-derivatives";
import {
	fetchCryptoUniverseMeta,
	isEligibleCryptoSymbol,
	resolveCryptoCategory,
} from "./crypto-universe";

const SCAN_CACHE_KEY = "crypto:research:scan:v1";
const SCAN_BACKUP_KEY = "crypto:research:scan:backup:v1";
const REPLAY_SUMMARY_KEY = "crypto:research:replay:v1";
const MIN_UNIVERSE_24H_VOL_USD = 15_000_000;
const MAX_UNIVERSE_COINS = 55;

export async function readCachedCryptoScan(
	allowBackup = true,
): Promise<CryptoScanResponse | null> {
	const keys = allowBackup
		? [SCAN_CACHE_KEY, SCAN_BACKUP_KEY]
		: [SCAN_CACHE_KEY];
	for (const key of keys) {
		try {
			const cached = await redis.get<CryptoScanResponse | string>(key);
			if (!cached) continue;
			const parsed: CryptoScanResponse =
				typeof cached === "string" ? JSON.parse(cached) : cached;
			if (parsed && Array.isArray(parsed.assets) && parsed.assets.length > 0) {
				return parsed;
			}
		} catch {
			// Try next cache tier
		}
	}
	return null;
}

export interface CryptoReplayStatsSummary {
	sampleSize: number;
	winRatePct: number;
	avgWinR: number;
	avgLossR: number;
	expectancyR: number;
	asOfSession: string;
}

export async function readCryptoOutcomeSummary(): Promise<CryptoReplayStatsSummary | null> {
	try {
		const raw = await redis.get<CryptoReplayStatsSummary | string>(
			REPLAY_SUMMARY_KEY,
		);
		if (!raw) return null;
		const parsed = (
			typeof raw === "string" ? JSON.parse(raw) : raw
		) as CryptoReplayStatsSummary;
		return parsed &&
			typeof parsed.sampleSize === "number" &&
			parsed.sampleSize > 0
			? parsed
			: null;
	} catch {
		return null;
	}
}

function buildCryptoAssetRow(input: {
	symbol: string;
	ticker: BinanceSpotTicker24h;
	bars: CryptoDailyBar[];
	research: CryptoResearch;
	perp?: CryptoPerpSnapshot | null;
	meta?: CryptoTokenomicsMeta | null;
}): CryptoAsset {
	const { symbol, ticker, bars, research, perp, meta } = input;
	const latestBar = bars.at(-1);
	const spotTakerBuy24hPct = latestBar?.takerBuySharePct ?? null;
	const last5 = bars.slice(-5);
	const spotNetDelta5dUsd =
		last5.length > 0
			? Math.round(last5.reduce((sum, b) => sum + b.netTakerDeltaUsd, 0))
			: null;

	const bidNotional = ticker.bidPrice * ticker.bidQty;
	const askNotional = ticker.askPrice * ticker.askQty;
	const totalL1 = bidNotional + askNotional;
	const bidAskImbalancePct =
		totalL1 > 0 ? Math.round((bidNotional / totalL1) * 100) : 50;

	const mid =
		ticker.bidPrice > 0 && ticker.askPrice > 0
			? (ticker.bidPrice + ticker.askPrice) / 2
			: ticker.lastPrice;
	const spreadBps =
		mid > 0 && ticker.askPrice >= ticker.bidPrice && ticker.bidPrice > 0
			? Number(
					(((ticker.askPrice - ticker.bidPrice) / mid) * 10_000).toFixed(2),
				)
			: 0;

	const vwap24h =
		ticker.weightedAvgPrice > 0 ? ticker.weightedAvgPrice : ticker.lastPrice;
	const closeToVwapPct =
		vwap24h > 0
			? Number((((ticker.lastPrice - vwap24h) / vwap24h) * 100).toFixed(2))
			: 0;

	const mcapToFdvRatio = meta?.mcapToFdvRatio ?? null;
	const hasDilutionOverhang =
		mcapToFdvRatio != null && mcapToFdvRatio < DILUTION_OVERHANG_RATIO;
	const hasLeverageTrap = detectLeverageTrap({
		fundingRate8hPct: perp?.fundingRate8hPct ?? null,
		spotTakerBuyPct: spotTakerBuy24hPct,
	});

	const history10d = bars.slice(-10).map((b) => ({
		d: b.session,
		c: b.close,
		h: b.high,
		l: b.low,
		volUsd: Math.round(b.quoteVolumeUsd),
		netDeltaUsd: Math.round(b.netTakerDeltaUsd),
		takerBuyPct: b.takerBuySharePct,
	}));

	return {
		symbol,
		pair: ticker.symbol,
		name: meta?.name ?? symbol,
		category: meta?.category ?? resolveCryptoCategory(symbol),
		price: ticker.lastPrice,
		open24h: ticker.openPrice,
		high24h: ticker.highPrice,
		low24h: ticker.lowPrice,
		change24hPct: Number(ticker.priceChangePct.toFixed(2)),
		vwap24h,
		closeToVwapPct,
		quoteVolume24hUsd: Math.round(ticker.quoteVolumeUsd),
		tradesCount24h: ticker.tradesCount,
		avgTradeUsd24h:
			ticker.tradesCount > 0
				? Math.round(ticker.quoteVolumeUsd / ticker.tradesCount)
				: 0,
		bidPrice: ticker.bidPrice,
		bidQty: ticker.bidQty,
		askPrice: ticker.askPrice,
		askQty: ticker.askQty,
		bidAskImbalancePct,
		spreadBps,
		spotTakerBuy24hPct,
		spotNetDelta5dUsd,
		rvol30d: research.rvol30d,
		return30dPct: research.return30dPct,
		rsVsBtc30dPct: research.rsVsBtc30dPct,
		fundingRate8hPct: perp?.fundingRate8hPct ?? null,
		openInterestUsd: perp?.openInterestUsd ?? null,
		markOracleBasisPct: perp?.markOracleBasisPct ?? null,
		perpProvider: perp?.provider ?? null,
		marketCapUsd: meta?.marketCapUsd ?? null,
		fdvUsd: meta?.fdvUsd ?? null,
		mcapToFdvRatio,
		marketCapRank: meta?.marketCapRank ?? null,
		hasDilutionOverhang,
		hasLeverageTrap,
		setupState: research.state,
		playbook: research.playbook,
		qualityScore: research.pillars.total,
		history10d,
	};
}

export async function runCryptoScan(
	forceRefresh = false,
): Promise<CryptoScanResponse> {
	if (!forceRefresh) {
		const cached = await readCachedCryptoScan(false);
		if (cached) return cached;
	}

	const [tickersMap, perpMap, universeMap, compassData] = await Promise.all([
		fetchBinanceVisionTickers(forceRefresh),
		fetchCryptoPerpMetrics(forceRefresh),
		fetchCryptoUniverseMeta(forceRefresh),
		getCachedInvestmentCompass().catch(() => null),
	]);

	const compassCondition: CryptoCompassCondition | null =
		getCryptoPosture(compassData);

	// Build eligible Top ~55 liquid universe: CoinGecko Top 100 x Binance USDT >= $15M vol
	const selectedSymbols: string[] = [];
	const seen = new Set<string>();

	for (const sym of ["BTC", "ETH"]) {
		if (tickersMap.has(sym)) {
			selectedSymbols.push(sym);
			seen.add(sym);
		}
	}

	for (const [sym] of universeMap) {
		if (selectedSymbols.length >= MAX_UNIVERSE_COINS) break;
		if (seen.has(sym) || !isEligibleCryptoSymbol(sym)) continue;
		const ticker = tickersMap.get(sym);
		if (ticker && ticker.quoteVolumeUsd >= MIN_UNIVERSE_24H_VOL_USD) {
			selectedSymbols.push(sym);
			seen.add(sym);
		}
	}

	// Fill remaining slots up to MAX_UNIVERSE_COINS using top 24H volume Binance USDT pairs
	if (selectedSymbols.length < 35) {
		const byVol = [...tickersMap.values()]
			.filter(
				(t) =>
					!seen.has(t.baseSymbol) &&
					isEligibleCryptoSymbol(t.baseSymbol) &&
					t.quoteVolumeUsd >= MIN_UNIVERSE_24H_VOL_USD,
			)
			.sort((a, b) => b.quoteVolumeUsd - a.quoteVolumeUsd);
		for (const item of byVol) {
			if (selectedSymbols.length >= MAX_UNIVERSE_COINS) break;
			selectedSymbols.push(item.baseSymbol);
			seen.add(item.baseSymbol);
		}
	}

	const btcBars = await fetchBinanceVisionKlines("BTC", 260, forceRefresh);
	const barsBySymbol = new Map<string, CryptoDailyBar[]>();
	if (btcBars.length > 0) barsBySymbol.set("BTC", btcBars);

	const remaining = selectedSymbols.filter((s) => s !== "BTC");
	const batchSize = 10;
	for (let i = 0; i < remaining.length; i += batchSize) {
		const batch = remaining.slice(i, i + batchSize);
		await Promise.all(
			batch.map(async (sym) => {
				const klines = await fetchBinanceVisionKlines(sym, 260, forceRefresh);
				if (klines.length > 0) {
					barsBySymbol.set(sym, klines);
				}
			}),
		);
	}

	const assets: CryptoAsset[] = [];
	const candidates: CryptoSwingCandidate[] = [];
	const developing: CryptoDevelopingCandidate[] = [];
	const allReplayOutcomes: CryptoReplayOutcome[] = [];
	const asOf = new Date().toISOString();

	let advancers24h = 0;
	let decliners24h = 0;
	let aboveSma50 = 0;
	let aboveSma200 = 0;
	let outperformingBtc30d = 0;

	for (let i = 0; i < selectedSymbols.length; i++) {
		const sym = selectedSymbols[i];
		const ticker = tickersMap.get(sym);
		const bars = barsBySymbol.get(sym);
		if (!ticker || !bars || bars.length === 0) continue;

		const meta = universeMap.get(sym) ?? null;
		const perp = perpMap.get(sym) ?? null;
		const category = meta?.category ?? resolveCryptoCategory(sym);

		const research = evaluateCryptoResearch({
			symbol: sym,
			category,
			bars,
			btcBars,
			vwap24h: ticker.weightedAvgPrice,
			perp,
			tokenomics: meta,
			compass: compassCondition,
			retrievedAt: asOf,
		});

		const asset = buildCryptoAssetRow({
			symbol: sym,
			ticker,
			bars,
			research,
			perp,
			meta,
		});
		assets.push(asset);

		if (asset.change24hPct > 0) advancers24h++;
		else if (asset.change24hPct < 0) decliners24h++;
		if (research.sma50 != null && research.close > research.sma50) aboveSma50++;
		if (research.sma200 != null && research.close > research.sma200)
			aboveSma200++;
		if (sym !== "BTC" && (research.rsVsBtc30dPct ?? -1) > 0)
			outperformingBtc30d++;

		const built = buildCryptoCandidateFromResearch({
			name: asset.name,
			research,
			bars,
			perp,
			tokenomics: meta,
		});
		if (built.confirmed) candidates.push(built.confirmed);
		if (built.developing) developing.push(built.developing);

		if (i < 35) {
			allReplayOutcomes.push(
				...replayCryptoSignals(sym, category, bars, btcBars, 20),
			);
		}
	}

	candidates.sort(
		(a, b) =>
			b.qualityScore - a.qualityScore || b.netRAtEntryHigh - a.netRAtEntryHigh,
	);
	developing.sort(
		(a, b) =>
			b.qualityScore - a.qualityScore ||
			a.distanceToTriggerPct - b.distanceToTriggerPct,
	);
	assets.sort(
		(a, b) =>
			b.qualityScore - a.qualityScore ||
			b.quoteVolume24hUsd - a.quoteVolume24hUsd,
	);

	const breadth: CryptoUniverseBreadth = {
		total: assets.length,
		advancers24h,
		decliners24h,
		aboveSma50,
		aboveSma200,
		outperformingBtc30d,
	};

	const response: CryptoScanResponse = {
		asOf,
		universeCount: assets.length,
		compassCondition,
		breadth,
		replay: summarizeCryptoReplay(allReplayOutcomes, 20, btcBars),
		candidates: candidates.slice(0, 6),
		developing: developing.slice(0, 6),
		assets,
	};

	if (assets.length > 0) {
		try {
			const replaySummary = response.replay;
			const resolvedSession =
				allReplayOutcomes
					.map((o) => o.entrySession)
					.filter(Boolean)
					.sort()
					.at(-1) ?? asOf.slice(0, 10);
			const winRs = allReplayOutcomes
				.filter((o) => o.netR > 0)
				.map((o) => o.netR);
			const lossRs = allReplayOutcomes
				.filter((o) => o.netR <= 0)
				.map((o) => Math.abs(o.netR));
			const avgWinR =
				winRs.length > 0
					? Number((winRs.reduce((s, r) => s + r, 0) / winRs.length).toFixed(2))
					: 0;
			const avgLossR =
				lossRs.length > 0
					? Number(
							(lossRs.reduce((s, r) => s + r, 0) / lossRs.length).toFixed(2),
						)
					: 0;
			const summaryPayload: CryptoReplayStatsSummary | null =
				replaySummary.totalSignals > 0 &&
				replaySummary.winRatePct != null &&
				replaySummary.avgNetR != null
					? {
							sampleSize: replaySummary.totalSignals,
							winRatePct: replaySummary.winRatePct,
							avgWinR,
							avgLossR,
							expectancyR: replaySummary.avgNetR,
							asOfSession: resolvedSession,
						}
					: null;
			await Promise.all([
				redis.set(SCAN_CACHE_KEY, JSON.stringify(response), { ex: 1800 }),
				redis.set(SCAN_BACKUP_KEY, JSON.stringify(response), { ex: 86_400 }),
				summaryPayload
					? redis.set(REPLAY_SUMMARY_KEY, JSON.stringify(summaryPayload), {
							ex: 86_400,
						})
					: Promise.resolve(),
			]);
		} catch {
			// Non-fatal
		}
	}

	return response;
}

export async function inspectSingleCryptoSymbol(
	rawSymbol: string,
	forceRefresh = false,
): Promise<{
	asset: CryptoAsset;
	research: CryptoResearch;
	replayOutcomes: CryptoReplayOutcome[];
	compassCondition: CryptoCompassCondition | null;
} | null> {
	const symbol = rawSymbol.trim().toUpperCase().replace(/USDT$/, "");
	if (!/^[A-Z0-9]{1,15}$/.test(symbol) || !isEligibleCryptoSymbol(symbol)) {
		return null;
	}

	const [tickersMap, perpMap, universeMap, compassData] = await Promise.all([
		fetchBinanceVisionTickers(forceRefresh),
		fetchCryptoPerpMetrics(forceRefresh),
		fetchCryptoUniverseMeta(forceRefresh),
		getCachedInvestmentCompass().catch(() => null),
	]);

	const ticker =
		tickersMap.get(symbol) ?? (await fetchBinanceVisionSingleTicker(symbol));
	if (!ticker) return null;

	const [bars, btcBars] = await Promise.all([
		fetchBinanceVisionKlines(symbol, 365, forceRefresh),
		symbol === "BTC"
			? Promise.resolve([] as CryptoDailyBar[])
			: fetchBinanceVisionKlines("BTC", 365, forceRefresh),
	]);
	if (bars.length === 0) return null;

	const effectiveBtcBars = symbol === "BTC" ? bars : btcBars;
	const meta = universeMap.get(symbol) ?? null;
	const perp = perpMap.get(symbol) ?? null;
	const compassCondition = getCryptoPosture(compassData);
	const category = meta?.category ?? resolveCryptoCategory(symbol);

	const research = evaluateCryptoResearch({
		symbol,
		category,
		bars,
		btcBars: effectiveBtcBars,
		vwap24h: ticker.weightedAvgPrice,
		perp,
		tokenomics: meta,
		compass: compassCondition,
	});

	const asset = buildCryptoAssetRow({
		symbol,
		ticker,
		bars,
		research,
		perp,
		meta,
	});

	const replayOutcomes = replayCryptoSignals(
		symbol,
		category,
		bars,
		effectiveBtcBars,
		30,
	);

	return {
		asset,
		research,
		replayOutcomes,
		compassCondition,
	};
}

export async function syncCryptoResearch(): Promise<{
	state: "synced" | "failed";
	universeCount: number;
	confirmedCount: number;
}> {
	try {
		const res = await runCryptoScan(true);
		return {
			state: res.universeCount > 0 ? "synced" : "failed",
			universeCount: res.universeCount,
			confirmedCount: res.candidates.length,
		};
	} catch (e) {
		console.warn("[CryptoResearch] Pre-warm sync failed:", e);
		return { state: "failed", universeCount: 0, confirmedCount: 0 };
	}
}
