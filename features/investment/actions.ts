import { jakartaDate } from "@/services/market-data/provenance";
import { applyMarketProvenance } from "./lib/provenance";
import { redis, CACHE_KEYS } from "@/lib/core/redis";
import { revalidatePath, unstable_cache } from "next/cache";
import { z } from "zod";
import type {
	CryptoFearAndGreedResponse,
	InvestmentCompassData,
	CryptoOnChainSnapshot,
	IhsgForeignFlowSnapshot,
} from "./types";
import { INSTRUMENTS } from "./data/instruments";
import {
	FRED_SERIES,
	quoteIsCurrent,
	registeredQuotes,
	registeredMacro,
} from "@/services/market-data/registry";
import { fetchIndonesiaMacro } from "@/services/market-data/indonesia-macro";
import {
	fetchCnbcQuotes,
	fetchYahooQuote,
	fetchCryptoGlobal,
} from "@/services/market-data";
import { fetchFredSeries } from "@/services/market-data/fred";
import { getOrFetchHistory } from "@/services/market-data/history";
import { fetchStablecoinSupply30d } from "@/services/market-data/defillama";
import { fetchOkxCryptoMetrics } from "@/services/market-data/okx";
import { fetchCrossVenuePerpBenchmarks } from "@/services/market-data/crypto-derivatives";
import { readCryptoOutcomeSummary } from "@/services/market-data/crypto-research-store";
import { fetchPolymarketFedExpectations } from "@/services/market-data/polymarket";
import {
	readIdxOutcomeSummary,
	readIdxResearch,
} from "@/services/market-data/idx-research-store";
import { computeCompass } from "./lib/engine";
import { seriesDeltaByDays } from "./lib/indicators";
import type {
	MarketQuote,
	MacroSeries,
	PriceHistorySeries,
	CryptoFlowsSnapshot,
	CryptoGlobalSnapshot,
} from "@/services/market-data/types";
import { fetchBitcoinMvrvObservation } from "@/services/market-data/onchain";
import {
	fetchIdxIndexSummary,
	fetchIhsgForeignFlow,
} from "@/services/market-data/idx-flows";
import { join } from "node:path";

/**
 * Fetch Crypto Fear and Greed Index from Alternative.me (Free API, 30 days history)
 */
async function getCryptoFearAndGreedData(): Promise<CryptoFearAndGreedResponse | null> {
	const url = "https://api.alternative.me/fng/?limit=30";

	try {
		const response = await fetch(url, {
			next: { revalidate: 3600 }, // Cache for 1 hour
			headers: {
				Accept: "application/json",
			},
		});

		if (!response.ok) {
			console.error(
				`Crypto Fear and Greed API error: ${response.status} - ${response.statusText}`,
			);
			return null;
		}

		const data = await response.json();
		if (!data?.data || !Array.isArray(data.data)) {
			console.error("Crypto Fear and Greed API: Invalid response structure");
			return null;
		}

		return {
			...(data as CryptoFearAndGreedResponse),
			origin: "live",
			retrievedAt: new Date().toISOString(),
		};
	} catch (error) {
		console.error("Crypto Fear and Greed fetch failed:", error);
		return null;
	}
}

/**
 * Retrieves market quotes by fetching them from CNBC & Yahoo and caching in Redis.
 */
