import type { Metadata } from "next";
import { SITE, SEO } from "./constants";

export function serializeJsonLd(value: unknown): string {
	return JSON.stringify(value).replace(/</g, "\\u003c");
}

type MetadataProps = {
	title?: string;
	description?: string;
	path?: string;
	image?: string;
	noIndex?: boolean;
	keywords?: string[];
	author?: string;
	publishedTime?: string;
	modifiedTime?: string;
	type?: "website" | "article";
};

/**
 * Enhanced Metadata Generator for Next.js 16
 * Optimizes for SEO, OpenGraph, and Twitter previews.
 */
export function createMetadata({
	title,
	description = SITE.description,
	path = "",
	image,
	noIndex = false,
	keywords,
	author,
	publishedTime,
	modifiedTime,
	type = "website",
}: MetadataProps = {}): Metadata {
	const url = `${SITE.url}${path}`;

	// Ensure we have an absolute URL for the image
	const ogImage = image
		? image.startsWith("http")
			? image
			: `${SITE.url}${image}`
		: `${SITE.url}/lanscape-peoel.png`;

	const finalKeywords = [...(keywords || []), ...SEO.baseKeywords].join(", ");
	const pageTitle =
		!title || title === SITE.name
			? SITE.name
			: title.endsWith(` | ${SITE.name}`)
				? title
				: `${title} | ${SITE.name}`;

	return {
		metadataBase: new URL(SITE.url),
		title: title
			? { absolute: pageTitle }
			: { template: SEO.titleTemplate, default: SITE.name },
		description,
		keywords: finalKeywords,
		authors: [{ name: author || SITE.author }],
		creator: SITE.author,

		alternates: {
			canonical: url,
		},

		robots: noIndex
			? {
					index: false,
					follow: false,
				}
			: {
					index: true,
					follow: true,
					googleBot: {
						index: true,
						follow: true,
						"max-video-preview": -1,
						"max-image-preview": "large",
						"max-snippet": -1,
					},
				},

		openGraph: {
			title: pageTitle,
			description,
			url,
			siteName: SITE.name,
			locale: SITE.locale,
			type,
			images: [
				{
					url: ogImage,
					width: 1200,
					height: 630,
					alt: title || SITE.name,
				},
			],
			...(publishedTime && { publishedTime }),
			...(modifiedTime && { modifiedTime }),
		},

		twitter: {
			card: "summary_large_image",
			title: pageTitle,
			description,
			images: [ogImage],
			creator: SEO.twitterHandle,
			site: SEO.twitterHandle,
		},

		icons: {
			icon: "/favicon.ico",
			shortcut: "/favicon-16x16.png",
			apple: "/apple-touch-icon.png",
		},

		manifest: "/site.webmanifest",

		// Additional SEO tags
		category: "technology",
		other: {
			"facebook-domain-verification": "optional-code",
		},
	};
}

/**
 * Specific helper for Blog Posts
 * Uses a dedicated blog OG image as fallback instead of profile photo
 */
export function createBlogMetadata({
	title,
	description,
	slug,
	image,
	publishedTime,
	modifiedTime,
	author,
	tags,
}: {
	title: string;
	description: string;
	slug: string;
	image?: string;
	publishedTime: string;
	modifiedTime?: string;
	author?: string;
	tags?: string[];
}): Metadata {
	return createMetadata({
		title,
		description,
		path: `/blog/${slug}`,
		image: image || "/og-blog-default.jpg", // Blog-specific fallback
		publishedTime,
		modifiedTime,
		author,
		keywords: tags,
		type: "article",
	});
}

/**
 * Generate JSON-LD for Search Engine Rich Snippets
 * Enhanced with word count, keywords, and proper image fallback
 */
export function generateBlogPostJsonLd({
	title,
	description,
	slug,
	image,
	publishedTime,
	modifiedTime,
	author,
	wordCount,
	keywords,
}: {
	title: string;
	description: string;
	slug: string;
	image?: string;
	publishedTime: string;
	modifiedTime?: string;
	author?: string;
	wordCount?: number;
	keywords?: string[];
}) {
	return {
		"@context": "https://schema.org",
		"@type": "BlogPosting",
		headline: title,
		description,
		image: image || `${SITE.url}/og-blog-default.jpg`,
		datePublished: publishedTime,
		dateModified: modifiedTime || publishedTime,
		...(wordCount && { wordCount }),
		...(keywords && keywords.length > 0 && { keywords: keywords.join(", ") }),
		author: {
			"@type": "Person",
			name: author || SITE.author,
			url: SITE.url,
		},
		publisher: {
			"@type": "Organization",
			name: SITE.name,
			logo: {
				"@type": "ImageObject",
				url: `${SITE.url}/profile.jpg`,
			},
		},
		mainEntityOfPage: {
			"@type": "WebPage",
			"@id": `${SITE.url}/blog/${slug}`,
		},
	};
}
