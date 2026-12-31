import { redis } from "@/lib/core/redis";
import { BROWSER_USER_AGENT } from "./http";
import type { CryptoPerpSnapshot } from "@/features/utils/stock-tools/crypto-explorer/types";
import type { CrossVenuePerpBenchmark } from "./types";

const PERP_CACHE_KEY = "crypto:perp:metrics:v1";
const PERP_BENCHMARK_CACHE_KEY = "crypto:perp:benchmarks:v1";

interface HyperliquidMeta {
	universe?: Array<{ name?: string }>;
}

interface HyperliquidAssetCtx {
	funding?: string; // 1h decimal rate, e.g. "0.0000125" -> * 8 * 100 = 0.01% per 8h
	openInterest?: string; // Base asset units
	premium?: string; // Decimal basis, e.g. "-0.0003" -> * 100 = -0.03%
	oraclePx?: string;
	markPx?: string;
}

export function normalizeHyperliquidSymbol(rawSymbol: string): string {
	const trimmed = rawSymbol.trim();
	if (/^k[A-Z0-9]{2,}$/.test(trimmed)) {
		return trimmed.slice(1).toUpperCase();
	}
	return trimmed.toUpperCase();
}

export function normalizeHyperliquidPerpRow(
	rawSymbol: string,
	ctx: HyperliquidAssetCtx,
): CryptoPerpSnapshot | null {
	const symbol = normalizeHyperliquidSymbol(rawSymbol);
	if (!symbol) return null;

	const funding1h = Number(ctx.funding);
	const oiBase = Number(ctx.openInterest);
	const markPx = Number(ctx.markPx) || Number(ctx.oraclePx);
	const oraclePx = Number(ctx.oraclePx);
	const premium = Number(ctx.premium);

	const fundingRate8hPct = Number.isFinite(funding1h)
		? Number((funding1h * 8 * 100).toFixed(4))
		: null;

	const openInterestUsd =
		Number.isFinite(oiBase) &&
		oiBase >= 0 &&
		Number.isFinite(markPx) &&
		markPx > 0
			? Math.round(oiBase * markPx)
			: null;

	const markOracleBasisPct = Number.isFinite(premium)
		? Number((premium * 100).toFixed(4))
		: Number.isFinite(markPx) && Number.isFinite(oraclePx) && oraclePx > 0
			? Number((((markPx - oraclePx) / oraclePx) * 100).toFixed(4))
			: null;

	return {
		symbol,
		fundingRate8hPct,
		openInterestUsd,
		markOracleBasisPct,
		provider: "Hyperliquid",
	};
}

