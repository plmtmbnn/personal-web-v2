import { redis } from "@/lib/core/redis";
import { BROWSER_USER_AGENT } from "./http";
import type { CryptoTokenomicsMeta } from "@/features/utils/stock-tools/crypto-explorer/types";

const UNIVERSE_CACHE_KEY = "crypto:universe:meta:v2";
const UNIVERSE_BACKUP_KEY = "crypto:universe:meta:backup:v2";
const UNIVERSE_EXTRA_CACHE_KEY = "crypto:universe:extra:v1";

export const EXCLUDED_CRYPTO_SYMBOLS = new Set([
	// Stablecoins & synthetic dollars
	"USDT",
	"USDC",
	"DAI",
	"FDUSD",
	"USDE",
	"USDS",
	"TUSD",
	"PYUSD",
	"USDD",
	"FRAX",
	"USD0",
	"USDY",
	"CRVUSD",
	"GHO",
	"LUSD",
	"RLUSD",
	"USD1",
	"USDP",
	"GUSD",
	"BUSD",
	"EURC",
	"AEUR",
	"EURI",
	// Wrapped, staked & bridged pegs
	"WBTC",
	"CBBTC",
	"LBTC",
	"TBTC",
	"FBTC",
	"SOLVBTC",
	"STETH",
	"WSTETH",
	"RETH",
	"WEETH",
	"EZETH",
	"RSETH",
	"METH",
	"WBETH",
	"BETH",
	"BNSOL",
	"JITOSOL",
	"MSOL",
	// Gold-pegged tokens
	"PAXG",
	"XAUT",
]);

const SECTOR_MAP: Record<string, string> = {
	BTC: "Store of Value",
	ETH: "Layer 1",
	SOL: "Layer 1",
	BNB: "Layer 1",
	XRP: "Payments",
	ADA: "Layer 1",
	AVAX: "Layer 1",
	TRX: "Layer 1",
	DOT: "Layer 1",
	TON: "Layer 1",
	SUI: "Layer 1",
	APT: "Layer 1",
	NEAR: "Layer 1",
	SEI: "Layer 1",
	TIA: "Modular",
	ATOM: "Layer 1",
	HBAR: "Layer 1",
	ALGO: "Layer 1",
	FTM: "Layer 1",
	S: "Layer 1",
	ARB: "Layer 2",
	OP: "Layer 2",
	POL: "Layer 2",
	MATIC: "Layer 2",
	STRK: "Layer 2",
	ZK: "Layer 2",
	IMX: "Layer 2",
	STX: "Bitcoin L2",
	LINK: "Infrastructure",
	PYTH: "Infrastructure",
	GRT: "Infrastructure",
	FIL: "DePIN & Storage",
	AR: "DePIN & Storage",
	RENDER: "AI & Compute",
	TAO: "AI & Compute",
	FET: "AI & Compute",
	NEAR_AI: "AI & Compute",
	WLD: "AI & Compute",
	IO: "AI & Compute",
	AKT: "AI & Compute",
	UNI: "DeFi",
	AAVE: "DeFi",
	MKR: "DeFi",
	SKY: "DeFi",
	LDO: "DeFi",
	PENDLE: "DeFi",
	ENA: "DeFi",
	INJ: "DeFi",
	JUP: "DeFi",
	RUNE: "DeFi",
	CRV: "DeFi",
	COMP: "DeFi",
	SNX: "DeFi",
	DYDX: "DeFi",
	HYPE: "DeFi",
	ONDO: "RWA",
	OM: "RWA",
	DOGE: "Meme",
	SHIB: "Meme",
	PEPE: "Meme",
	WIF: "Meme",
	BONK: "Meme",
	FLOKI: "Meme",
	LTC: "Payments",
	BCH: "Payments",
	ETC: "Layer 1",
	XLM: "Payments",
	VET: "Enterprise",
	ICP: "Layer 1",
	KAS: "Layer 1",
};