async function getMarketQuotes(
	forceRefresh: boolean,
	failures: Record<string, string> = {},
): Promise<{ quotes: Record<string, MarketQuote>; sourceOk: boolean }> {
	const cacheKey = CACHE_KEYS.MARKET_QUOTES;
	const backupKey = CACHE_KEYS.MARKET_QUOTES_BACKUP;

	if (!forceRefresh) {
		try {
			const cachedRaw = await redis.get<Record<string, MarketQuote> | string>(
				cacheKey,
			);
			if (cachedRaw) {
				const cached: Record<string, MarketQuote> =
					typeof cachedRaw === "string" ? JSON.parse(cachedRaw) : cachedRaw;
				if (cached && Object.keys(cached).length > 0) {
					const quotes = Object.fromEntries(
						Object.entries(registeredQuotes(cached)).map(([id, q]) => [
							id,
							{ ...q, origin: q.origin === "backup" ? "backup" : "cache" },
						]),
					) as Record<string, MarketQuote>;
					const freshCached = Object.values(quotes).filter(
						(q) => q.origin !== "backup",
					).length;
					return {
						quotes,
						sourceOk: freshCached >= Math.round(INSTRUMENTS.length * 0.5),
					};
				}
			}
		} catch (e) {
			console.warn("[Investment] Quotes cache read failed:", e);
		}
	}

	try {
		// Group symbols by provider
		const cnbcSymbols = INSTRUMENTS.filter((i) => Boolean(i.cnbc)).map(
			(i) => i.cnbc!,
		);

		// Fetch CNBC batch with safe error fallback
		const cnbcQuotes = await fetchCnbcQuotes(cnbcSymbols, {
			revalidate: 60, // 1 min ISR baseline
			fresh: forceRefresh,
		}).catch((e) => {
			console.warn("[Investment] CNBC batch fetch failed:", e);
			return new Map<string, MarketQuote>();
		});

		// Fetch Yahoo missing symbols in parallel:
		// Covers instruments without CNBC identifier (e.g. IHSG) OR any symbol CNBC failed to resolve
		const yahooInsts = INSTRUMENTS.filter(
			(inst) =>
				Boolean(inst.yahoo) &&
				(!inst.cnbc || !quoteIsCurrent(inst.id, cnbcQuotes.get(inst.cnbc))),
		);

		const yahooPromises = yahooInsts.map(async (inst) => {
			try {
				const quote = await fetchYahooQuote(inst.yahoo!, {
					revalidate: 60,
					fresh: forceRefresh,
				});
				return { id: inst.id, quote };
			} catch (e) {
				console.warn(`[Investment] Yahoo fallback failed for ${inst.id}`, e);
				failures[inst.id] =
					e instanceof Error && /429/.test(e.message)
						? "Yahoo rate limit (HTTP 429)"
						: "Yahoo quote request failed";
				return { id: inst.id, quote: null };
			}
		});

		const yahooResults = await Promise.all(yahooPromises);

		// Map to our internal IDs
		const quotesRecord: Record<string, MarketQuote> = {};
		for (const inst of INSTRUMENTS) {
			let q: MarketQuote | null | undefined;
			if (inst.cnbc) {
				q = cnbcQuotes.get(inst.cnbc);
			}
			if ((!q || !quoteIsCurrent(inst.id, q)) && inst.yahoo) {
				q = yahooResults.find((y) => y.id === inst.id)?.quote;
			}
			if (q && quoteIsCurrent(inst.id, q)) {
				quotesRecord[inst.id] = {
					...q,
					origin: "live",
					retrievedAt: new Date().toISOString(),
				};
			}
		}

		let existingBackup: Record<string, MarketQuote> = {};
		try {
			const rawBackup = await redis.get<Record<string, MarketQuote> | string>(
				backupKey,
			);
			if (rawBackup) {
				existingBackup =
					typeof rawBackup === "string" ? JSON.parse(rawBackup) : rawBackup;
			}
		} catch (e) {
			console.warn("[Investment] Failed reading quotes backup for merge:", e);
		}

		const mergedQuotes = {
			...Object.fromEntries(
				Object.entries(registeredQuotes(existingBackup)).map(([id, q]) => [
					id,
					{ ...q, origin: "backup" as const },
				]),
			),
			...quotesRecord,
		};
		const freshCount = Object.keys(quotesRecord).length;
		const totalMergedCount = Object.keys(mergedQuotes).length;

		if (totalMergedCount > 0) {
			// Update cache with merged state so stale items don't disappear prematurely
			await redis.set(cacheKey, JSON.stringify(mergedQuotes), { ex: 300 }); // 5 min TTL
			// Update permanent backup
			await redis.set(backupKey, JSON.stringify(mergedQuotes));

			// sourceOk is true if we got healthy fresh data (> 50% of expected symbols)
			const isComprehensive =
				freshCount >= Math.round(INSTRUMENTS.length * 0.5);
			return { quotes: mergedQuotes, sourceOk: isComprehensive };
		}
	} catch (e) {
		console.warn("[Investment] Live quotes fetch failed:", e);
	}

	// Fallback to backup
	try {
		const backup = await redis.get<Record<string, MarketQuote> | string>(
			backupKey,
		);
		if (backup) {
			const parsed: Record<string, MarketQuote> =
				typeof backup === "string" ? JSON.parse(backup) : backup;
			if (parsed && Object.keys(parsed).length > 0) {
				return {
					quotes: Object.fromEntries(
						Object.entries(registeredQuotes(parsed)).map(([id, q]) => [
							id,
							{ ...q, origin: "backup" },
						]),
					),
					sourceOk: false,
				}; // false = using stale backup
			}
		}
	} catch (e) {
		console.warn("[Investment] Quotes backup read failed:", e);
	}

	return { quotes: {}, sourceOk: false };
}

const cryptoGlobalCacheSchema = z.object({
	totalMarketCapUsd: z.number(),
	totalVolumeUsd: z.number(),
	marketCapChange24hPct: z.number(),
	btcDominance: z.number(),
	ethDominance: z.number(),
	updatedAt: z.number(),
	retrievedAt: z.string().optional(),
});

async function readCryptoGlobalCache(
	key: string,
	origin: "cache" | "backup",
): Promise<CryptoGlobalSnapshot | null> {
	const raw = await redis.get<unknown>(key);
	const data = cryptoGlobalCacheSchema.safeParse(
		typeof raw === "string" ? JSON.parse(raw) : raw,
	);
	return data.success ? { ...data.data, origin } : null;
}

async function getCryptoGlobalData(
	forceRefresh: boolean,
): Promise<{ data: CryptoGlobalSnapshot | null; sourceOk: boolean }> {
	const cacheKey = CACHE_KEYS.CRYPTO_GLOBAL;
	const backupKey = CACHE_KEYS.CRYPTO_GLOBAL_BACKUP;

	if (!forceRefresh) {
		try {
			const cached = await readCryptoGlobalCache(cacheKey, "cache");
			if (cached) return { data: cached, sourceOk: true };
		} catch (e) {
			console.warn("[Investment] Crypto Global cache read failed:", e);
		}
	}

	try {
		const globalData = await fetchCryptoGlobal({
			revalidate: 600, // 10 min ISR
			fresh: forceRefresh,
		});
		if (globalData) {
			const snapshot: CryptoGlobalSnapshot = {
				...globalData,
				origin: "live",
				retrievedAt: new Date().toISOString(),
			};
			await redis.set(cacheKey, JSON.stringify(snapshot), { ex: 900 }); // 15 min TTL
			await redis.set(backupKey, JSON.stringify(snapshot));
			return { data: snapshot, sourceOk: true };
		}
	} catch (e) {
		console.warn("[Investment] Live Crypto Global fetch failed:", e);
	}

	try {
		const backup = await readCryptoGlobalCache(backupKey, "backup");
		if (backup) return { data: backup, sourceOk: false };
	} catch (e) {
		console.warn("[Investment] Crypto Global backup read failed:", e);
	}

	return { data: null, sourceOk: false };
}

