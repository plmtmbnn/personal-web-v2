import { redis } from "@/lib/core/redis";
import { BROWSER_USER_AGENT } from "./http";
import type { CryptoPerpSnapshot } from "@/features/utils/stock-tools/crypto-explorer/types";

const PERP_CACHE_KEY = "crypto:perp:metrics:v1";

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

export function normalizeHyperliquidPerpRow(
	rawSymbol: string,
	ctx: HyperliquidAssetCtx,
): CryptoPerpSnapshot | null {
	const trimmed = rawSymbol.trim();
	const symbol = trimmed
		.toUpperCase()
		.replace(/^K/, (m) =>
			/^k(PEPE|BONK|SHIB|FLOKI|LUNC)$/i.test(trimmed) ? "" : m,
		);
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
		const hlRes = await fetch("https://api.hyperliquid.xyz/info", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
				"User-Agent": BROWSER_USER_AGENT,
			},
			body: JSON.stringify({ type: "metaAndAssetCtxs" }),
			cache: "no-store",
			signal: AbortSignal.timeout(7000),
		});

		if (hlRes.ok) {
			const payload = (await hlRes.json()) as [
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
					map.set(normalized.symbol, normalized);
				}
			}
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
						const sym = row.index_id?.trim().toUpperCase();
						if (!sym || map.has(sym)) continue;
						map.set(sym, {
							symbol: sym,
							fundingRate8hPct:
								typeof row.funding_rate === "number" &&
								Number.isFinite(row.funding_rate)
									? Number(row.funding_rate.toFixed(4))
									: null,
							openInterestUsd:
								typeof row.open_interest === "number" &&
								Number.isFinite(row.open_interest) &&
								row.open_interest > 0
									? Math.round(row.open_interest)
									: null,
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
