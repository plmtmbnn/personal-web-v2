import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Ratelimit } from "@upstash/ratelimit";
import { z } from "zod";
import { ENV_GLOBAL } from "@/lib/core/env";
import { verifySync } from "otplib";
import {
	createSession,
	getAuthSession,
	redis,
	updateSessionPinAuth,
} from "@/lib/core/redis";
import { getClientIp } from "@/lib/server/client-ip";

const pinBodySchema = z.object({
	pin: z.string().regex(/^\d{6}$/, "Invalid PIN format"),
});

const ratelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(5, "10 m"),
	analytics: true,
	prefix: "@upstash/ratelimit/pinguard",
});

/**
 * PIN Verification Endpoint with Rate Limiting & Centralized Session Synchronization
 */
export async function POST(request: Request) {
	try {
		const ip = getClientIp(request);
		const { success, limit, reset, remaining } = await ratelimit.limit(ip);

		if (!success) {
			return NextResponse.json(
				{ error: "Too many attempts. Please try again in 10 minutes." },
				{
					status: 429,
					headers: {
						"X-RateLimit-Limit": limit.toString(),
						"X-RateLimit-Remaining": remaining.toString(),
						"X-RateLimit-Reset": reset.toString(),
					},
				},
			);
		}

		const parsed = pinBodySchema.safeParse(
			await request.json().catch(() => null),
		);
		if (!parsed.success) {
			return NextResponse.json(
				{ error: "Invalid PIN format" },
				{ status: 400 },
			);
		}
		const { pin } = parsed.data;

		const secret = ENV_GLOBAL?.TOTP_SECRET;

		if (!secret) {
			console.error("TOTP_SECRET is not configured");
			return NextResponse.json(
				{ error: "Server configuration error" },
				{ status: 500 },
			);
		}

		const result = verifySync({ token: pin, secret });

		if (!result.valid) {
			return NextResponse.json(
				{ authenticated: false, error: "Incorrect Authenticator Code" },
				{ status: 401 },
			);
		}

		// 3. Centralized Session Integration
		// When PIN is valid, update existing session (e.g. Serial mode Step 2)
		// or establish a new verified session (e.g. PIN-only mode).
		const cookieStore = await cookies();
		let sessionId = cookieStore.get("app_session")?.value;

		if (sessionId) {
			const existingSession = await getAuthSession(sessionId);
			if (existingSession) {
				await updateSessionPinAuth(sessionId);
			} else {
				// Re-create session if metadata was missing
				sessionId = await createSession("pin-admin", {
					isAdmin: true,
					pinAuthenticated: true,
					mode: "pin_only",
				});
				cookieStore.set("app_session", sessionId, {
					httpOnly: true,
					secure: process.env.NODE_ENV === "production",
					sameSite: "lax",
					maxAge: 604800 * 30, // 30 weeks
					path: "/",
				});
			}
		} else {
			// No existing session: create a new session with PIN verified (PIN-only flow)
			sessionId = await createSession("pin-admin", {
				isAdmin: true,
				pinAuthenticated: true,
				mode: "pin_only",
			});
			cookieStore.set("app_session", sessionId, {
				httpOnly: true,
				secure: process.env.NODE_ENV === "production",
				sameSite: "lax",
				maxAge: 604800 * 30, // 30 weeks
				path: "/",
			});
		}

		return NextResponse.json({ authenticated: true });
	} catch (error) {
		console.error("PIN Verification Error:", error);
		return NextResponse.json(
			{ error: "Internal Server Error" },
			{ status: 500 },
		);
	}
}
