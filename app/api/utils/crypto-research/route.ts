import { type NextRequest, NextResponse } from "next/server";
import { checkAdmin } from "@/features/auth/actions";
import { redis } from "@/lib/core/redis";
import { inspectSingleCryptoSymbol } from "@/services/market-data/crypto-research-store";
import { isEligibleCryptoSymbol } from "@/services/market-data/crypto-universe";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
	const rawSymbol = request.nextUrl.searchParams.get("symbol")?.trim() ?? "";
	const normalized = rawSymbol.toUpperCase().replace(/USDT$/, "");
	if (
		!/^[A-Za-z0-9]{1,15}$/.test(rawSymbol) ||
		!isEligibleCryptoSymbol(normalized)
	) {
		return NextResponse.json(
			{ error: "Invalid crypto symbol parameter." },
			{ status: 400 },
		);
	}

	try {
		const wantsRefresh = request.nextUrl.searchParams.get("refresh") === "1";
		let refresh = false;
		if (wantsRefresh) {
			const isAdmin = await checkAdmin().catch(() => false);
			if (isAdmin) {
				refresh = true;
			} else {
				const lockKey = `crypto:research:refresh:${normalized}`;
				const claimed = await redis
					.set(lockKey, "1", { nx: true, ex: 600 })
					.catch(() => null);
				refresh = Boolean(claimed);
			}
		}
		const result = await inspectSingleCryptoSymbol(rawSymbol, refresh);
		if (!result) {
			return NextResponse.json(
				{
					error: `Symbol ${rawSymbol.toUpperCase()} was not found on spot USDT pairs.`,
				},
				{ status: 404 },
			);
		}
		return NextResponse.json(result);
	} catch (error) {
		console.error("[API:crypto-research] Symbol lookup failed:", error);
		return NextResponse.json(
			{ error: "Crypto research lookup failed." },
			{ status: 503 },
		);
	}
}
