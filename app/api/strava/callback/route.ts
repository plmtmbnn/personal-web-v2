import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkAdmin } from "@/features/auth/actions";
import { redis } from "@/lib/core/redis";
import { ENV_GLOBAL } from "@/lib/core/env";
import type { StravaTokenData } from "@/services/strava/service";

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const code = searchParams.get("code");
	const error = searchParams.get("error");
	const scope = searchParams.get("scope");
	const state = searchParams.get("state");

	const siteUrl = ENV_GLOBAL.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

	if (!(await checkAdmin())) {
		return NextResponse.redirect(
			new URL("/adventures/running?error=unauthorized", siteUrl),
		);
	}

	if (error) {
		console.error("Strava OAuth error callback:", error);
		return NextResponse.redirect(
			new URL(
				`/adventures/running?error=${encodeURIComponent(error)}`,
				siteUrl,
			),
		);
	}

	const stateKey = state ? `strava:oauth:state:${state}` : null;
	const validState = stateKey ? await redis.get(stateKey) : null;
	if (!stateKey || !validState) {
		return NextResponse.redirect(
			new URL("/adventures/running?error=invalid_state", siteUrl),
		);
	}
	await redis.del(stateKey);

	if (!code) {
		return NextResponse.redirect(
			new URL("/adventures/running?error=no_code", siteUrl),
		);
	}

	// Verify scope
	const hasRequiredScope =
		scope &&
		(scope.includes("activity:read_all") || scope.includes("activity:read"));
	if (!hasRequiredScope) {
		console.error(
			"Strava OAuth scope error: missing activity:read_all / activity:read in:",
			scope,
		);
		return NextResponse.redirect(
			new URL("/adventures/running?error=insufficient_permissions", siteUrl),
		);
	}

	if (!ENV_GLOBAL.STRAVA_CLIENT_ID || !ENV_GLOBAL.STRAVA_CLIENT_SECRET) {
		console.error("Missing Strava credentials in environment.");
		return NextResponse.redirect(
			new URL("/adventures/running?error=missing_credentials", siteUrl),
		);
	}

	try {
		console.log("Exchanging Strava authorization code for tokens...");
		const response = await fetch("https://www.strava.com/oauth/token", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				client_id: ENV_GLOBAL.STRAVA_CLIENT_ID,
				client_secret: ENV_GLOBAL.STRAVA_CLIENT_SECRET,
				code,
				grant_type: "authorization_code",
			}),
		});

		if (!response.ok) {
			const errText = await response.text();
			throw new Error(
				`Failed to exchange code: ${response.status} - ${errText}`,
			);
		}

		const data = await response.json();

		const tokenData: StravaTokenData = {
			access_token: String(data.access_token || ""),
			refresh_token: String(data.refresh_token || ""),
			expires_at: Number(data.expires_at || 0),
			athlete_id: data.athlete?.id ? Number(data.athlete.id) : undefined,
		};

		// Store in Redis (30 days — refresh tokens don't expire, keep them durable)
		await redis.set("strava:token_data", JSON.stringify(tokenData), {
			ex: 60 * 60 * 24 * 30,
		});

		// Invalidate cached data to pull immediately
		await redis.del("strava:activities");
		await redis.del("strava:stats");
		revalidateTag("strava-runs", { expire: 0 });
		revalidateTag("strava-stats", { expire: 0 });
		revalidatePath("/adventures/running");
		revalidatePath("/");

		return NextResponse.redirect(
			new URL("/adventures/running?success=true", siteUrl),
		);
	} catch (err: any) {
		console.error("Strava OAuth token exchange exception:", err);
		return NextResponse.redirect(
			new URL(
				`/adventures/running?error=${encodeURIComponent(err.message || "token_exchange_failed")}`,
				siteUrl,
			),
		);
	}
}
