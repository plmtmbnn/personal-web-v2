import type { Metadata } from "next";
import { Suspense } from "react";
import { SITE } from "@/lib/shared/constants";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import TravelView, { TravelSkeleton } from "@/features/travel/components/View";

export const metadata: Metadata = createMetadata({
	title: "Travel Journeys",
	description:
		"Field dispatches and interactive two-sided airmail postcards from completed journeys across Indonesia and Southeast Asia.",
	path: "/adventures/travel",
	keywords: [
		"Travel Journeys",
		"Travel Photography",
		"Southeast Asia Travel",
		"Digital Postcards",
		"Field Dispatches",
	],
});

const travelJsonLd = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "WebPage",
			"@id": `${SITE.url}/adventures/travel#webpage`,
			url: `${SITE.url}/adventures/travel`,
			name: "Travel Journeys",
			description:
				"Field dispatches and interactive two-sided airmail postcards from completed journeys across Indonesia and Southeast Asia.",
			isPartOf: { "@id": SITE.url },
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
					name: "Adventures",
					item: `${SITE.url}/adventures`,
				},
				{
					"@type": "ListItem",
					position: 3,
					name: "Travel Journeys",
					item: `${SITE.url}/adventures/travel`,
				},
			],
		},
	],
};

export default function TravelPage() {
	return (
		<>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(travelJsonLd) }}
			/>
			<Suspense fallback={<TravelSkeleton />}>
				<TravelView />
			</Suspense>
		</>
	);
}