/**
 * Retrieves core macro indicators from FRED.
 */
async function getMacroData(
	forceRefresh: boolean,
	failures: Record<string, string> = {},
	asOf?: string,
): Promise<{ data: Record<string, MacroSeries>; sourceOk: boolean }> {
	const cacheKey = `${CACHE_KEYS.MACRO_FRED}:v5`;
	const backupKey = `${CACHE_KEYS.MACRO_FRED_BACKUP}:v5`;

	if (!forceRefresh) {
		try {
			const cached = await redis.get<Record<string, MacroSeries>>(cacheKey);
			if (
				cached &&
				FRED_SERIES.every((config) => cached[config.id]?.data?.length)
			) {
				return {
					data: Object.fromEntries(
						Object.entries(registeredMacro(cached)).map(([id, series]) => [
							id,
							{
								...series,
								origin: series.origin === "backup" ? "backup" : "cache",
							},
						]),
					),
					sourceOk: true,
				};
			}
		} catch (e) {
			console.warn("[Investment] Macro cache read failed:", e);
		}
	}

	try {
		// Key macro series to fetch:
		// FEDFUNDS (Fed Funds Rate), CPIAUCSL (CPI YoY), M2SL (M2 YoY Money Supply), UNRATE (Unemployment)
		// DGS10 (10Y Treasury), T10Y2Y (Yield Curve), BAMLH0A0HYM2 (HY OAS Spread)
		// Domestic policy and CPI observations come from Bank Indonesia, not retired FRED mappings.
		const seriesConfigs = FRED_SERIES;
		const macroData: Record<string, MacroSeries> = {};

		const batchSize = 10;
		for (let i = 0; i < seriesConfigs.length; i += batchSize) {
			const batch = seriesConfigs.slice(i, i + batchSize);
			await Promise.allSettled(
				batch.map(async (config) => {
					const series = await fetchFredSeries(
						config.id,
						{
							revalidate: 3600, // 1 hour
							fresh: forceRefresh,
							onError: (reason) => {
								failures[config.id] = reason;
							},
						},
						config.units ? { units: config.units } : undefined,
					);
					if (series?.data.length) {
						macroData[config.id] = {
							...series,
							origin: "live",
							retrievedAt: new Date().toISOString(),
						};
					}
				}),
			);
		}
		const fredFreshCount = Object.keys(macroData).length;
		Object.assign(
			macroData,
			await fetchIndonesiaMacro(
				{
					revalidate: 3600,
					fresh: forceRefresh,
					onError: (reason) => {
						failures.indonesiaMacro = reason;
					},
				},
				asOf,
			),
		);

		let existingBackup: Record<string, MacroSeries> = {};
		try {
			const rawBackup = await redis.get<Record<string, MacroSeries> | string>(
				backupKey,
			);
			if (rawBackup) {
				existingBackup =
					typeof rawBackup === "string" ? JSON.parse(rawBackup) : rawBackup;
			}
		} catch (e) {
			console.warn("[Investment] Failed reading macro backup for merge:", e);
		}

		const mergedMacro = {
			...Object.fromEntries(
				Object.entries(registeredMacro(existingBackup)).map(([id, series]) => [
					id,
					{ ...series, origin: "backup" as const },
				]),
			),
			...macroData,
		};
		const totalMergedCount = Object.keys(mergedMacro).length;

		if (totalMergedCount > 0) {
			// Only cache and persist backup when live FRED data arrived; avoids locking in stale backups for 1 hour.
			if (fredFreshCount > 0) {
				await redis.set(cacheKey, JSON.stringify(mergedMacro), { ex: 3600 }); // 1 hour TTL
				await redis.set(backupKey, JSON.stringify(mergedMacro));
			}
			// Comprehensive if at least 4 FRED series succeeded in the fresh batch
			return { data: mergedMacro, sourceOk: fredFreshCount >= 4 };
		}
	} catch (e) {
		console.warn("[Investment] Live Macro fetch failed:", e);
	}

	try {
		const backup = await redis.get<Record<string, MacroSeries> | string>(
			backupKey,
		);
		if (backup) {
			const parsed: Record<string, MacroSeries> =
				typeof backup === "string" ? JSON.parse(backup) : backup;
			if (parsed && Object.keys(parsed).length > 0) {
				return {
					data: Object.fromEntries(
						Object.entries(registeredMacro(parsed)).map(([id, series]) => [
							id,
							{ ...series, origin: "backup" },
						]),
					),
					sourceOk: false,
				};
			}
		}
	} catch (e) {
		console.warn("[Investment] Macro backup read failed:", e);
	}

	return { data: {}, sourceOk: false };
}

/**
 * Retrieves core historical series for technicals and moving averages.
 */
