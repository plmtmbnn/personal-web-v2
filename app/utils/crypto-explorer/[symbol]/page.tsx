import type { Metadata } from "next";
import { cache } from "react";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import { redis } from "@/lib/core/redis";
import type { CryptoScanResponse } from "@/features/utils/stock-tools/crypto-explorer/types";
import { normalizeCryptoSymbol } from "@/features/utils/stock-tools/crypto-explorer/utils/formatters";
import { inspectSingleCryptoSymbol } from "@/services/market-data/crypto-research-store";
import CryptoDetailPageView from "@/features/utils/stock-tools/crypto-explorer/components/analyst/CryptoDetailPageView";

const VALID_SYMBOL = /^[A-Z0-9]{1,15}$/;

const loadCryptoDetail = cache((clean: string) =>
	VALID_SYMBOL.test(clean)
		? inspectSingleCryptoSymbol(clean, false).catch(() => null)
		: Promise.resolve(null),
);

export async function generateMetadata({
	params,
}: {
	params: Promise<{ symbol: string }>;
}): Promise<Metadata> {
	const { symbol } = await params;
	const clean = normalizeCryptoSymbol(symbol);
	const detail = await loadCryptoDetail(clean);
	return createMetadata({
		title: `${clean || "Crypto"} Spot Swing Analysis`,
		description: `1x Spot swing verdict, 365-day structure, ALT/BTC relative strength, spot taker CVD, and perpetual funding check for ${clean || "spot USDT assets"}.`,
		path: `/utils/crypto-explorer/${encodeURIComponent(clean)}`,
		noIndex: !detail,
	});
}

export default async function CryptoSymbolDetailPage({
	params,
}: {
	params: Promise<{ symbol: string }>;
}) {
	const { symbol } = await params;
	const clean = normalizeCryptoSymbol(symbol);

	const [initialDetail, initialScan] = await Promise.all([
		loadCryptoDetail(clean),
		redis
			.get<CryptoScanResponse | string>("crypto:research:scan:v1")
			.then((cached) => {
				if (!cached) return null;
				const parsed: CryptoScanResponse =
					typeof cached === "string" ? JSON.parse(cached) : cached;
				return parsed && Array.isArray(parsed.assets) ? parsed : null;
			})
			.catch(() => null),
	]);

	const jsonLd = initialDetail
		? {
				"@context": "https://schema.org",
				"@graph": [
					{
						"@type": "WebPage",
						name: `${clean} Spot Swing Analysis`,
						description: `1x Spot swing analysis for ${initialDetail.asset.name} (${clean}USDT).`,
						url: `${SITE.url}/utils/crypto-explorer/${encodeURIComponent(clean)}`,
						dateModified: initialDetail.research.retrievedAt,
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
								name: "Crypto Swing Explorer",
								item: `${SITE.url}/utils/crypto-explorer`,
							},
							{
								"@type": "ListItem",
								position: 3,
								name: clean,
								item: `${SITE.url}/utils/crypto-explorer/${encodeURIComponent(clean)}`,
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
			<CryptoDetailPageView
				symbol={clean}
				initialDetail={initialDetail}
				initialScan={initialScan}
			/>
		</>
	);
}
