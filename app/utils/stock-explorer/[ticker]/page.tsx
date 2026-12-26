import type { Metadata } from "next";
import { cache } from "react";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import {
	getStockDataSnapshot,
	getTickerHistoryRingBuffer,
} from "@/lib/core/redis";
import { getCachedInvestmentCompass } from "@/features/investment/actions";
import { getIdxPosture } from "@/features/investment/lib/idx-posture";
import { FALLBACK_IDX_STOCKS } from "@/features/utils/stock-tools/stock-explorer/data/fallbackData";
import {
	readIdxOutcomes,
	readIdxResearch,
} from "@/services/market-data/idx-research-store";
import { idxEvidence, sessionDate } from "@/services/market-data/provenance";
import type { ResearchEvidenceResponse } from "@/features/utils/stock-tools/stock-explorer/components/analyst/ResearchEvidence";
import StockDetailPageView from "@/features/utils/stock-tools/stock-explorer/components/analyst/StockDetailPageView";

const VALID_TICKER = /^[A-Z0-9]{1,10}$/;

const loadStockSnapshot = cache(() => getStockDataSnapshot().catch(() => null));

export async function generateMetadata({
	params,
}: {
	params: Promise<{ ticker: string }>;
}): Promise<Metadata> {
	const { ticker } = await params;
	const symbol = ticker.trim().toUpperCase();
	const valid = VALID_TICKER.test(symbol);
	const snapshot = valid ? await loadStockSnapshot() : null;
	const pool = snapshot?.data.length ? snapshot.data : FALLBACK_IDX_STOCKS;
	const matched = valid
		? pool.some((row) => row.StockCode.toUpperCase() === symbol)
		: false;

	return createMetadata({
		title: `${symbol} IDX Swing Analysis`,
		description: `Swing verdict, 260-session VCP structure, foreign flow, and BEI price bounds for ${symbol}.`,
		path: `/utils/stock-explorer/${encodeURIComponent(symbol)}`,
		noIndex: !matched,
	});
}

export default async function StockDetailPage({
	params,
}: {
	params: Promise<{ ticker: string }>;
}) {
	const { ticker } = await params;
	const clean = ticker.trim().toUpperCase();

	let initialMarket = null;
	let initialResearch: ResearchEvidenceResponse | null = null;
	if (VALID_TICKER.test(clean)) {
		try {
			const snapshot = await loadStockSnapshot();
			const data = snapshot?.data.length ? snapshot.data : FALLBACK_IDX_STOCKS;
			const source = data === FALLBACK_IDX_STOCKS ? "fallback_static" : "redis";
			const [tickerHistory10d, compass, idxResearch, idxOutcomes] =
				await Promise.all([
					source === "redis" ? getTickerHistoryRingBuffer() : null,
					getCachedInvestmentCompass().catch(() => null),
					readIdxResearch().catch(() => null),
					readIdxOutcomes().catch(() => []),
				]);
			const observedSession = sessionDate(data[0]?.Date);
			const stockEvidence = idxEvidence(
				observedSession,
				new Date().toISOString(),
				source === "fallback_static"
					? "static"
					: (snapshot?.origin ?? "unknown"),
				compass?.markets.ihsgFlows?.asOf,
				snapshot?.retrievedAt,
			);
			const compassBridge = compass ? getIdxPosture(compass) : null;
			if (compassBridge) compassBridge.stockEvidence = stockEvidence;
			initialMarket = {
				data,
				tickerHistory10d: tickerHistory10d ?? undefined,
				compassBridge,
				metadata: { stockEvidence },
			};
			if (idxResearch) {
				initialResearch = {
					session: idxResearch.session ?? null,
					version: idxResearch.version ?? null,
					evidence: idxResearch.results[clean] ?? null,
					outcomes: idxOutcomes.filter((outcome) => outcome.symbol === clean),
				};
			}
		} catch {
			initialMarket = null;
			initialResearch = null;
		}
	}

	const matched = initialMarket?.data.find(
		(row) => row.StockCode.toUpperCase() === clean,
	);
	const jsonLd = matched
		? {
				"@context": "https://schema.org",
				"@graph": [
					{
						"@type": "WebPage",
						name: `${clean} IDX Swing Analysis`,
						description: `Swing analysis for ${matched.StockName} (${clean}).`,
						url: `${SITE.url}/utils/stock-explorer/${encodeURIComponent(clean)}`,
						author: { "@type": "Person", name: SITE.name, url: SITE.url },
					},
					{
						"@type": "BreadcrumbList",
						itemListElement: [
							{
								"@type": "ListItem",
								position: 1,
								name: "Home",
								item: SITE.url,
							},
							{
								"@type": "ListItem",
								position: 2,
								name: "IDX Swing Scanner",
								item: `${SITE.url}/utils/stock-explorer`,
							},
							{
								"@type": "ListItem",
								position: 3,
								name: clean,
								item: `${SITE.url}/utils/stock-explorer/${encodeURIComponent(clean)}`,
							},
						],
					},
				],
			}
		: null;

	return (
		<>
			{jsonLd && (
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
				/>
			)}
			<StockDetailPageView
				ticker={clean}
				initialMarket={initialMarket}
				initialResearch={initialResearch}
			/>
		</>
	);
}
