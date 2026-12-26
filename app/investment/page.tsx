import type { Metadata } from "next";
import { Suspense } from "react";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import InvestmentCompassView from "@/features/investment/components/View";
import { getCachedInvestmentCompass } from "@/features/investment/actions";
import MacroResearchPanel, {
	MacroResearchLoading,
} from "@/features/investment/components/MacroResearchPanel";

export const revalidate = 3600;

export const metadata: Metadata = createMetadata({
	title: "Investment Compass",
	description:
		"Risk-first investment guidelines and operating framework for IHSG and Crypto. Macro regime analysis, permissions matrix, and execution playbooks.",
	path: "/investment",
	keywords: [
		"Investment Compass",
		"IHSG Strategy",
		"Crypto Playbook",
		"Risk Management",
		"Market Regime",
		"Indonesian Equities",
		"Bitcoin",
	],
});

export default async function InvestmentPage() {
	const initialData = await getCachedInvestmentCompass();
	const showMacroResearch = process.env.MACRO_RESEARCH_ENABLED === "1";

	const jsonLd = {
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "WebPage",
				name: "Investment Compass",
				description:
					"Risk-first investment guidelines and operating framework for IHSG and Crypto. Macro regime analysis, permissions matrix, and execution playbooks.",
				url: `${SITE.url}/investment`,
				dateModified: initialData.fetchedAt,
				author: {
					"@type": "Person",
					name: SITE.name,
					url: SITE.url,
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
						name: "Investment Compass",
						item: `${SITE.url}/investment`,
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
			<InvestmentCompassView
				initialData={initialData}
				redactNfci={process.env.VERCEL === "1"}
				macroPanel={
					showMacroResearch ? (
						<Suspense fallback={<MacroResearchLoading />}>
							<MacroResearchPanel />
						</Suspense>
					) : undefined
				}
			/>
		</>
	);
}
