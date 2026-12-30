import type { Metadata } from "next";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import { readCachedCryptoScan } from "@/services/market-data/crypto-research-store";
import CryptoExplorerView from "@/features/utils/stock-tools/crypto-explorer/components/View";

export const metadata: Metadata = createMetadata({
	title: "Crypto Swing Explorer",
	description:
		"1x Spot Dual-Playbook crypto swing scanner, ALT/BTC relative strength, spot taker CVD, perpetual funding filter, and paper simulator.",
	path: "/utils/crypto-explorer",
	keywords: [
		"Crypto Swing Scanner",
		"1x Spot Crypto",
		"ALT BTC Relative Strength",
		"Spot Taker CVD",
		"Perpetual Funding Filter",
	],
});

export default async function CryptoExplorerPage() {
	const initialScan = await readCachedCryptoScan(true);
	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "WebPage",
				name: "Crypto Swing Explorer",
				description:
					"1x Spot Dual-Playbook crypto swing scanner, ALT/BTC relative strength, spot taker CVD, perpetual funding filter, and paper simulator.",
				url: `${SITE.url}/utils/crypto-explorer`,
				...(initialScan?.asOf ? { dateModified: initialScan.asOf } : {}),
				author: { "@type": "Person", name: SITE.name, url: SITE.url },
			},
			{
				"@type": "BreadcrumbList",
				itemListElement: [
					{ "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
					{
						"@type": "ListItem",
						position: 2,
						name: "Utilities",
						item: `${SITE.url}/utils`,
					},
					{
						"@type": "ListItem",
						position: 3,
						name: "Crypto Swing Explorer",
						item: `${SITE.url}/utils/crypto-explorer`,
					},
				],
			},
		],
	};

	return (
		<>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
			/>
			<CryptoExplorerView initialScan={initialScan} />
		</>
	);
}
