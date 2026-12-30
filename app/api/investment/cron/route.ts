import { NextResponse } from "next/server";
import { ENV_GLOBAL } from "@/lib/core/env";
import { isCronAuthorized } from "@/lib/server/cron-auth";
import { runRegimeAlerts } from "@/services/notifications/cron";

export const maxDuration = 60;

/**
 * API Route for triggering daily market regime alerts.
 * Secured via CRON_SECRET Authorization Bearer header or legacy query fallback.
 */
export async function GET(request: Request) {
	if (
		!isCronAuthorized(request, ENV_GLOBAL.CRON_SECRET, {
			allowQuerySecret: true,
		})
	) {
		console.warn("[API Cron] Unauthorized attempt blocked.");
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	try {
		await runRegimeAlerts();
		return NextResponse.json({
			success: true,
			message: "Regime alerts dispatched.",
		});
	} catch (error) {
		console.error("[API Cron] Failure:", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