async function getHistoryData(forceRefresh: boolean): Promise<{
	history: Record<string, PriceHistorySeries | null>;
	sourceOk: boolean;
}> {
	const coreSymbols = [
		{ symbol: "^JKSE", range: "2y", interval: "1d" },
		{ symbol: "EIDO", range: "1y", interval: "1d" },
		{ symbol: "IDR=X", range: "2y", interval: "1d" },
		{ symbol: "DX-Y.NYB", range: "1y", interval: "1d" },
		{ symbol: "BTC-USD", range: "5y", interval: "1d" },
		{ symbol: "ETH-USD", range: "1y", interval: "1d" },
	];
	const sectorSymbols = [
		{ symbol: "BBCA.JK", range: "6mo", interval: "1d" }, // Financials bellwether
		{ symbol: "BBRI.JK", range: "6mo", interval: "1d" }, // Big-4 bank peer
		{ symbol: "BMRI.JK", range: "6mo", interval: "1d" }, // Big-4 bank peer
		{ symbol: "BBNI.JK", range: "6mo", interval: "1d" }, // Big-4 bank peer
		{ symbol: "PTBA.JK", range: "6mo", interval: "1d" }, // Energy / coal bellwether
		{ symbol: "ICBP.JK", range: "6mo", interval: "1d" }, // Consumer bellwether
		{ symbol: "ANTM.JK", range: "6mo", interval: "1d" }, // Basic Materials bellwether
		{ symbol: "TLKM.JK", range: "6mo", interval: "1d" }, // Telco/Infra bellwether
		{ symbol: "ASII.JK", range: "6mo", interval: "1d" }, // Industrial/Auto bellwether
	];
	const contextHistorySymbols = [
		{ symbol: "^GSPC", range: "1y", interval: "1d" },
		{ symbol: "BZ=F", range: "6mo", interval: "1d" },
		{ symbol: "GC=F", range: "6mo", interval: "1d" },
		{ symbol: "HG=F", range: "6mo", interval: "1d" },
		{ symbol: "JPY=X", range: "6mo", interval: "1d" },
		{ symbol: "CNY=X", range: "6mo", interval: "1d" },
	];
	const allItems = [...coreSymbols, ...sectorSymbols, ...contextHistorySymbols];
	const history: Record<string, PriceHistorySeries | null> = {};
	let coreOk = true;

	const promises = allItems.map(async (item) => {
		const res = await getOrFetchHistory(
			item.symbol,
			{ range: item.range, interval: item.interval },
			forceRefresh,
		);
		const isCore = coreSymbols.some((c) => c.symbol === item.symbol);
		if (isCore && !res.sourceOk) {
			coreOk = false;
		}
		return { symbol: item.symbol, series: res.series };
	});

	const results = await Promise.allSettled(promises);
	for (const r of results) {
		if (r.status === "fulfilled") {
			history[r.value.symbol] = r.value.series;
		}
	}
	return { history, sourceOk: coreOk && Object.keys(history).length > 0 };
}

/**
 * Retrieves crypto liquidity metrics (stablecoin issuance, futures funding/OI).
 */