const CURATED_FALLBACK: Array<{ symbol: string; name: string; rank: number }> =
	[
		{ symbol: "BTC", name: "Bitcoin", rank: 1 },
		{ symbol: "ETH", name: "Ethereum", rank: 2 },
		{ symbol: "XRP", name: "XRP", rank: 3 },
		{ symbol: "BNB", name: "BNB", rank: 4 },
		{ symbol: "SOL", name: "Solana", rank: 5 },
		{ symbol: "DOGE", name: "Dogecoin", rank: 6 },
		{ symbol: "ADA", name: "Cardano", rank: 7 },
		{ symbol: "TRX", name: "TRON", rank: 8 },
		{ symbol: "AVAX", name: "Avalanche", rank: 9 },
		{ symbol: "LINK", name: "Chainlink", rank: 10 },
		{ symbol: "SUI", name: "Sui", rank: 11 },
		{ symbol: "TON", name: "Toncoin", rank: 12 },
		{ symbol: "XLM", name: "Stellar", rank: 13 },
		{ symbol: "HBAR", name: "Hedera", rank: 14 },
		{ symbol: "SHIB", name: "Shiba Inu", rank: 15 },
		{ symbol: "DOT", name: "Polkadot", rank: 16 },
		{ symbol: "BCH", name: "Bitcoin Cash", rank: 17 },
		{ symbol: "LTC", name: "Litecoin", rank: 18 },
		{ symbol: "UNI", name: "Uniswap", rank: 19 },
		{ symbol: "PEPE", name: "Pepe", rank: 20 },
		{ symbol: "NEAR", name: "NEAR Protocol", rank: 21 },
		{ symbol: "AAVE", name: "Aave", rank: 22 },
		{ symbol: "APT", name: "Aptos", rank: 23 },
		{ symbol: "ICP", name: "Internet Computer", rank: 24 },
		{ symbol: "TAO", name: "Bittensor", rank: 25 },
		{ symbol: "ETC", name: "Ethereum Classic", rank: 26 },
		{ symbol: "RENDER", name: "Render", rank: 27 },
		{ symbol: "ONDO", name: "Ondo", rank: 28 },
		{ symbol: "POL", name: "Polygon", rank: 29 },
		{ symbol: "FET", name: "Artificial Superintelligence Alliance", rank: 30 },
		{ symbol: "ARB", name: "Arbitrum", rank: 31 },
		{ symbol: "FIL", name: "Filecoin", rank: 32 },
		{ symbol: "ATOM", name: "Cosmos", rank: 33 },
		{ symbol: "ENA", name: "Ethena", rank: 34 },
		{ symbol: "OP", name: "Optimism", rank: 35 },
		{ symbol: "INJ", name: "Injective", rank: 36 },
		{ symbol: "TIA", name: "Celestia", rank: 37 },
		{ symbol: "STX", name: "Stacks", rank: 38 },
		{ symbol: "IMX", name: "Immutable", rank: 39 },
		{ symbol: "JUP", name: "Jupiter", rank: 40 },
		{ symbol: "SEI", name: "Sei", rank: 41 },
		{ symbol: "BONK", name: "Bonk", rank: 42 },
		{ symbol: "WIF", name: "dogwifhat", rank: 43 },
		{ symbol: "GRT", name: "The Graph", rank: 44 },
		{ symbol: "PENDLE", name: "Pendle", rank: 45 },
		{ symbol: "LDO", name: "Lido DAO", rank: 46 },
		{ symbol: "PYTH", name: "Pyth Network", rank: 47 },
		{ symbol: "RUNE", name: "THORChain", rank: 48 },
		{ symbol: "AR", name: "Arweave", rank: 49 },
		{ symbol: "ALGO", name: "Algorand", rank: 50 },
	];

export function isEligibleCryptoSymbol(symbol: string): boolean {
	const clean = symbol.trim().toUpperCase();
	return Boolean(clean) && !EXCLUDED_CRYPTO_SYMBOLS.has(clean);
}

export function resolveCryptoCategory(symbol: string): string {
	return SECTOR_MAP[symbol.toUpperCase()] ?? "Digital Asset";
}

interface CoinGeckoMarketItem {
	symbol?: string;
	name?: string;
	market_cap?: number | null;
	fully_diluted_valuation?: number | null;
	market_cap_rank?: number | null;
}

function normalizeCoinGeckoMarketRows(
	items: CoinGeckoMarketItem[],
): CryptoTokenomicsMeta[] {
	const list: CryptoTokenomicsMeta[] = [];
	const seen = new Set<string>();
	for (const row of items) {
		const sym = row.symbol?.trim().toUpperCase() ?? "";
		if (!isEligibleCryptoSymbol(sym) || seen.has(sym)) continue;
		seen.add(sym);

		const mcap =
			typeof row.market_cap === "number" && row.market_cap > 0
				? row.market_cap
				: null;
		const fdv =
			typeof row.fully_diluted_valuation === "number" &&
			row.fully_diluted_valuation > 0
				? row.fully_diluted_valuation
				: null;
		const ratio =
			mcap != null && fdv != null && fdv > 0
				? Number(Math.min(1, mcap / fdv).toFixed(3))
				: null;

		list.push({
			symbol: sym,
			name: row.name?.trim() || sym,
			category: resolveCryptoCategory(sym),
			marketCapUsd: mcap,
			fdvUsd: fdv,
			mcapToFdvRatio: ratio,
			marketCapRank:
				typeof row.market_cap_rank === "number" ? row.market_cap_rank : null,
		});
	}
	return list;
}

