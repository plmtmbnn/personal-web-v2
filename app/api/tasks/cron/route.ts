import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runTaskReminders } from "@/services/notifications/cron";

function isAuthorized(authHeader: string | null, expectedSecret: string) {
	if (!authHeader?.startsWith("Bearer ")) return false;
	const token = authHeader.slice(7);
	const provided = Buffer.from(token);
	const expected = Buffer.from(expectedSecret);
	return (
		provided.length === expected.length && timingSafeEqual(provided, expected)
	);
}

/**
 * API Route for triggering task reminders.
 * Secured via Authorization: Bearer CRON_SECRET header.
 */
export async function GET(request: Request) {
	const authHeader = request.headers.get("Authorization");
	const CRON_SECRET = process.env.CRON_SECRET;

	if (!CRON_SECRET || !isAuthorized(authHeader, CRON_SECRET)) {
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