async function getCryptoFlowsData(
	forceRefresh: boolean,
	failures: Record<string, string> = {},
): Promise<{
	data: CryptoFlowsSnapshot | null;
	sourceOk: boolean;
}> {
	const cacheKey = `${CACHE_KEYS.CRYPTO_FLOWS}:v6`;
	const backupKey = `${CACHE_KEYS.CRYPTO_FLOWS_BACKUP}:v6`;
	const oiHistoryKey = "compass:crypto:oi:v6";

	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoFlowsSnapshot | string>(cacheKey);
			if (cached) {
				const parsed = typeof cached === "string" ? JSON.parse(cached) : cached;
				if (parsed) {
					const hasBackupComponent =
						parsed.stablecoinOrigin === "backup" ||
						parsed.fundingOrigin === "backup";
					return {
						data: {
							...parsed,
							origin: hasBackupComponent ? "backup" : "cache",
							stablecoinOrigin:
								parsed.stablecoinOrigin === "backup" ? "backup" : "cache",
							fundingOrigin:
								parsed.fundingOrigin === "backup" ? "backup" : "cache",
						},
						sourceOk: !hasBackupComponent,
					};
				}
			}
		} catch (e) {
			console.warn("[Investment] Crypto flows cache read failed:", e);
		}
	}

	try {
		const [stableRes, okxRes] = await Promise.allSettled([
			fetchStablecoinSupply30d({
				revalidate: 21600,
				fresh: forceRefresh,
				onError: (reason) => {
					failures.supply = reason;
				},
			}),
			fetchOkxCryptoMetrics({ revalidate: 900, fresh: forceRefresh }),
		]);

		const stableData =
			stableRes.status === "fulfilled" ? stableRes.value : null;
		const okxData = okxRes.status === "fulfilled" ? okxRes.value : null;
		let previous: CryptoFlowsSnapshot | null = null;
		try {
			const rawPrevious = await redis.get<CryptoFlowsSnapshot | string>(
				backupKey,
			);
			previous =
				typeof rawPrevious === "string" ? JSON.parse(rawPrevious) : rawPrevious;
		} catch {
			console.warn("[Investment] Crypto flow backup could not be read");
		}

		if (stableData || okxData || previous) {
			const openInterestUsd =
				okxData?.openInterestUsd ?? previous?.btcOpenInterestUsd ?? null;
			const oiVenue = okxData?.oiVenue;
			let btcOi14dChangePct: number | null = null;

			// Venue-keyed OI ring: never mix OKX and CoinGecko fallback scales.
			if (openInterestUsd != null && openInterestUsd > 0 && oiVenue === "okx") {
				try {
					type OiRingEntry = {
						date: string;
						oiUsd: number;
						venue: "okx" | "hyperliquid";
					};
					const rawOiHistory = await redis.get<OiRingEntry[] | string>(
						oiHistoryKey,
					);
					const entries: OiRingEntry[] = rawOiHistory
						? typeof rawOiHistory === "string"
							? JSON.parse(rawOiHistory)
							: rawOiHistory
						: [];
					const safeEntries = Array.isArray(entries)
						? entries.filter(
								(e) =>
									e &&
									typeof e.date === "string" &&
									typeof e.oiUsd === "number" &&
									e.oiUsd > 0 &&
									(e.venue === "okx" || e.venue === "hyperliquid"),
							)
						: [];
					const todayKey = jakartaDate(new Date().toISOString());
					const deduped = safeEntries.filter(
						(e) => !(e.date === todayKey && e.venue === "okx"),
					);
					deduped.push({
						date: todayKey,
						oiUsd: openInterestUsd,
						venue: "okx",
					});
					const pruned = deduped
						.sort((a, b) => a.date.localeCompare(b.date))
						.slice(-45);
					await redis.set(oiHistoryKey, JSON.stringify(pruned));

					const sameVenue = pruned.filter((e) => e.venue === "okx");
					const targetPrior = new Date(Date.now() - 14 * 86_400_000)
						.toISOString()
						.slice(0, 10);
					const baseline = sameVenue
						.filter((e) => e.date < todayKey && e.date <= targetPrior)
						.at(-1);
					if (
						baseline &&
						baseline.oiUsd > 0 &&
						Math.abs(Date.parse(targetPrior) - Date.parse(baseline.date)) <=
							7 * 86_400_000
					) {
						btcOi14dChangePct =
							((openInterestUsd - baseline.oiUsd) / baseline.oiUsd) * 100;
					}
				} catch {
					// OI history ring buffer is opportunistic
				}
			} else if (
				okxData?.oiVenue !== "coingecko" &&
				previous?.btcOi14dChangePct != null
			) {
				btcOi14dChangePct = previous.btcOi14dChangePct;
			}

			const snapshot: CryptoFlowsSnapshot = {
				totalStablecoinSupplyUsd:
					stableData?.totalUsd ?? previous?.totalStablecoinSupplyUsd ?? null,
				stablecoin30dChangePct:
					stableData?.change30dPct ?? previous?.stablecoin30dChangePct ?? null,
				btcFundingRate8hPct:
					okxData?.fundingRate8hPct ?? previous?.btcFundingRate8hPct ?? null,
				btcFundingRate7dAvg8hPct:
					okxData?.fundingRate7dAvg8hPct ??
					previous?.btcFundingRate7dAvg8hPct ??
					okxData?.fundingRate8hPct ??
					previous?.btcFundingRate8hPct ??
					null,
				btcOpenInterestUsd: openInterestUsd,
				btcOi14dChangePct,
				stablecoinAsOf: stableData?.asOf ?? previous?.stablecoinAsOf,
				fundingAsOf:
					okxData?.fundingRate8hPct != null
						? okxData.fundingAsOf
						: previous?.fundingAsOf,
				fundingProvider:
					okxData?.fundingRate8hPct != null
						? okxData.fundingProvider
						: previous?.fundingProvider,
				stablecoinOrigin: stableData ? "live" : "backup",
				stablecoinRetrievedAt: stableData
					? new Date().toISOString()
					: previous?.stablecoinRetrievedAt,
				fundingOrigin: okxData?.fundingRate8hPct != null ? "live" : "backup",
				fundingRetrievedAt:
					okxData?.fundingRate8hPct != null
						? new Date().toISOString()
						: previous?.fundingRetrievedAt,
				updatedAt: Math.floor(Date.now() / 1000),
				retrievedAt: new Date().toISOString(),
				origin: "live",
			};

			await redis.set(cacheKey, JSON.stringify(snapshot), { ex: 900 }); // 15 min TTL
			await redis.set(backupKey, JSON.stringify(snapshot));
			return { data: snapshot, sourceOk: true };
		}
	} catch (e) {
		console.warn("[Investment] Live crypto flows fetch failed:", e);
	}

	try {
		const backup = await redis.get<CryptoFlowsSnapshot | string>(backupKey);
		if (backup) {
			const parsed = typeof backup === "string" ? JSON.parse(backup) : backup;
			if (parsed)
				return {
					data: {
						...parsed,
						origin: "backup",
						stablecoinOrigin: "backup",
						fundingOrigin: "backup",
					},
					sourceOk: false,
				};
		}
	} catch (e) {
		console.warn("[Investment] Crypto flows backup read failed:", e);
	}

	return { data: null, sourceOk: false };
}

/**
 * Retrieves crypto on-chain valuation metrics.
 */
async function getCryptoOnChainData(forceRefresh: boolean): Promise<{
	data: CryptoOnChainSnapshot | null;
	sourceOk: boolean;
}> {
	const cacheKey = CACHE_KEYS.CRYPTO_ONCHAIN;
	const backupKey = CACHE_KEYS.CRYPTO_ONCHAIN_BACKUP;

	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoOnChainSnapshot | string>(cacheKey);
			if (cached) {
				const parsed = typeof cached === "string" ? JSON.parse(cached) : cached;
				const asOfMs = parsed?.asOf ? Date.parse(parsed.asOf) : NaN;
				if (
					parsed &&
					typeof (parsed.mvrvRatio ?? parsed.mvrvZScore) === "number" &&
					Number.isFinite(asOfMs) &&
					Date.now() - asOfMs <= 4 * 86_400_000
				) {
					return { data: { ...parsed, origin: "cache" }, sourceOk: true };
				}
			}
		} catch (e) {
			console.warn("[Investment] Crypto onchain cache read failed:", e);
		}
	}

	try {
		const mvrv = await fetchBitcoinMvrvObservation({
			revalidate: 21600,
			fresh: forceRefresh,
		});

		if (mvrv != null) {
			const snapshot: CryptoOnChainSnapshot = {
				provider: mvrv.provider,
				mvrvRatio: mvrv.value,
				asOf: mvrv.asOf ? new Date(mvrv.asOf * 1000).toISOString() : undefined,
				updatedAt: Math.floor(Date.now() / 1000),
				retrievedAt: new Date().toISOString(),
				origin: "live",
			};

			await redis.set(cacheKey, JSON.stringify(snapshot), { ex: 21600 }); // 6 hour TTL
			await redis.set(backupKey, JSON.stringify(snapshot));
			return { data: snapshot, sourceOk: true };
		}
	} catch (e) {
		console.warn("[Investment] Live crypto onchain fetch failed:", e);
	}

	try {
		const backup = await redis.get<CryptoOnChainSnapshot | string>(backupKey);
		if (backup) {
			const parsed = typeof backup === "string" ? JSON.parse(backup) : backup;
			if (
				parsed &&
				typeof (parsed.mvrvRatio ?? parsed.mvrvZScore) === "number"
			) {
				return { data: { ...parsed, origin: "backup" }, sourceOk: false };
			}
		}
	} catch (e) {
		console.warn("[Investment] Crypto onchain backup read failed:", e);
	}

	return { data: null, sourceOk: false };
}

