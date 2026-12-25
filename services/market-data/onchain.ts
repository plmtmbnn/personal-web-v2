import { buildFetchInit, BROWSER_USER_AGENT } from "./http";
import type { FetchPolicy } from "./types";

export interface CryptoOnChainSnapshot {
	mvrvZScore?: number | null;
	nupl?: number | null;
	asOf?: string;
	updatedAt?: number;
}

/**
 * Fetches Bitcoin MVRV (Market Value to Realized Value) ratio.
 *
 * Primary: CoinMetrics Community API (`CapMVRVCur`, daily cadence, no API key).
 * Fallback: Blockchain.info public charts API (`metadata=false` required to avoid 404).
 *
 * MVRV > 3.7 indicates overheat, MVRV < 1.0 indicates accumulation.
 */
export async function fetchBitcoinMvrvObservation(
	policy: FetchPolicy,
): Promise<{ value: number; asOf?: number; provider: string } | null> {
	try {
		const cmUrl =
			"https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur&frequency=1d&page_size=5";
		const cmRes = await fetch(
			cmUrl,
			buildFetchInit(policy, {
				Accept: "application/json",
				"User-Agent": BROWSER_USER_AGENT,
			}),
		);
		if (cmRes.ok) {
			const cmJson = await cmRes.json();
			const rows = Array.isArray(cmJson?.data) ? cmJson.data : [];
			for (let i = rows.length - 1; i >= 0; i--) {
				const row = rows[i];
				const val = Number(row?.CapMVRVCur);
				const timeMs = Date.parse(row?.time ?? "");
				if (Number.isFinite(val) && val > 0 && Number.isFinite(timeMs)) {
					return {
						value: val,
						asOf: Math.floor(timeMs / 1000),
						provider: "CoinMetrics",
					};
				}
			}
		} else {
			console.warn(`CoinMetrics MVRV error: ${cmRes.status}`);
		}
	} catch (error) {
		console.warn("CoinMetrics MVRV fetch failed:", error);
	}

	const endpoints = [
		"https://api.blockchain.info/charts/mvrv?timespan=5days&sampled=true&metadata=false&cors=true&format=json",
		"https://api.blockchain.info/charts/mvrv?timespan=30days&sampled=true&metadata=false&cors=true&format=json",
	];

	for (const url of endpoints) {
		try {
			const response = await fetch(
				url,
				buildFetchInit(policy, {
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				}),
			);

			if (!response.ok) {
				console.warn(`Blockchain.info MVRV error (${url}): ${response.status}`);
				continue;
			}

			const data = await response.json();
			const values = data?.values;

			if (Array.isArray(values) && values.length > 0) {
				const lastPoint = values[values.length - 1];
				if (
					lastPoint &&
					typeof lastPoint.y === "number" &&
					Number.isFinite(lastPoint.y) &&
					lastPoint.y > 0
				) {
					return {
						value: lastPoint.y,
						asOf: typeof lastPoint.x === "number" ? lastPoint.x : undefined,
						provider: "Blockchain.com",
					};
				}
			}
		} catch (error) {
			console.warn("Blockchain.info MVRV fetch failed:", error);
		}
	}

	return null;
}

export async function fetchBitcoinMvrv(
	policy: FetchPolicy,
): Promise<number | null> {
	return (await fetchBitcoinMvrvObservation(policy))?.value ?? null;
}
