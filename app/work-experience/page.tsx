import type { Metadata } from "next";
import { AUTHOR, EXPERIENCE_YEAR, SITE } from "@/lib/shared/constants";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { EXPERIENCES } from "@/features/work-experience/data";
import WorkExperienceView from "@/features/work-experience/components/View";

export const metadata: Metadata = createMetadata({
	title: "Professional Experience",
	description: `Over ${EXPERIENCE_YEAR} years architecting fintech ecosystems, core lending platforms, and scaling engineering teams in Indonesia.`,
	path: "/work-experience",
	keywords: [
		"Head of Engineering",
		"Chief Technology Officer",
		"Fintech Architecture",
		"Engineering Leadership",
		"Go",
		"TypeScript",
		"React Native",
		"Kubernetes",
		"PostgreSQL",
		"OJK Compliance",
	],
});

export default function WorkExperiencePage() {
	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "ProfilePage",
				url: `${SITE.url}/work-experience`,
				name: "Professional Experience",
				mainEntity: {
					"@type": "Person",
					name: AUTHOR.name,
					url: SITE.url,
					jobTitle: EXPERIENCES[0].positions[0].title,
					alumniOf: {
						"@type": "CollegeOrUniversity",
						name: "Del Institute of Technology",
					},
					worksFor: {
						"@type": "Organization",
						name: EXPERIENCES[0].legalName ?? EXPERIENCES[0].company,
					},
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
						name: "Work Experience",
						item: `${SITE.url}/work-experience`,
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
			<WorkExperienceView />
		</>
	);
}
