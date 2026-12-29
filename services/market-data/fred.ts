import { ENV_GLOBAL } from "@/lib/core/env";
import { buildFetchInit, BROWSER_USER_AGENT } from "./http";
import type { FetchPolicy, MacroSeries } from "./types";
import { FRED_SERIES } from "./registry";

const FRED_API_URL = "https://api.stlouisfed.org/fred/series/observations";

export async function fetchFredSeries(
	seriesId: string,
	policy: FetchPolicy,
	options?: { units?: string },
): Promise<MacroSeries | null> {
	const apiKey = ENV_GLOBAL.FRED_API_KEY;
	if (!apiKey) {
		policy.onError?.("FRED credentials are not configured");
		console.warn("[FRED] Missing FRED_API_KEY in environment variables.");
		return null;
	}

	// We only need the last ~2 years of data to show trends
	const observationStart = new Date();
	observationStart.setFullYear(observationStart.getFullYear() - 2);
	const observationStartStr = observationStart.toISOString().split("T")[0];

	const url = new URL(FRED_API_URL);
	url.searchParams.set("series_id", seriesId);
	url.searchParams.set("api_key", apiKey);
	url.searchParams.set("file_type", "json");
	url.searchParams.set("observation_start", observationStartStr);
	url.searchParams.set("sort_order", "asc"); // We want chronological order
	if (options?.units) {
		url.searchParams.set("units", options.units);
	}

	const maxAttempts = 3;
	const fredPolicy: FetchPolicy = {
		...policy,
		timeoutMs: policy.timeoutMs ?? 12_000,
	};
	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		try {
			const res = await fetch(
				url.toString(),
				buildFetchInit(fredPolicy, {
					Accept: "application/json",
					"User-Agent": BROWSER_USER_AGENT,
				}),
			);

			if (!res.ok) {
				const retryable = res.status === 429 || res.status >= 500;
				if (retryable && attempt < maxAttempts - 1) {
					if (process.env.NODE_ENV !== "test") {
						await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
					}
					continue;
				}
				policy.onError?.(`FRED HTTP ${res.status}`);
				console.error(
					`[FRED] API returned ${res.status} for series ${seriesId}`,
				);
				return null;
			}

			const data = await res.json();
			if (!data?.observations || !Array.isArray(data.observations)) {
				policy.onError?.("Invalid FRED observations response");
				console.error(
					`[FRED] Invalid response structure for series ${seriesId}`,
				);
				return null;
			}

			// Filter out invalid observations (FRED sometimes returns "." for missing data)
			const validObs = data.observations
				.filter(
					(obs: any) =>
						obs.value &&
						obs.value !== "." &&
						Number.isFinite(Number(obs.value)) &&
						/^\d{4}-\d{2}-\d{2}$/.test(obs.date),
				)
				.map((obs: any) => ({
					date: obs.date,
					value: Number(obs.value),
				}));

			if (!validObs.length) {
				policy.onError?.("FRED returned no usable observations");
				return null;
			}
			return {
				id: seriesId,
				name: seriesId,
				frequency:
					FRED_SERIES.find((series) => series.id === seriesId)?.frequency ??
					"Daily",
				units: "Unknown",
				data: validObs,
			};
		} catch (e) {
			const isTimeout =
				e instanceof Error &&
				(e.name === "TimeoutError" || e.name === "AbortError");
			// Cap timeout retries at 1 so slow FRED responses do not blow serverless budgets.
			if (attempt < (isTimeout ? 1 : maxAttempts - 1)) {
				if (process.env.NODE_ENV !== "test") {
					await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
				}
				continue;
			}
			policy.onError?.(
				isTimeout ? "FRED request timed out" : "FRED request failed",
			);
			console.error(`[FRED] Fetch failed for series ${seriesId}:`, e);
			return null;
		}
	}
	return null;
}
