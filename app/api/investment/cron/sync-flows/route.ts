import { NextResponse } from "next/server";
import { fetchIhsgForeignFlow } from "@/services/market-data/idx-flows";
import { ENV_GLOBAL } from "@/lib/core/env";
import { isCronAuthorized } from "@/lib/server/cron-auth";

export const dynamic = "force-dynamic";

/**
 * API Route for forcing an end-of-day IHSG Net Foreign Flow sync.
 * Designed to be triggered by Vercel Cron at 16:30 Jakarta Time (09:30 UTC).
 * Secured via CRON_SECRET Authorization Bearer header or legacy query fallback.
 */
export async function GET(request: Request) {
	if (
		!isCronAuthorized(request, ENV_GLOBAL.CRON_SECRET, {
			allowQuerySecret: true,
		})
	) {
		console.warn("[API Cron Sync] Unauthorized attempt blocked.");
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	try {
		// Use fresh: true to ensure we bypass any intermediate data caching layer
		// and directly fetch/scrape the closing data from IDX.
		const flowSnapshot = await fetchIhsgForeignFlow({
			revalidate: 0,
			fresh: true,
		});

		if (!flowSnapshot) {
			console.warn(
				"[API Cron Sync] Synchronization failed: Unable to fetch flows.",
			);
			return NextResponse.json(
				{ error: "Fetch failed or returned null" },
				{ status: 502 },
			);
		}

		console.log("[API Cron Sync] Synchronized IHSG foreign flows", {
			asOf: flowSnapshot.asOf,
			netBuySell1dIdr: flowSnapshot.netBuySell1dIdr,
		});

		return NextResponse.json({
			success: true,
			message: "IHSG Foreign Flows synchronized.",
			data: flowSnapshot,
		});
	} catch (error) {
		console.error("[API Cron Sync] Failure:", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
