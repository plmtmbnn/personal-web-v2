import { NextResponse } from "next/server";
import { checkAdmin } from "@/features/auth/actions";
import { ENV_GLOBAL } from "@/lib/core/env";
import { redis } from "@/lib/core/redis";

export async function GET() {
	const siteUrl = ENV_GLOBAL.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

	if (!(await checkAdmin())) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	if (!ENV_GLOBAL.STRAVA_CLIENT_ID || !ENV_GLOBAL.STRAVA_CLIENT_SECRET) {
		return NextResponse.redirect(
			new URL("/adventures/running?error=missing_credentials", siteUrl),
		);
	}

	const state = crypto.randomUUID();
	await redis.set(`strava:oauth:state:${state}`, "1", { ex: 600 });

	const authUrl = new URL("https://www.strava.com/oauth/authorize");
	authUrl.searchParams.set("client_id", ENV_GLOBAL.STRAVA_CLIENT_ID);
	authUrl.searchParams.set("redirect_uri", `${siteUrl}/api/strava/callback`);
	authUrl.searchParams.set("response_type", "code");
	authUrl.searchParams.set("scope", "activity:read_all");
	authUrl.searchParams.set("state", state);

	return NextResponse.redirect(authUrl);
}
