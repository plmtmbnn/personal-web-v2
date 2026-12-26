import { NextResponse } from "next/server";
import { ENV_GLOBAL } from "@/lib/core/env";
import { runRegimeAlerts } from "@/services/notifications/cron";

/**
 * API Route for triggering daily market regime alerts.
 * Secured via CRON_SECRET Authorization Bearer header or query fallback.
 */
export async function GET(request: Request) {
	const authHeader = request.headers.get("Authorization");
	const { searchParams } = new URL(request.url);
	const bearer = authHeader?.replace(/^Bearer\s+/i, "").trim();
	const secret = bearer || searchParams.get("secret");

	const CRON_SECRET = ENV_GLOBAL.CRON_SECRET;

	// Security check: Fail shut if CRON_SECRET is not configured or secret is invalid
	if (!CRON_SECRET || secret !== CRON_SECRET) {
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
		const message =
			error instanceof Error ? error.message : "Internal server error";
		console.error("[API Cron] Failure:", message);
		return NextResponse.json({ error: message }, { status: 500 });
	}
}
