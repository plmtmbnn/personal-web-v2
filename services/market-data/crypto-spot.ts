import { redis } from "@/lib/core/redis";
import { BROWSER_USER_AGENT } from "./http";
import type { CryptoDailyBar } from "@/features/utils/stock-tools/crypto-explorer/types";

const BINANCE_VISION_BASE = "https://data-api.binance.vision/api/v3";
const TICKERS_CACHE_KEY = "crypto:market:tickers:v1";
const KLINES_CACHE_PREFIX = "crypto:klines:1d:v1:";

export interface BinanceSpotTicker24h {
	symbol: string; // e.g. "BTCUSDT"
	baseSymbol: string; // e.g. "BTC"
	lastPrice: number;
	openPrice: number;
	highPrice: number;
	lowPrice: number;
	priceChangePct: number;
	weightedAvgPrice: number;
	quoteVolumeUsd: number;
	tradesCount: number;
	bidPrice: number;
	bidQty: number;
	askPrice: number;
	askQty: number;
}

interface RawBinanceTicker24h {
	symbol?: string;
	lastPrice?: string;
	openPrice?: string;
	highPrice?: string;
	lowPrice?: string;
	priceChangePercent?: string;
	weightedAvgPrice?: string;
	quoteVolume?: string;
	count?: number;
	bidPrice?: string;
	bidQty?: string;
	askPrice?: string;
	askQty?: string;
}

async function fetchJsonWithRetry<T>(
	url: string,
	timeoutMs = 8000,
): Promise<T | null> {
	const maxAttempts = 2;
	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		try {
			const res = await fetch(url, {
				headers: {
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				cache: "no-store",
				signal: AbortSignal.timeout(timeoutMs),
			});
			if (res.ok) {
				return (await res.json()) as T;
			}
			const retryable = res.status === 429 || res.status >= 500;
			if (!retryable || attempt === maxAttempts - 1) return null;
		} catch {
			if (attempt === maxAttempts - 1) return null;
		}
		if (process.env.NODE_ENV !== "test") {
			await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
		}
	}
	return null;
}

function parseSpotTicker(
	raw: RawBinanceTicker24h,
): BinanceSpotTicker24h | null {
	const pair = raw.symbol ?? "";
	if (!pair.endsWith("USDT") || pair.length <= 4) return null;
	const baseSymbol = pair.slice(0, -4);
	if (
		baseSymbol.endsWith("UP") ||
		baseSymbol.endsWith("DOWN") ||
		baseSymbol.endsWith("BULL") ||
		baseSymbol.endsWith("BEAR")
	) {
		return null;
	}

	const lastPrice = Number(raw.lastPrice);
	const quoteVolumeUsd = Number(raw.quoteVolume);
	if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
	if (!Number.isFinite(quoteVolumeUsd) || quoteVolumeUsd < 0) return null;

	return {
		symbol: pair,
		baseSymbol,
		lastPrice,
		openPrice: Number(raw.openPrice) || lastPrice,
		highPrice: Number(raw.highPrice) || lastPrice,
		lowPrice: Number(raw.lowPrice) || lastPrice,
		priceChangePct: Number(raw.priceChangePercent) || 0,
		weightedAvgPrice: Number(raw.weightedAvgPrice) || lastPrice,
		quoteVolumeUsd,
		tradesCount: Number(raw.count) || 0,
		bidPrice: Number(raw.bidPrice) || 0,
		bidQty: Number(raw.bidQty) || 0,
		askPrice: Number(raw.askPrice) || 0,
		askQty: Number(raw.askQty) || 0,
	};
}

export async function fetchBinanceVisionTickers(
	forceRefresh = false,
): Promise<Map<string, BinanceSpotTicker24h>> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<BinanceSpotTicker24h[] | string>(
				TICKERS_CACHE_KEY,
			);
			if (cached) {
				const list: BinanceSpotTicker24h[] =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				if (Array.isArray(list) && list.length > 0) {
					return new Map(list.map((item) => [item.baseSymbol, item]));
				}
			}
		} catch {
			// Fall through to live fetch
		}
	}

	const rawList = await fetchJsonWithRetry<RawBinanceTicker24h[]>(
		`${BINANCE_VISION_BASE}/ticker/24hr`,
		10_000,
	);
	if (!Array.isArray(rawList)) return new Map();

	const parsed: BinanceSpotTicker24h[] = [];
	for (const item of rawList) {
		const ticker = parseSpotTicker(item);
		if (ticker && ticker.quoteVolumeUsd >= 1_000_000) {
			parsed.push(ticker);
		}
	}

	if (parsed.length > 0) {
		try {
			await redis.set(TICKERS_CACHE_KEY, JSON.stringify(parsed), { ex: 300 });
		} catch {
			// Non-fatal cache write error
		}
	}

	return new Map(parsed.map((item) => [item.baseSymbol, item]));
}

