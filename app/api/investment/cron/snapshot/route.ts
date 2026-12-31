import { ENV_GLOBAL } from "@/lib/core/env";
import { isCronAuthorized } from "@/lib/server/cron-auth";
import { revalidateTag } from "next/cache";
import { after, NextResponse } from "next/server";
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
import { runRegimeAlerts } from "@/services/notifications/cron";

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
async function runSnapshotPipeline() {
	const macroSync = refreshHostedMacro();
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

		if (typeof runRegimeAlerts === "function") {
			try {
				await runRegimeAlerts(data);
			} catch (alertErr) {
				console.warn("[Cron:Snapshot] Regime alert dispatch failed:", alertErr);
			}
		}

		// Run crypto swing research after Compass snapshot settles so cached shortlist gets fresh posture
		const cryptoSync = await syncCryptoResearch();

		return {
			ok: true as const,
			payload: {
				success: true,
				message: `Snapshot recorded for ${today}`,
				regime: data.engineOutput?.regimes.ihsg.state,
				stockSync,
				research,
				cryptoSync,
				macroSync: macroResult,
			},
		};
	} catch (error) {
		console.error("[Cron:Snapshot] Failed:", error);
		return {
			ok: false as const,
			payload: {
				error: "Internal Server Error",
				macroSync: await macroSync,
			},
		};
	}
}

/**
 * The external cron refreshes the Compass snapshot, IDX research, and hosted macro data.
 * Default mode returns 202 immediately via Next.js after() so cron-job.org (30s limit) never times out.
 * Pass ?sync=1 to await the full pipeline synchronously (manual debugging or tests).
 */
export async function GET(request: Request) {
	if (
		!isCronAuthorized(request, ENV_GLOBAL.CRON_SECRET, {
			allowQuerySecret: true,
		})
	) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const runSync = new URL(request.url).searchParams.get("sync") === "1";
	if (runSync) {
		const result = await runSnapshotPipeline();
		return NextResponse.json(result.payload, {
			status: result.ok ? 200 : 500,
		});
	}

	after(async () => {
		await runSnapshotPipeline();
	});
	return NextResponse.json(
		{
			accepted: true,
			message: "Snapshot refresh scheduled.",
		},
		{ status: 202 },
	);
}