export async function fetchCryptoPerpMetrics(
	forceRefresh = false,
): Promise<Map<string, CryptoPerpSnapshot>> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoPerpSnapshot[] | string>(
				PERP_CACHE_KEY,
			);
			if (cached) {
				const list: CryptoPerpSnapshot[] =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				if (Array.isArray(list) && list.length > 0) {
					return new Map(list.map((item) => [item.symbol, item]));
				}
			}
		} catch {
			// Fall through to live fetch
		}
	}

	const map = new Map<string, CryptoPerpSnapshot>();

	try {
		const [hlRes, predRes] = await Promise.allSettled([
			fetch("https://api.hyperliquid.xyz/info", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				body: JSON.stringify({ type: "metaAndAssetCtxs" }),
				cache: "no-store",
				signal: AbortSignal.timeout(7000),
			}),
			fetch("https://api.hyperliquid.xyz/info", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				body: JSON.stringify({ type: "predictedFundings" }),
				cache: "no-store",
				signal: AbortSignal.timeout(7000),
			}),
		]);

		const predBySymbol = new Map<
			string,
			{
				median8hPct: number;
				spread8hPct: number | null;
				venuesReporting: number;
			}
		>();
		if (predRes.status === "fulfilled" && predRes.value.ok) {
			const rows = (await predRes.value.json()) as PredictedFundingEntry[];
			if (Array.isArray(rows)) {
				for (const entry of rows) {
					const rawCoin = entry?.[0];
					if (!rawCoin) continue;
					const sym = normalizeHyperliquidSymbol(rawCoin);
					const venues = Array.isArray(entry[1]) ? entry[1] : [];
					const rates: number[] = [];
					for (const [venueName, data] of venues) {
						if (
							venueName !== "HlPerp" &&
							venueName !== "BinPerp" &&
							venueName !== "BybitPerp"
						) {
							continue;
						}
						const rawRate = Number(data?.fundingRate);
						if (Number.isFinite(rawRate)) {
							rates.push(Number((rawRate * 8 * 100).toFixed(4)));
						}
					}
					const med = medianOf(rates);
					if (med != null) {
						predBySymbol.set(sym, {
							median8hPct: Number(med.toFixed(4)),
							spread8hPct:
								rates.length >= 2
									? Number((Math.max(...rates) - Math.min(...rates)).toFixed(4))
									: null,
							venuesReporting: rates.length,
						});
					}
				}
			}
		}

		if (hlRes.status === "fulfilled" && hlRes.value.ok) {
			const payload = (await hlRes.value.json()) as [
				HyperliquidMeta,
				HyperliquidAssetCtx[],
			];
			const universe = payload?.[0]?.universe ?? [];
			const ctxs = payload?.[1] ?? [];
			const len = Math.min(universe.length, ctxs.length);
			for (let i = 0; i < len; i++) {
				const name = universe[i]?.name;
				const ctx = ctxs[i];
				if (!name || !ctx) continue;
				const normalized = normalizeHyperliquidPerpRow(name, ctx);
				if (normalized && !map.has(normalized.symbol)) {
					const pred = predBySymbol.get(normalized.symbol);
					const funding8h = pred?.median8hPct ?? normalized.fundingRate8hPct;
					map.set(normalized.symbol, {
						...normalized,
						fundingRate8hPct: funding8h,
						fundingAprPct:
							funding8h != null
								? Number((funding8h * 3 * 365).toFixed(2))
								: null,
						venueFundingSpread8hPct: pred?.spread8hPct ?? null,
						venuesReporting:
							pred?.venuesReporting ??
							(normalized.fundingRate8hPct != null ? 1 : 0),
						provider:
							pred && pred.venuesReporting > 1
								? "3-Venue Median"
								: "Hyperliquid",
					});
				}
			}
		}

		// Populate Binance/Bybit perp funding for assets not listed on Hyperliquid
		for (const [sym, pred] of predBySymbol.entries()) {
			if (map.has(sym)) continue;
			map.set(sym, {
				symbol: sym,
				fundingRate8hPct: pred.median8hPct,
				fundingAprPct: Number((pred.median8hPct * 3 * 365).toFixed(2)),
				venueFundingSpread8hPct: pred.spread8hPct,
				venuesReporting: pred.venuesReporting,
				openInterestUsd: null,
				markOracleBasisPct: null,
				provider: "Bin/Bybit Perp",
			});
		}
	} catch (e) {
		console.warn("[CryptoPerp] Hyperliquid fetch failed:", e);
	}

	// Fallback to CoinGecko public derivatives if Hyperliquid failed
	if (map.size === 0) {
		try {
			const cgRes = await fetch(
				"https://api.coingecko.com/api/v3/derivatives",
				{
					headers: {
						Accept: "application/json",
						"User-Agent": BROWSER_USER_AGENT,
					},
					cache: "no-store",
					signal: AbortSignal.timeout(7000),
				},
			);
			if (cgRes.ok) {
				const rows = (await cgRes.json()) as Array<{
					index_id?: string;
					contract_type?: string;
					funding_rate?: number;
					open_interest?: number;
					basis?: number;
				}>;
				if (Array.isArray(rows)) {
					for (const row of rows) {
						if (row.contract_type && row.contract_type !== "perpetual")
							continue;
						if (
							typeof row.open_interest !== "number" ||
							!Number.isFinite(row.open_interest) ||
							row.open_interest <= 0
						)
							continue;
						const sym = row.index_id?.trim().toUpperCase();
						if (!sym || map.has(sym)) continue;
						// Never assume 8h cadence from unstandardized CoinGecko rows; keep OI/basis only
						map.set(sym, {
							symbol: sym,
							fundingRate8hPct: null,
							openInterestUsd: Math.round(row.open_interest),
							markOracleBasisPct:
								typeof row.basis === "number" && Number.isFinite(row.basis)
									? Number(row.basis.toFixed(4))
									: null,
							provider: "CoinGecko derivatives",
						});
					}
				}
			}
		} catch (e) {
			console.warn("[CryptoPerp] CoinGecko derivatives fallback failed:", e);
		}
	}

	if (map.size > 0) {
		try {
			await redis.set(PERP_CACHE_KEY, JSON.stringify([...map.values()]), {
				ex: 300,
			});
		} catch {
			// Non-fatal
		}
	}

	return map;
}

type PredictedFundingEntry = [
	string,
	Array<[string, { fundingRate?: string; nextFundingTime?: number } | null]>,
];

