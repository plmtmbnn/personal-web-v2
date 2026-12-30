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

	const finalKeywords = keywords?.length
		? keywords.join(", ")
		: path === ""
			? SEO.baseKeywords.join(", ")
			: undefined;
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
		...(finalKeywords && { keywords: finalKeywords }),
		authors: [{ name: author || SITE.author }],
		creator: SITE.author,

		alternates: {
			canonical: url,
			...(path === "" && {
				types: {
					"application/rss+xml": `${SITE.url}/feed.xml`,
				},
			}),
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
		},

		manifest: "/site.webmanifest",

		category: "technology",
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
	noIndex = false,
}: {
	title: string;
	description: string;
	slug: string;
	image?: string;
	publishedTime: string;
	modifiedTime?: string;
	author?: string;
	tags?: string[];
	noIndex?: boolean;
}): Metadata {
	return createMetadata({
		title,
		description,
		path: `/blog/${slug}`,
		image: image || "/lanscape-peoel.png",
		publishedTime,
		modifiedTime,
		author,
		keywords: tags,
		noIndex,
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
	articleSection,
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
	articleSection?: string;
}) {
	const resolvedImage = image
		? image.startsWith("http")
			? image
			: `${SITE.url}${image.startsWith("/") ? image : `/${image}`}`
		: `${SITE.url}/lanscape-peoel.png`;

	return {
		"@context": "https://schema.org",
		"@type": "BlogPosting",
		headline: title,
		description,
		image: resolvedImage,
		datePublished: publishedTime,
		dateModified: modifiedTime || publishedTime,
		inLanguage: "en-US",
		...(articleSection && { articleSection }),
		...(wordCount && { wordCount }),
		...(keywords && keywords.length > 0 && { keywords: keywords.join(", ") }),
		author: {
			"@type": "Person",
			"@id": `${SITE.url}/#person`,
			name: author || SITE.author,
			url: SITE.url,
		},
		publisher: {
			"@type": "Person",
			"@id": `${SITE.url}/#person`,
			name: SITE.name,
			url: SITE.url,
		},
		mainEntityOfPage: {
			"@type": "WebPage",
			"@id": `${SITE.url}/blog/${slug}`,
		},
	};
}
