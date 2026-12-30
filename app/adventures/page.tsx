import type { Metadata } from "next";
import { SITE } from "@/lib/shared/constants";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import AdventuresView from "@/features/adventures/components/View";

const DESCRIPTION =
	"Strava running logs, marathon and ultra trail records, and travel dispatches across Indonesia and Southeast Asia.";

export const metadata: Metadata = createMetadata({
	title: "Adventures & Journeys",
	description: DESCRIPTION,
	path: "/adventures",
	keywords: [
		"Running logs",
		"Ultra trail Indonesia",
		"Marathon records",
		"Southeast Asia travel",
		"Airmail postcards",
	],
});

const adventuresJsonLd = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "CollectionPage",
			"@id": `${SITE.url}/adventures#webpage`,
			url: `${SITE.url}/adventures`,
			name: "Adventures & Journeys",
			description: DESCRIPTION,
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
			],
		},
	],
};

export default function AdventuresPage() {
	return (
		<>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{
					__html: serializeJsonLd(adventuresJsonLd),
				}}
			/>
			<AdventuresView />
		</>
	);
}
