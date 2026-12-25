import type { Metadata } from "next";
import CryptoDetailPageView from "@/features/utils/stock-tools/crypto-explorer/components/analyst/CryptoDetailPageView";

export async function generateMetadata({
	params,
}: {
	params: Promise<{ symbol: string }>;
}): Promise<Metadata> {
	const { symbol } = await params;
	const clean = symbol.trim().toUpperCase().replace(/USDT$/, "");
	return {
		title: `${clean} Spot Swing Analysis | Crypto Explorer`,
		description: `1x Spot swing verdict, 365-day structure, ALT/BTC relative strength, spot taker CVD, and perpetual funding check for ${clean}.`,
	};
}

export default async function CryptoSymbolDetailPage({
	params,
}: {
	params: Promise<{ symbol: string }>;
}) {
	const { symbol } = await params;
	return <CryptoDetailPageView symbol={symbol} />;
}
