import type { Metadata } from "next";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import StockExplorerView from "@/features/utils/stock-tools/stock-explorer/components/View";

export const metadata: Metadata = createMetadata({
	title: "IDX Swing Scanner",
	description:
		"A shortlist of confirmed IDX stock breakouts with buy ranges, stops, and first targets for the next opening session.",
	path: "/utils/stock-explorer",
	keywords: [
		"IDX",
		"Stock Market",
		"Indonesia Stock Exchange",
		"Swing Trading",
		"Stock Breakouts",
	],
});

export default function StockExplorerPage() {
	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "WebPage",
				name: "IDX Swing Scanner",
				description:
					"A shortlist of confirmed IDX stock breakouts with buy ranges, stops, and first targets for the next opening session.",
				url: `${SITE.url}/utils/stock-explorer`,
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
						name: "IDX Swing Scanner",
						item: `${SITE.url}/utils/stock-explorer`,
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
			<StockExplorerView />
		</>
	);
}