export async function fetchBinanceVisionSingleTicker(
	baseSymbol: string,
): Promise<BinanceSpotTicker24h | null> {
	const clean = baseSymbol.trim().toUpperCase().replace(/USDT$/, "");
	if (!/^[A-Z0-9]{1,15}$/.test(clean)) return null;
	const raw = await fetchJsonWithRetry<RawBinanceTicker24h>(
		`${BINANCE_VISION_BASE}/ticker/24hr?symbol=${encodeURIComponent(`${clean}USDT`)}`,
		6000,
	);
	return raw ? parseSpotTicker(raw) : null;
}

export async function fetchBinanceVisionKlines(
	baseSymbol: string,
	limit = 260,
	forceRefresh = false,
): Promise<CryptoDailyBar[]> {
	const clean = baseSymbol.trim().toUpperCase().replace(/USDT$/, "");
	if (!/^[A-Z0-9]{1,15}$/.test(clean)) return [];

	const cacheKey = `${KLINES_CACHE_PREFIX}${clean}`;
	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoDailyBar[] | string>(cacheKey);
			if (cached) {
				const bars: CryptoDailyBar[] =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				if (Array.isArray(bars) && bars.length >= Math.min(30, limit)) {
					return bars.slice(-limit);
				}
			}
		} catch {
			// Fall through to live fetch
		}
	}

	const url = `${BINANCE_VISION_BASE}/klines?symbol=${encodeURIComponent(`${clean}USDT`)}&interval=1d&limit=${Math.min(365, Math.max(limit, 260))}`;
	const raw = await fetchJsonWithRetry<unknown[][]>(url, 8000);
	if (!Array.isArray(raw) || raw.length === 0) return [];

	const bars: CryptoDailyBar[] = [];
	for (const row of raw) {
		if (!Array.isArray(row) || row.length < 11) continue;
		const openTimeMs = Number(row[0]);
		const open = Number(row[1]);
		const high = Number(row[2]);
		const low = Number(row[3]);
		const close = Number(row[4]);
		const volumeBase = Number(row[5]);
		const quoteVolumeUsd = Number(row[7]);
		const tradesCount = Number(row[8]) || 0;
		const takerBuyQuoteUsd = Number(row[10]) || 0;

		if (
			!Number.isFinite(openTimeMs) ||
			!Number.isFinite(open) ||
			!Number.isFinite(high) ||
			!Number.isFinite(low) ||
			!Number.isFinite(close) ||
			close <= 0
		) {
			continue;
		}

		const session = new Date(openTimeMs).toISOString().slice(0, 10);
		const clampedTakerBuy = Math.min(
			quoteVolumeUsd,
			Math.max(0, takerBuyQuoteUsd),
		);
		const takerSellQuoteUsd = Math.max(0, quoteVolumeUsd - clampedTakerBuy);
		const takerBuySharePct =
			quoteVolumeUsd > 0
				? Number(((clampedTakerBuy / quoteVolumeUsd) * 100).toFixed(2))
				: 50;

		bars.push({
			session,
			open,
			high,
			low,
			close,
			volumeBase: Number.isFinite(volumeBase) ? volumeBase : 0,
			quoteVolumeUsd: Number.isFinite(quoteVolumeUsd) ? quoteVolumeUsd : 0,
			tradesCount,
			takerBuyQuoteUsd: clampedTakerBuy,
			takerBuySharePct,
			netTakerDeltaUsd: clampedTakerBuy - takerSellQuoteUsd,
		});
	}

	if (bars.length > 0) {
		try {
			await redis.set(cacheKey, JSON.stringify(bars), { ex: 3600 });
		} catch {
			// Non-fatal cache write error
		}
	}

	return bars.slice(-limit);
}