/**
 * Retrieves IHSG Net Foreign Flow and Streak.
 */
async function getIhsgFlowsData(forceRefresh: boolean): Promise<{
	data: IhsgForeignFlowSnapshot | null;
	sourceOk: boolean;
}> {
	// Flows calculated locally using Redis history and stock summary cache.
	// We still provide a sourceOk flag for telemetry.
	try {
		const flows = await fetchIhsgForeignFlow({
			revalidate: 21600,
			fresh: forceRefresh,
		});
		if (flows != null) {
			return { data: flows, sourceOk: true };
		}
	} catch (e) {
		console.warn("[Investment] IHSG flows fetch failed:", e);
	}
	return { data: null, sourceOk: false };
}

/**
 * Fetch all market data and sentiment needed for the Investment Compass.
 * Resolves completely even if some services fail.
 */
export async function getInvestmentCompass(
	forceRefresh = false,
	idxAlreadySynced = false,
): Promise<InvestmentCompassData> {
	if (forceRefresh) {
		try {
			revalidatePath("/investment");
		} catch (e) {
			console.warn("[Investment] revalidatePath failed:", e);
		}
	}

	const fetchFailures: Record<string, string> = {};
	const evaluatedAt = new Date().toISOString();
	const [
		cryptoFngResult,
		quotesResult,
		cryptoGlobalResult,
		macroResult,
		historyResult,
		cryptoFlowsResult,
		cryptoOnChainResult,
		ihsgFlowsResult,
		idxResearchResult,
		idxReplayResult,
		cryptoPerpBenchResult,
		cryptoReplayResult,
		idxIndexSummaryResult,
		polymarketResult,
		usMacroPanelResult,
	] = await Promise.allSettled([
		getCryptoFearAndGreedData(),
		getMarketQuotes(forceRefresh, fetchFailures),
		getCryptoGlobalData(forceRefresh),
		getMacroData(forceRefresh, fetchFailures, evaluatedAt),
		getHistoryData(forceRefresh),
		getCryptoFlowsData(forceRefresh, fetchFailures),
		getCryptoOnChainData(forceRefresh),
		getIhsgFlowsData(forceRefresh && !idxAlreadySynced),
		typeof readIdxResearch === "function"
			? readIdxResearch().catch(() => null)
			: Promise.resolve(null),
		typeof readIdxOutcomeSummary === "function"
			? readIdxOutcomeSummary().catch(() => null)
			: Promise.resolve(null),
		typeof fetchCrossVenuePerpBenchmarks === "function"
			? fetchCrossVenuePerpBenchmarks(forceRefresh).catch(() => null)
			: Promise.resolve(null),
		typeof readCryptoOutcomeSummary === "function"
			? readCryptoOutcomeSummary().catch(() => null)
			: Promise.resolve(null),
		typeof fetchIdxIndexSummary === "function"
			? fetchIdxIndexSummary(forceRefresh).catch(() => null)
			: Promise.resolve(null),
		typeof fetchPolymarketFedExpectations === "function"
			? fetchPolymarketFedExpectations(forceRefresh).catch(() => null)
			: Promise.resolve(null),
		process.env.MACRO_RESEARCH_ENABLED === "1"
			? import("./macro/read")
					.then(({ readHostedMacroPanel, readMacroPanel }) =>
						process.env.VERCEL === "1"
							? readHostedMacroPanel(evaluatedAt)
							: readMacroPanel(
									join(process.cwd(), "data/macro/pilot.sqlite"),
									evaluatedAt,
								),
					)
					.catch(() => null)
			: Promise.resolve(null),
	]);

	const crypto =
		cryptoFngResult.status === "fulfilled" ? cryptoFngResult.value : null;
	const quotesData =
		quotesResult.status === "fulfilled"
			? quotesResult.value
			: { quotes: {}, sourceOk: false };
	const cgData =
		cryptoGlobalResult.status === "fulfilled"
			? cryptoGlobalResult.value
			: { data: null, sourceOk: false };
	const macroData =
		macroResult.status === "fulfilled"
			? macroResult.value
			: { data: {}, sourceOk: false };
	const historyData =
		historyResult.status === "fulfilled"
			? historyResult.value
			: { history: {}, sourceOk: false };
	const flowsData =
		cryptoFlowsResult.status === "fulfilled"
			? cryptoFlowsResult.value
			: { data: null, sourceOk: false };
	const onChainData =
		cryptoOnChainResult.status === "fulfilled"
			? cryptoOnChainResult.value
			: { data: null, sourceOk: false };
	const ihsgFlowData =
		ihsgFlowsResult.status === "fulfilled"
			? ihsgFlowsResult.value
			: { data: null, sourceOk: false };
	const idxResearch =
		idxResearchResult.status === "fulfilled" ? idxResearchResult.value : null;
	const idxReplayStats =
		idxReplayResult.status === "fulfilled" ? idxReplayResult.value : null;
	const cryptoPerpBenchmarks =
		cryptoPerpBenchResult.status === "fulfilled"
			? cryptoPerpBenchResult.value
			: null;
	const cryptoReplayStats =
		cryptoReplayResult.status === "fulfilled" ? cryptoReplayResult.value : null;
	const idxIndexSummary =
		idxIndexSummaryResult.status === "fulfilled"
			? idxIndexSummaryResult.value
			: null;
	const polymarketFed =
		polymarketResult.status === "fulfilled" ? polymarketResult.value : null;
	const usMacroPanel =
		usMacroPanelResult.status === "fulfilled" ? usMacroPanelResult.value : null;
	const usMacroAssessment =
		usMacroPanel?.state === "ready" && "regime" in usMacroPanel.assessment
			? {
					label: usMacroPanel.assessment.regime,
					stale: false,
					signals: usMacroPanel.assessment.reason
						? [usMacroPanel.assessment.reason]
						: [],
					latestDate: evaluatedAt,
				}
			: null;

	// Track 30D BTC dominance ring for conditional BTC Trend x BTC.D delta matrix.
	let btcDominance30dDeltaPp: number | null = null;
	if (cgData.data && Number.isFinite(cgData.data.btcDominance)) {
		try {
			const btcdKey = "compass:crypto:btcd:30d";
			type BtcdEntry = { date: string; value: number };
			const rawBtcd = await redis.get<BtcdEntry[] | string>(btcdKey);
			const entries: BtcdEntry[] = rawBtcd
				? typeof rawBtcd === "string"
					? JSON.parse(rawBtcd)
					: rawBtcd
				: [];
			const todayKey = jakartaDate(evaluatedAt);
			const safe = Array.isArray(entries)
				? entries.filter(
						(e) =>
							e &&
							typeof e.date === "string" &&
							typeof e.value === "number" &&
							Number.isFinite(e.value) &&
							e.date !== todayKey,
					)
				: [];
			safe.push({ date: todayKey, value: cgData.data.btcDominance });
			const pruned = safe
				.sort((a, b) => a.date.localeCompare(b.date))
				.slice(-45);
			await redis.set(btcdKey, JSON.stringify(pruned));
			const delta = seriesDeltaByDays(pruned, 30, 7);
			if (delta) btcDominance30dDeltaPp = Number(delta.delta.toFixed(2));
		} catch {
			// BTC.D ring is opportunistic
		}
	}

	const degradedSources = [
		!quotesData.sourceOk ? "quotes" : null,
		!cgData.sourceOk ? "coingecko" : null,
		!macroData.sourceOk ? "fred" : null,
		!historyData.sourceOk ? "history" : null,
		!flowsData.sourceOk ? "cryptoFlows" : null,
		!onChainData.sourceOk ? "onchain" : null,
	].filter((s): s is string => s != null);

	const vixQuote = quotesData.quotes.VIX ?? null;

	const compassData: InvestmentCompassData = {
		fetchFailures,
		degradedSources,
		sentiment: {
			crypto,
			vix: vixQuote,
			traditional: null,
		},
		markets: {
			quotes: quotesData.quotes,
			cryptoGlobal: cgData.data,
			macro: macroData.data,
			history: historyData.history,
			cryptoFlows: flowsData.data,
			cryptoPerpBenchmarks,
			btcDominance30dDeltaPp,
			cryptoOnChain: onChainData.data,
			ihsgFlows: ihsgFlowData.data,
			idxIndexSummary,
			polymarketFed,
			usMacroAssessment,
			idxResearchBreadth: idxResearch?.breadth
				? {
						above50: idxResearch.breadth.above50,
						covered50: idxResearch.breadth.covered50,
						total: idxResearch.breadth.total,
						session: idxResearch.session,
						above200: idxResearch.breadth.above200,
						covered200: idxResearch.breadth.covered200,
						fastBreadth8Pct: idxResearch.breadth.fastBreadth8Pct ?? null,
						slowBreadth200Pct: idxResearch.breadth.slowBreadth200Pct ?? null,
						inPinkZone: idxResearch.breadth.inPinkZone ?? false,
						breadthDivergence20dPp:
							idxResearch.breadth.breadthDivergence20dPp ?? null,
						cyclicalVsDefensivePp:
							idxResearch.breadth.cyclicalVsDefensivePp ?? null,
						developingCount: Object.values(idxResearch.results ?? {}).filter(
							(r) => r.state === "developing",
						).length,
						confirmedCount: Object.values(idxResearch.results ?? {}).filter(
							(r) => r.state === "confirmed",
						).length,
					}
				: null,
			idxSwingPicks:
				idxResearch?.swingScan?.candidates.map((c) => ({
					symbol: c.symbol,
					sector: c.sector,
					close: c.close,
					entryLow: c.entryLow,
					entryHigh: c.entryHigh,
					stop: c.stop,
					target: c.target,
					netRAtCap: c.netRAtCap,
					qualityScore: c.qualityScore,
				})) ?? null,
			idxReplayStats,
			cryptoReplayStats,
		},
		sources: {
			vix: {
				ok: Boolean(vixQuote),
				label: "CBOE VIX Volatility",
				stale: !vixQuote,
			},
			cryptoFng: {
				ok: !!crypto,
				label: "Alternative.me",
				stale: !crypto,
			},
			quotes: {
				ok: quotesData.sourceOk,
				label: "Global Quotes",
				stale: !quotesData.sourceOk,
			},
			coingecko: {
				ok: cgData.sourceOk,
				label: "CoinGecko",
				stale: !cgData.sourceOk,
			},
			fred: {
				ok: macroData.sourceOk,
				label: "FRED Macro",
				stale: !macroData.sourceOk,
			},
			indonesiaMacro: { ok: false, label: "Indonesia Policy & Inflation" },
			history: {
				ok: historyData.sourceOk,
				label: "Yahoo Chart History",
				stale: !historyData.sourceOk,
			},
			defillama: {
				ok: !!flowsData.data?.totalStablecoinSupplyUsd,
				label: "DefiLlama Stablecoins",
				stale: !flowsData.data?.totalStablecoinSupplyUsd,
			},
			okx: {
				ok: flowsData.data?.btcFundingRate8hPct != null,
				label: "Crypto Derivatives",
				stale: flowsData.data?.btcFundingRate8hPct == null,
			},
			onchain: {
				ok: onChainData.sourceOk,
				label: "On-Chain Valuation",
				stale: !onChainData.sourceOk,
			},
			idxFlows: {
				ok: ihsgFlowData.sourceOk,
				label: "IDX Foreign Flow",
				stale: !ihsgFlowData.sourceOk,
			},
			...(polymarketFed
				? {
						polymarketFed: {
							ok: true,
							label: "Polymarket Fed Odds",
							stale: false,
							asOf: polymarketFed.asOf,
						},
					}
				: {}),
		},
		fetchedAt: new Date().toISOString(),
	};

	const today = jakartaDate(compassData.fetchedAt);
	try {
		const priorKeys = Array.from({ length: 6 }, (_, i) =>
			CACHE_KEYS.COMPASS_SNAPSHOT(
				jakartaDate(Date.parse(compassData.fetchedAt) - (i + 1) * 86_400_000),
			),
		);
		const previous = (
			await redis.mget<InvestmentCompassData[]>(...priorKeys)
		).find(
			(item) =>
				item?.engineOutput?.modelVersion &&
				item?.fetchedAt &&
				jakartaDate(item.fetchedAt) < today &&
				item.engineOutput?.permissions.ihsg.mandate?.state,
		);
		const priorRegime = previous?.engineOutput?.permissions.ihsg.mandate?.state;
		if (previous && priorRegime && previous.engineOutput) {
			let scores5dAgo:
				| { global: number; ihsg: number; crypto: number }
				| undefined;
			try {
				const rawRing = await redis.get<
					| Record<string, { global: number; ihsg: number; crypto: number }>
					| string
				>("compass:regime:history:90d");
				const ring =
					typeof rawRing === "string"
						? JSON.parse(rawRing)
						: rawRing && typeof rawRing === "object"
							? rawRing
							: {};
				const target5d = jakartaDate(
					Date.parse(compassData.fetchedAt) - 5 * 86_400_000,
				);
				const priorKey = Object.keys(ring)
					.sort()
					.reverse()
					.find((d) => d <= target5d && d < today);
				if (priorKey && ring[priorKey]) {
					scores5dAgo = ring[priorKey];
				}
			} catch {
				// 5D ring lookup is opportunistic
			}
			compassData.previousSnapshot = {
				asOf: previous.fetchedAt,
				regime: priorRegime,
				score: previous.engineOutput.regimes.ihsg.score,
				scores: {
					global: previous.engineOutput.regimes.global.score,
					ihsg: previous.engineOutput.regimes.ihsg.score,
					crypto: previous.engineOutput.regimes.crypto.score,
				},
				regimesRaw: {
					global:
						previous.engineOutput.regimes.global.rawState ??
						previous.engineOutput.regimes.global.state,
					ihsg:
						previous.engineOutput.regimes.ihsg.rawState ??
						previous.engineOutput.regimes.ihsg.state,
					crypto:
						previous.engineOutput.regimes.crypto.rawState ??
						previous.engineOutput.regimes.crypto.state,
				},
				regimesEffective: {
					global: previous.engineOutput.regimes.global.state,
					ihsg: previous.engineOutput.regimes.ihsg.state,
					crypto: previous.engineOutput.regimes.crypto.state,
				},
				postedExposureTargets: {
					ihsg: previous.engineOutput.permissions.ihsg.mandate
						?.postedExposureTargetPct,
					crypto:
						previous.engineOutput.permissions.crypto.mandate
							?.postedExposureTargetPct,
					altcoins:
						previous.engineOutput.permissions.altcoins.mandate
							?.postedExposureTargetPct,
				},
				activeSignals: previous.engineOutput.activeSignals,
				scores5dAgo,
			};
		}
	} catch (error) {
		console.warn("[Investment] Prior snapshot unavailable", error);
	}

	// Load prior snapshot BEFORE computeCompass so hysteresis, dead-band targets, and signal tracking stay live.
	try {
		applyMarketProvenance(compassData);
		compassData.engineOutput = computeCompass(compassData);
		compassData.snapshotId = compassData.fetchedAt;
	} catch (e) {
		console.error("[Investment] Failed to compute compass engine:", e);
	}

	return compassData;
}

export const getCachedInvestmentCompass = unstable_cache(
	async () => getInvestmentCompass(false),
	["investment-compass-data-v6.0"],
	{ revalidate: 900, tags: ["compass-data"] },
);
