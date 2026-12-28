import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/server/cron-auth";
import { runTaskReminders } from "@/services/notifications/cron";

/**
 * API Route for triggering task reminders.
 * Secured via Authorization: Bearer CRON_SECRET header.
 */
export async function GET(request: Request) {
	if (!isCronAuthorized(request, process.env.CRON_SECRET)) {
		console.warn("[API Cron] Unauthorized attempt blocked.");
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	try {
		await runTaskReminders();
		return NextResponse.json({
			success: true,
			message: "Reminders dispatched.",
		});
	} catch (error) {
		console.error("[API Cron] Failure:", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
