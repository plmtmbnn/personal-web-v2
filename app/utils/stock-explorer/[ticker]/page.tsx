import type { Metadata } from "next";
import StockDetailPageView from "@/features/utils/stock-tools/stock-explorer/components/analyst/StockDetailPageView";

export async function generateMetadata({
	params,
}: {
	params: Promise<{ ticker: string }>;
}): Promise<Metadata> {
	const { ticker } = await params;
	const symbol = ticker.trim().toUpperCase();
	return {
		title: `${symbol} Stock Analysis | IDX Stock Explorer`,
		description: `Swing verdict, 260-session VCP structure, foreign flow, and BEI price bounds for ${symbol}.`,
	};
}

export default async function StockDetailPage({
	params,
}: {
	params: Promise<{ ticker: string }>;
}) {
	const { ticker } = await params;
	return <StockDetailPageView ticker={ticker} />;
}
