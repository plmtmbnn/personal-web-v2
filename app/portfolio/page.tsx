import type { Metadata } from "next";
import { AUTHOR, SITE } from "@/lib/shared/constants";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { LOS_MODULES, OTHER_PROJECTS } from "@/features/portfolio/data";
import PortfolioView from "@/features/portfolio/components/View";

export const metadata: Metadata = createMetadata({
	title: "Project Portfolio",
	description:
		"Fintech core engines (LOS & LMS), Relipay QRIS payments, SIAPPS, and financial platforms architected across Indonesian engineering teams.",
	path: "/portfolio",
	keywords: [
		"Fintech Portfolio",
		"Loan Origination System",
		"Loan Management System",
		"Relipay",
		"QRIS",
		"SIAPPS",
		"eKYC",
		"InsurTech",
		"React Native",
		"Go",
		"Software Architecture",
	],
});

export default function PortfolioPage() {
	const allItems = [...LOS_MODULES, ...OTHER_PROJECTS];
	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "CollectionPage",
				url: `${SITE.url}/portfolio`,
				name: "Project Portfolio",
				description: metadata.description,
				author: {
					"@type": "Person",
					name: AUTHOR.name,
					url: SITE.url,
				},
				mainEntity: {
					"@type": "ItemList",
					numberOfItems: allItems.length,
					itemListElement: allItems.map((item, idx) => ({
						"@type": "ListItem",
						position: idx + 1,
						name: item.title,
						description: item.desc,
					})),
				},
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
						name: "Portfolio",
						item: `${SITE.url}/portfolio`,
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
			<PortfolioView />
		</>
	);
}
