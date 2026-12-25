import { type NextRequest, NextResponse } from "next/server";
import { inspectSingleCryptoSymbol } from "@/services/market-data/crypto-research-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
	const rawSymbol = request.nextUrl.searchParams.get("symbol")?.trim() ?? "";
	if (!/^[A-Za-z0-9]{1,15}$/.test(rawSymbol)) {
		return NextResponse.json(
			{ error: "Invalid crypto symbol parameter." },
			{ status: 400 },
		);
	}

	try {
		const refresh = request.nextUrl.searchParams.get("refresh") === "1";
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
