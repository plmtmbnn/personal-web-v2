import type { Metadata } from "next";
import { Suspense } from "react";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import InvestmentCompassView from "@/features/investment/components/View";
import { getCachedInvestmentCompass } from "@/features/investment/actions";
import MacroResearchPanel, {
	MacroResearchLoading,
} from "@/features/investment/components/MacroResearchPanel";
import type { InvestmentCompassData } from "@/features/investment/types";

export const revalidate = 900;

const CORE_HISTORY_KEEP = new Set([
	"^JKSE",
	"IDR=X",
	"DX-Y.NYB",
	"ETH-USD",
	"EIDO",
	"^GSPC",
]);

// Trim raw arrays before RSC serialization while keeping enough points for client SMAs and Sandbox.
function compactInitialData(
	data: InvestmentCompassData,
): InvestmentCompassData {
	const history = data.markets.history
		? Object.fromEntries(
				Object.entries(data.markets.history).map(([symbol, series]) => {
					if (!series) return [symbol, null];
					const limit =
						symbol === "BTC-USD"
							? 1450
							: CORE_HISTORY_KEEP.has(symbol)
								? 260
								: 65;
					const points = series.points.slice(-limit);
					return [symbol, { ...series, points }];
				}),
			)
		: undefined;
	const macro = Object.fromEntries(
		Object.entries(data.markets.macro).map(([id, series]) => [
			id,
			{ ...series, data: series.data.slice(-45) },
		]),
	);
	return {
		...data,
		markets: {
			...data.markets,
			history,
			macro,
		},
	};
}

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
				initialData={compactInitialData(initialData)}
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