export async function fetchMissingCryptoMeta(
	symbols: string[],
	forceRefresh = false,
): Promise<Map<string, CryptoTokenomicsMeta>> {
	const wanted = [
		...new Set(
			symbols
				.map((s) => s.trim().toUpperCase())
				.filter((s) => isEligibleCryptoSymbol(s)),
		),
	].slice(0, 100);
	const result = new Map<string, CryptoTokenomicsMeta>();
	if (wanted.length === 0) return result;

	const cachedMap = new Map<string, CryptoTokenomicsMeta>();
	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoTokenomicsMeta[] | string>(
				UNIVERSE_EXTRA_CACHE_KEY,
			);
			if (cached) {
				const list: CryptoTokenomicsMeta[] =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				if (Array.isArray(list)) {
					for (const item of list) {
						cachedMap.set(item.symbol, item);
					}
				}
			}
		} catch {
			// Fall through
		}
	}

	const toFetch: string[] = [];
	for (const sym of wanted) {
		const hit = cachedMap.get(sym);
		if (hit && hit.mcapToFdvRatio != null) {
			result.set(sym, hit);
		} else {
			toFetch.push(sym);
		}
	}

	if (toFetch.length === 0) return result;

	try {
		const query = encodeURIComponent(
			toFetch.map((s) => s.toLowerCase()).join(","),
		);
		const res = await fetch(
			`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=${query}&order=market_cap_desc&per_page=250&page=1&sparkline=false`,
			{
				headers: {
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				cache: "no-store",
				signal: AbortSignal.timeout(8000),
			},
		);
		if (res.ok) {
			const items = (await res.json()) as CoinGeckoMarketItem[];
			if (Array.isArray(items) && items.length > 0) {
				for (const item of normalizeCoinGeckoMarketRows(items)) {
					result.set(item.symbol, item);
					cachedMap.set(item.symbol, item);
				}
				try {
					await redis.set(
						UNIVERSE_EXTRA_CACHE_KEY,
						JSON.stringify([...cachedMap.values()]),
						{ ex: 3600 },
					);
				} catch {
					// Non-fatal
				}
			}
		}
	} catch (e) {
		console.warn("[CryptoUniverse] Extra CoinGecko symbol fetch failed:", e);
	}

	return result;
}

export async function fetchCryptoUniverseMeta(
	forceRefresh = false,
): Promise<Map<string, CryptoTokenomicsMeta>> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<CryptoTokenomicsMeta[] | string>(
				UNIVERSE_CACHE_KEY,
			);
			if (cached) {
				const list: CryptoTokenomicsMeta[] =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				if (Array.isArray(list) && list.length > 0) {
					return new Map(list.map((item) => [item.symbol, item]));
				}
			}
		} catch {
			// Fall through
		}
	}

	try {
		const res = await fetch(
			"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1&sparkline=false",
			{
				headers: {
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				},
				cache: "no-store",
				signal: AbortSignal.timeout(8000),
			},
		);

		if (res.ok) {
			const items = (await res.json()) as CoinGeckoMarketItem[];
			if (Array.isArray(items) && items.length > 0) {
				const list = normalizeCoinGeckoMarketRows(items);

				if (list.length > 0) {
					try {
						await redis.set(UNIVERSE_CACHE_KEY, JSON.stringify(list), {
							ex: 3600,
						});
						await redis.set(UNIVERSE_BACKUP_KEY, JSON.stringify(list));
					} catch {
						// Non-fatal
					}
					return new Map(list.map((item) => [item.symbol, item]));
				}
			}
		}
	} catch (e) {
		console.warn("[CryptoUniverse] CoinGecko markets fetch failed:", e);
	}

	try {
		const backup = await redis.get<CryptoTokenomicsMeta[] | string>(
			UNIVERSE_BACKUP_KEY,
		);
		if (backup) {
			const list: CryptoTokenomicsMeta[] =
				typeof backup === "string" ? JSON.parse(backup) : backup;
			if (Array.isArray(list) && list.length > 0) {
				return new Map(list.map((item) => [item.symbol, item]));
			}
		}
	} catch {
		// Fall through to curated fallback
	}

	return new Map(
		CURATED_FALLBACK.map((item) => [
			item.symbol,
			{
				symbol: item.symbol,
				name: item.name,
				category: resolveCryptoCategory(item.symbol),
				marketCapUsd: null,
				fdvUsd: null,
				mcapToFdvRatio: null,
				marketCapRank: item.rank,
			},
		]),
	);
}
