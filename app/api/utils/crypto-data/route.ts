import { type NextRequest, NextResponse } from "next/server";
import { checkAdmin } from "@/features/auth/actions";
import { redis } from "@/lib/core/redis";
import { runCryptoScan } from "@/services/market-data/crypto-research-store";

export const dynamic = "force-dynamic";

const REFRESH_LOCK_KEY = "crypto:research:refresh-lock";

export async function GET(request: NextRequest) {
	try {
		const wantsRefresh = request.nextUrl.searchParams.get("refresh") === "1";
		let refresh = false;
		if (wantsRefresh) {
			const isAdmin = await checkAdmin().catch(() => false);
			if (isAdmin) {
				refresh = true;
			} else {
				const claimed = await redis
					.set(REFRESH_LOCK_KEY, "1", { nx: true, ex: 600 })
					.catch(() => null);
				refresh = Boolean(claimed);
			}
		}
		const scan = await runCryptoScan(refresh);
		return NextResponse.json(scan);
	} catch (error) {
		console.error("[API:crypto-data] Failed to run crypto scan:", error);
		return NextResponse.json(
			{ error: "Crypto market scan is temporarily unavailable." },
			{ status: 503 },
		);
	}
}
