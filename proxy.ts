import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ENV_GLOBAL } from "@/lib/core/env";
import { getAuthSession, refreshSession } from "@/lib/core/redis";

const SESSION_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Proxy for automatic Supabase session refresh
 * Runs on every request to admin/protected routes
 */
export async function proxy(request: NextRequest) {
	let supabaseResponse = NextResponse.next({
		request,
	});

	const cookies = request.cookies.getAll();
	const hasSupabaseCookie = cookies.some((cookie) =>
		cookie.name.startsWith("sb-"),
	);
	const appSessionId = request.cookies.get("app_session")?.value;

	if (!hasSupabaseCookie && !appSessionId) {
		return supabaseResponse;
	}

	if (hasSupabaseCookie) {
		const supabase = createServerClient(
			ENV_GLOBAL.NEXT_PUBLIC_SUPABASE_URL!,
			ENV_GLOBAL.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
			{
				cookies: {
					getAll() {
						return request.cookies.getAll();
					},
					setAll(cookiesToSet) {
						cookiesToSet.forEach(({ name, value }) => {
							request.cookies.set(name, value);
						});
						supabaseResponse = NextResponse.next({
							request,
						});
						cookiesToSet.forEach(({ name, value, options }) => {
							supabaseResponse.cookies.set(name, value, options);
						});
					},
				},
			},
		);

		const { error } = await supabase.auth.getUser();
		if (
			error &&
			!error.message?.toLowerCase().includes("session missing") &&
			error.name !== "AuthSessionMissingError"
		) {
			console.warn("[Proxy] Auth error:", error.message);
		}
	}

	if (appSessionId) {
		try {
			const session = await getAuthSession(appSessionId);
			if (
				session &&
				Date.now() - session.lastRefreshedAt > SESSION_REFRESH_INTERVAL_MS
			) {
				await refreshSession(appSessionId);
			}
		} catch (err) {
			console.error("[Proxy] Failed to refresh Redis session:", err);
		}
	}

	return supabaseResponse;
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|css|js|json|xml|txt|webmanifest)$|api).*)",
	],
};