function medianOf(values: number[]): number | null {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? sorted[mid]
		: (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Fetches 3-venue (Hyperliquid, Binance, Bybit) predicted funding APR
 * plus Hyperliquid mark-oracle basis and OI for BTC and ETH.
 */
export async function fetchCrossVenuePerpBenchmarks(
	forceRefresh = false,
): Promise<{
	btc: CrossVenuePerpBenchmark | null;
	eth: CrossVenuePerpBenchmark | null;
} | null> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<
				| {
						btc: CrossVenuePerpBenchmark | null;
						eth: CrossVenuePerpBenchmark | null;
				  }
				| string
			>(PERP_BENCHMARK_CACHE_KEY);
			if (cached) {
				const parsed = typeof cached === "string" ? JSON.parse(cached) : cached;
				if (parsed && ("btc" in parsed || "eth" in parsed)) {
					return parsed;
				}
			}
		} catch {
			// Fall through to live fetch
		}
	}

	try {
		const [predRes, ctxRes] = await Promise.allSettled([
			fetch("https://api.hyperliquid.xyz/info", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				body: JSON.stringify({ type: "predictedFundings" }),
				cache: "no-store",
				signal: AbortSignal.timeout(7000),
			}),
			fetchCryptoPerpMetrics(forceRefresh),
		]);

		const predMap = new Map<
			string,
			{ hl: number | null; bin: number | null; bybit: number | null }
		>();

		if (predRes.status === "fulfilled" && predRes.value.ok) {
			const rows = (await predRes.value.json()) as PredictedFundingEntry[];
			if (Array.isArray(rows)) {
				for (const entry of rows) {
					const coin = entry?.[0]?.toUpperCase();
					if (coin !== "BTC" && coin !== "ETH") continue;
					const venues = Array.isArray(entry[1]) ? entry[1] : [];
					let hl: number | null = null;
					let bin: number | null = null;
					let bybit: number | null = null;
					for (const [venueName, data] of venues) {
						const rawRate = Number(data?.fundingRate);
						if (!Number.isFinite(rawRate)) continue;
						// Hyperliquid predictedFundings are normalized to 1h decimal rate; convert to 8h %.
						const rate8hPct = Number((rawRate * 8 * 100).toFixed(4));
						if (venueName === "HlPerp") hl = rate8hPct;
						else if (venueName === "BinPerp") bin = rate8hPct;
						else if (venueName === "BybitPerp") bybit = rate8hPct;
					}
					predMap.set(coin, { hl, bin, bybit });
				}
			}
		}

		const ctxMap = ctxRes.status === "fulfilled" ? ctxRes.value : new Map();

		const build = (symbol: "BTC" | "ETH"): CrossVenuePerpBenchmark | null => {
			const pred = predMap.get(symbol);
			const ctx = ctxMap.get(symbol);
			if (!pred && !ctx) return null;
			const hlFunding8hPct =
				pred?.hl ??
				(ctx?.provider === "Hyperliquid" ? ctx.fundingRate8hPct : null);
			const binFunding8hPct = pred?.bin ?? null;
			const bybitFunding8hPct = pred?.bybit ?? null;
			const available = [
				hlFunding8hPct,
				binFunding8hPct,
				bybitFunding8hPct,
			].filter((v): v is number => v != null && Number.isFinite(v));
			const med = medianOf(available);
			const medianFunding8hPct = med != null ? Number(med.toFixed(4)) : null;
			const medianFundingAprPct =
				medianFunding8hPct != null
					? Number((medianFunding8hPct * 3 * 365).toFixed(2))
					: null;
			const venueSpread8hPct =
				available.length >= 2
					? Number((Math.max(...available) - Math.min(...available)).toFixed(4))
					: null;
			return {
				symbol,
				hlFunding8hPct,
				binFunding8hPct,
				bybitFunding8hPct,
				medianFunding8hPct,
				medianFundingAprPct,
				venueSpread8hPct,
				markOracleBasisPct: ctx?.markOracleBasisPct ?? null,
				hlOpenInterestUsd:
					ctx?.provider === "Hyperliquid" ? ctx.openInterestUsd : null,
				venuesReporting: available.length,
			};
		};

		const result = { btc: build("BTC"), eth: build("ETH") };
		if (result.btc || result.eth) {
			try {
				await redis.set(PERP_BENCHMARK_CACHE_KEY, JSON.stringify(result), {
					ex: 300,
				});
			} catch {
				// Non-fatal
			}
			return result;
		}
		return null;
	} catch (e) {
		console.warn("[CryptoPerp] Cross-venue benchmark fetch failed:", e);
		return null;
	}
}
