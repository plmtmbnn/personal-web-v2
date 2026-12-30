import { BROWSER_USER_AGENT, buildFetchInit } from "./http";
import type { FetchPolicy } from "./types";

interface OkxFundingResponse {
	code: string;
	data?: Array<{
		fundingRate?: string;
		nextFundingRate?: string;
		fundingTime?: string;
		ts?: string;
	}>;
}

interface OkxOiResponse {
	code: string;
	data?: Array<{
		oi?: string;
		oiCcy?: string;
		oiUsd?: string;
		ts?: string;
	}>;
}

/**
 * Fetch BTC Perpetual swap funding rate (spot + 7D rolling average) and USD open interest from OKX.
 */
export async function fetchOkxCryptoMetrics(policy: FetchPolicy): Promise<{
	fundingRate8hPct: number | null;
	fundingRate7dAvg8hPct: number | null;
	fundingAsOf?: number;
	fundingProvider?: string;
	openInterestUsd: number | null;
	oiVenue?: "okx" | "coingecko";
}> {
	const fundingUrl =
		"https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP";
	const fundingHistoryUrl =
		"https://www.okx.com/api/v5/public/funding-rate-history?instId=BTC-USDT-SWAP&limit=21";
	const oiUrl =
		"https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USDT-SWAP";

	const fetchOptions = buildFetchInit(policy, {
		"User-Agent": BROWSER_USER_AGENT,
		Accept: "application/json",
	});

	let fundingRate8hPct: number | null = null;
	let fundingRate7dAvg8hPct: number | null = null;
	let fundingAsOf: number | undefined;
	let fundingProvider: string | undefined;
	let openInterestUsd: number | null = null;
	let oiVenue: "okx" | "coingecko" | undefined;

	try {
		const [fundingRes, historyRes, oiRes] = await Promise.allSettled([
			fetch(fundingUrl, { ...fetchOptions, signal: AbortSignal.timeout(6000) }),
			fetch(fundingHistoryUrl, {
				...fetchOptions,
				signal: AbortSignal.timeout(6000),
			}),
			fetch(oiUrl, { ...fetchOptions, signal: AbortSignal.timeout(6000) }),
		]);

		if (fundingRes.status === "fulfilled" && fundingRes.value.ok) {
			const json = (await fundingRes.value.json()) as OkxFundingResponse;
			const rateStr = json?.data?.[0]?.fundingRate;
			if (rateStr) {
				const num = parseFloat(rateStr);
				if (Number.isFinite(num)) {
					fundingAsOf = Number(json.data?.[0]?.ts) / 1000 || undefined;
					fundingProvider = "OKX";
					fundingRate8hPct = num * 100; // e.g. 0.0001 -> 0.01%
				}
			}
		}

		if (historyRes.status === "fulfilled" && historyRes.value.ok) {
			const json = (await historyRes.value.json()) as OkxFundingResponse;
			const rates = (json?.data ?? [])
				.map((row) =>
					row.fundingRate ? parseFloat(row.fundingRate) * 100 : NaN,
				)
				.filter((val) => Number.isFinite(val));
			if (rates.length > 0) {
				fundingRate7dAvg8hPct =
					rates.reduce((sum, val) => sum + val, 0) / rates.length;
			}
		}

		if (oiRes.status === "fulfilled" && oiRes.value.ok) {
			const json = (await oiRes.value.json()) as OkxOiResponse;
			const oiUsdStr = json?.data?.[0]?.oiUsd;
			if (oiUsdStr) {
				const num = parseFloat(oiUsdStr);
				if (Number.isFinite(num) && num > 0) {
					openInterestUsd = num;
					oiVenue = "okx";
				}
			}
		}
	} catch (e) {
		console.warn("[OKX] Failed to fetch crypto metrics:", e);
	}

	// Fallback to CoinGecko public derivatives endpoint if OKX was blocked (e.g. Indonesian ISP DNS filter)
	if (fundingRate8hPct == null || openInterestUsd == null) {
		try {
			const cgRes = await fetch(
				"https://api.coingecko.com/api/v3/derivatives",
				{
					headers: {
						"User-Agent": BROWSER_USER_AGENT,
						Accept: "application/json",
					},
					cache: "no-store",
					signal: AbortSignal.timeout(6000),
				},
			);

			if (cgRes.ok) {
				const items = (await cgRes.json()) as Array<{
					market?: string;
					symbol?: string;
					index_id?: string;
					funding_rate?: number;
					last_traded_at?: number;
					open_interest?: number;
				}>;

				if (Array.isArray(items)) {
					const btcItem = items.find(
						(i) => i.index_id === "BTC" || i.symbol === "BTCUSDT",
					);
					if (btcItem) {
						if (
							fundingRate8hPct == null &&
							btcItem.funding_rate != null &&
							Number.isFinite(btcItem.funding_rate)
						) {
							fundingRate8hPct = btcItem.funding_rate;
							fundingAsOf = btcItem.last_traded_at;
							fundingProvider = "CoinGecko derivatives";
						}
						if (
							openInterestUsd == null &&
							btcItem.open_interest != null &&
							Number.isFinite(btcItem.open_interest)
						) {
							openInterestUsd = btcItem.open_interest;
							oiVenue = "coingecko";
						}
					}
				}
			}
		} catch (e) {
			console.warn("[Derivatives] CoinGecko fallback fetch error:", e);
		}
	}

	return {
		fundingRate8hPct,
		fundingRate7dAvg8hPct: fundingRate7dAvg8hPct ?? fundingRate8hPct,
		fundingAsOf,
		fundingProvider,
		openInterestUsd,
		oiVenue,
	};
}
