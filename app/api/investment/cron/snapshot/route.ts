import { ENV_GLOBAL } from "@/lib/core/env";
import { isCronAuthorized } from "@/lib/server/cron-auth";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getInvestmentCompass } from "@/features/investment/actions";
import { syncFred } from "@/features/investment/macro/fred-sync";
import {
	createMacroPostgres,
	postgresFredStore,
} from "@/features/investment/macro/postgres";
import { HOSTED_SERIES } from "@/features/investment/macro/series";
import { redis, CACHE_KEYS } from "@/lib/core/redis";
import { syncIdxStockSummary } from "@/services/market-data/idx-flows";
import { syncIdxResearch } from "@/services/market-data/idx-research-store";
import { syncCryptoResearch } from "@/services/market-data/crypto-research-store";
import { jakartaDate } from "@/services/market-data/provenance";

export const maxDuration = 180;

async function refreshHostedMacro() {
	if (process.env.MACRO_RESEARCH_ENABLED !== "1") return { state: "disabled" };
	const key = process.env.FRED_API_KEY;
	if (!key?.trim())
		return { state: "failed", error: "FRED API key is missing" };

	try {
		const signal = AbortSignal.timeout(50_000);
		const store = postgresFredStore(createMacroPostgres(signal));
		const results = await syncFred(store, key, { ids: HOSTED_SERIES, signal });
		const failed = results.filter((row) => !row.synced);
		if (!failed.length) return { state: "synced", results };
		console.warn("[Cron:Snapshot] Macro series failed to sync", failed);
		return {
			state: failed.length === results.length ? "failed" : "partial",
			results,
		};
	} catch {
		console.warn("[Cron:Snapshot] Hosted macro sync could not finish");
		return {
			state: "failed",
			error: "Macro sync could not finish. Check database setup and cron logs.",
		};
	}
}

/**
 * The external cron refreshes the Compass snapshot, IDX research, and hosted macro data.
 */
export async function GET(request: Request) {
	// 1. Verify Authorization
	if (
		!isCronAuthorized(request, ENV_GLOBAL.CRON_SECRET, {
			allowQuerySecret: true,
		})
	) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const macroSync = refreshHostedMacro();
	const cryptoSync = syncCryptoResearch();
	try {
		// 2. Refresh IDX stock summary & 10-day ring buffer from peoel-screener-py
		const stockSync = await syncIdxStockSummary(true);
		const research = stockSync.success
			? await syncIdxResearch()
			: { state: "waiting", reason: "IDX summary sync failed." };

		// 3. Finish hosted FRED sync before Compass refresh so both paths do not hit FRED concurrently
		const macroResult = await macroSync;
		const data = await getInvestmentCompass(true, true);

		// 4. Generate today's date key (e.g. '2026-12-20')
		const today = jakartaDate(data.fetchedAt ?? Date.now());
		const cacheKey = CACHE_KEYS.COMPASS_SNAPSHOT(today);

		// 5. Save to Redis (7 day TTL, rolling window for weekly deltas)
		const sevenDaysInSeconds = 7 * 24 * 60 * 60;
		await redis.set(cacheKey, JSON.stringify(data), { ex: sevenDaysInSeconds });
		try {
			revalidateTag("compass-data", { expire: 0 });
		} catch {
			// Ignore outside Next request cache context (e.g. direct unit tests)
		}

		// Maintain compact 90-day regime score ring for 5D/20D trajectory deltas
		if (data.engineOutput?.regimes) {
			const ringKey = "compass:regime:history:90d";
			try {
				const rawRing = await redis.get<
					| Record<string, { global: number; ihsg: number; crypto: number }>
					| string
				>(ringKey);
				const ring =
					typeof rawRing === "string"
						? JSON.parse(rawRing)
						: rawRing && typeof rawRing === "object"
							? { ...rawRing }
							: {};
				ring[today] = {
					global: data.engineOutput.regimes.global.score,
					ihsg: data.engineOutput.regimes.ihsg.score,
					crypto: data.engineOutput.regimes.crypto.score,
				};
				const keep = Object.keys(ring).sort().slice(-90);
				const pruned: Record<
					string,
					{ global: number; ihsg: number; crypto: number }
				> = {};
				for (const d of keep) pruned[d] = ring[d];
				await redis.set(ringKey, JSON.stringify(pruned));
			} catch {
				// Ring buffer update is best-effort
			}
		}

		if (macroResult.state === "synced" || macroResult.state === "partial") {
			try {
				revalidateTag("macro-research", { expire: 0 });
			} catch {
				// Ignore outside Next request cache context (e.g. direct unit tests)
			}
		}

		return NextResponse.json({
			success: true,
			message: `Snapshot recorded for ${today}`,
			regime:
				data.sentiment.traditional?.fear_and_greed?.rating ??
				data.engineOutput?.regimes.ihsg.state,
			stockSync,
			research,
			cryptoSync: await cryptoSync,
			macroSync: macroResult,
		});
	} catch (error) {
		console.error("[Cron:Snapshot] Failed:", error);
		return NextResponse.json(
			{
				error: "Internal Server Error",
				macroSync: await macroSync,
			},
			{ status: 500 },
		);
	}
}
