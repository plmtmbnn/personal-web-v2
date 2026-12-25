import { type NextRequest, NextResponse } from "next/server";
import { runCryptoScan } from "@/services/market-data/crypto-research-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
	try {
		const refresh = request.nextUrl.searchParams.get("refresh") === "1";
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
