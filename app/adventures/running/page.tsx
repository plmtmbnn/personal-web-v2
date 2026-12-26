import type { Metadata } from "next";
import { Suspense } from "react";
import { SITE } from "@/lib/shared/constants";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import RunningView, {
	RunningSkeleton,
} from "@/features/adventures/running/components/View";
import { getCachedStravaData } from "@/services/strava/service";

export const revalidate = 300;

export const metadata: Metadata = createMetadata({
	title: "Running Performance",
	description: "Recent Strava runs, running totals, and personal records.",
	path: "/adventures/running",
	keywords: [
		"Marathon Training",
		"Running Metrics",
		"Consistency",
		"Endurance Sports",
		"Intentional Running",
	],
});

const runningJsonLd = {
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "WebPage",
			"@id": `${SITE.url}/adventures/running#webpage`,
			url: `${SITE.url}/adventures/running`,
			name: "Running Performance",
			description: "Recent Strava runs, running totals, and personal records.",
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
					name: "Running Performance",
					item: `${SITE.url}/adventures/running`,
				},
			],
		},
	],
};

export default async function RunningPage() {
	const stravaData = await getCachedStravaData();
	return (
		<>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(runningJsonLd) }}
			/>
			<Suspense fallback={<RunningSkeleton />}>
				<RunningView initialData={stravaData} />
			</Suspense>
		</>
	);
}
