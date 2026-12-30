import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Varela_Round, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import FloatingNavDock from "@/features/shared/components/FloatingNavDock";
import NavigationLoader from "@/features/shared/components/NavigationLoader";
import CommandPaletteWrapper from "@/features/shared/components/CommandPaletteWrapper";
import AuthProvider from "@/features/auth/components/AuthProvider";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { PERSON_SCHEMA, WEBSITE_SCHEMA } from "@/lib/shared/constants";

export const metadata: Metadata = createMetadata();

export const viewport: Viewport = {
	themeColor: "#eceef2",
	width: "device-width",
	initialScale: 1,
};

// Primary font - Varela Round
const varela = Varela_Round({
	weight: "400",
	subsets: ["latin"],
	variable: "--font-varela",
	display: "swap",
});

// Monospace font for code snippets
const jetbrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	variable: "--font-mono",
	display: "swap",
});

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
			<head>
				<script
					id="schema-org"
					type="application/ld+json"
					dangerouslySetInnerHTML={{
						__html: serializeJsonLd({
							"@context": "https://schema.org",
							"@graph": [
								{
									"@type": PERSON_SCHEMA["@type"],
									"@id": PERSON_SCHEMA["@id"],
									name: PERSON_SCHEMA.name,
									url: PERSON_SCHEMA.url,
									email: PERSON_SCHEMA.email,
									jobTitle: PERSON_SCHEMA.jobTitle,
									description: PERSON_SCHEMA.description,
									address: PERSON_SCHEMA.address,
									sameAs: PERSON_SCHEMA.sameAs,
									knowsAbout: PERSON_SCHEMA.knowsAbout,
								},
								{
									"@type": WEBSITE_SCHEMA["@type"],
									"@id": WEBSITE_SCHEMA["@id"],
									url: WEBSITE_SCHEMA.url,
									name: WEBSITE_SCHEMA.name,
									description: WEBSITE_SCHEMA.description,
									inLanguage: WEBSITE_SCHEMA.inLanguage,
									author: WEBSITE_SCHEMA.author,
								},
							],
						}),
					}}
				/>
			</head>
			<body
				className={`${varela.variable} ${jetbrainsMono.variable} antialiased min-h-screen bg-slate-50/80 text-slate-900`}
				suppressHydrationWarning
			>
				<AuthProvider>
					<Suspense fallback={null}>
						<NavigationLoader />
					</Suspense>
					<div className="min-h-screen pb-28 sm:pb-32">{children}</div>
					<CommandPaletteWrapper />
					<FloatingNavDock />
					<SpeedInsights />
				</AuthProvider>
			</body>
		</html>
	);
}
