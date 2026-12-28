import { createClient, createAdminClient } from "@/lib/core/supabase-server";
import { createSession } from "@/lib/core/redis";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ENV_GLOBAL } from "@/lib/core/env";
import { sanitizeRedirectPath } from "@/features/auth/redirect";
import { getAuthMode } from "@/features/auth/types";

/**
 * Auth Callback Route
 * Handles PKCE exchange, profile verification, and custom Redis session management.
 * Supports flexible redirect to any admin page after successful authentication.
 */
export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const code = searchParams.get("code");
	const next = searchParams.get("next") ?? "/admin";
	const siteUrl = ENV_GLOBAL?.NEXT_PUBLIC_SITE_URL;
	if (
		!siteUrl ||
		(process.env.NODE_ENV === "production" &&
			/^https?:\/\/localhost(?::|\/|$)/i.test(siteUrl))
	) {
		console.error(
			"[Auth Callback] NEXT_PUBLIC_SITE_URL is not configured for production",
		);
		return NextResponse.json(
			{ error: "Server configuration error" },
			{ status: 500 },
		);
	}

	if (!code) {
		console.error("[Auth Callback] No code provided in URL");
		return NextResponse.redirect(
			new URL("/unauthorized?message=no_code", siteUrl),
		);
	}

	// Feature Toggle Check
	if (!ENV_GLOBAL?.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH) {
		console.warn("[Auth Callback] Google Auth is disabled via feature toggle");
		return NextResponse.redirect(new URL("/login?message=disabled", siteUrl));
	}

	const supabase = await createClient();

	// 1. Exchange PKCE Code for Session
	const { data, error } = await supabase.auth.exchangeCodeForSession(code);

	if (error || !data?.user) {
		console.error(
			"[Auth Callback] Code exchange failed:",
			error?.message || "No user data",
		);
		return NextResponse.redirect(
			new URL("/unauthorized?message=exchange_failed", siteUrl),
		);
	}

	const userId = data.user.id;

	// 2. Fetch Verification Status from Profiles
	const adminClient = await createAdminClient();
	const { data: profile, error: profileError } = await adminClient
		.from("profiles")
		.select("is_verified, is_admin")
		.eq("id", userId)
		.single();

	// Robust Logic: If profile is missing or error occurs, assume not verified
	const isVerified = profile?.is_verified ?? false;

	if (profileError) {
		console.warn(
			"[Auth Callback] Profile fetch warning:",
			profileError.message,
		);
	}

	if (!isVerified) {
		console.warn("[Auth Callback] User is not verified. Rejecting access.");
		await supabase.auth.signOut();
		return NextResponse.redirect(
			new URL("/unauthorized?message=pending", siteUrl),
		);
	}

	// 3. Always derive auth mode from server config so query params cannot bypass PIN 2FA
	const mode = getAuthMode();

	let sessionId: string;
	try {
		sessionId = await createSession(userId, {
			email: data.user.email,
			name:
				data.user.user_metadata?.full_name ||
				data.user.user_metadata?.name ||
				data.user.email?.split("@")[0],
			avatarUrl:
				data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture,
			isAdmin: Boolean(profile?.is_admin),
			googleAuthenticated: true,
			pinAuthenticated: mode === "login_only",
			mode,
		});
	} catch (redisError) {
		console.error("[Auth Callback] Redis session creation failed:", redisError);
		return NextResponse.redirect(
			new URL("/unauthorized?message=session_error", siteUrl),
		);
	}

	// 4. Set custom session cookie
	const cookieStore = await cookies();
	cookieStore.set("app_session", sessionId, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		maxAge: 604800 * 30, // 30 weeks
		path: "/",
	});

	// 5. Sanitize and validate redirect target
	const safeNext = sanitizeRedirectPath(next);

	// In serial mode, Google OAuth was Step 1. Prompt for Step 2 (Authenticator PIN)
	if (mode === "serial") {
		return NextResponse.redirect(
			new URL(
				`/login?step=pin&mode=serial&next=${encodeURIComponent(safeNext)}`,
				siteUrl,
			),
		);
	}

	return NextResponse.redirect(new URL(safeNext, siteUrl));
}
