import type { MetadataRoute } from "next";
import { SITE } from "@/lib/shared/constants";
import { getBlogsStatic } from "@/features/blog/data";

function toValidDate(dateStr?: string): Date {
	if (!dateStr) return new Date();
	const d = new Date(dateStr);
	return Number.isNaN(d.getTime()) ? new Date() : d;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const blogs = (await getBlogsStatic()).filter((post) => !post.is_private);
	const blogEntries: MetadataRoute.Sitemap = blogs.map((post) => ({
		url: `${SITE.url}/blog/${post.slug}`,
		lastModified: toValidDate(post.date),
		changeFrequency: "weekly",
		priority: 0.85,
	}));
	const latestBlogDate = blogs.length
		? blogs
				.map((post) => toValidDate(post.date))
				.sort((a, b) => b.getTime() - a.getTime())[0]
		: undefined;

	const publicUtilPaths = [
		"/utils/case-converter",
		"/utils/code-to-image",
		"/utils/cron-builder",
		"/utils/csv-to-json",
		"/utils/device-inspector",
		"/utils/diff-viewer",
		"/utils/file-renamer",
		"/utils/football-formation",
		"/utils/hash-password-generator",
		"/utils/image-converter",
		"/utils/json-converter-advanced",
		"/utils/json-formatter",
		"/utils/json-to-csv",
		"/utils/jwt-inspector",
		"/utils/qr-code-generator",
		"/utils/rebuild-rulebook",
		"/utils/social-canvas",
		"/utils/spinner-wheel",
		"/utils/sql-formatter",
		"/utils/stock-crypto-calculator",
		"/utils/text-compare",
		"/utils/timer",
		"/utils/url-inspector",
	];

	return [
		{
			url: SITE.url,
			lastModified: new Date("2026-12-26"),
			changeFrequency: "monthly",
			priority: 1,
		},
		{
			url: `${SITE.url}/work-experience`,
			lastModified: new Date("2026-12-26"),
			changeFrequency: "monthly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/portfolio`,
			lastModified: new Date("2026-12-26"),
			changeFrequency: "monthly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/adventures`,
			changeFrequency: "weekly",
			priority: 0.7,
		},
		{
			url: `${SITE.url}/adventures/running`,
			changeFrequency: "weekly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/adventures/travel`,
			changeFrequency: "weekly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/blog`,
			...(latestBlogDate && { lastModified: latestBlogDate }),
			changeFrequency: "weekly",
			priority: 0.9,
		},
		...blogEntries,
		{
			url: `${SITE.url}/liverpool`,
			changeFrequency: "daily",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/insights`,
			changeFrequency: "weekly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/investment`,
			changeFrequency: "daily",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/utils`,
			changeFrequency: "weekly",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/utils/stock-explorer`,
			changeFrequency: "daily",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/utils/crypto-explorer`,
			changeFrequency: "daily",
			priority: 0.8,
		},
		...publicUtilPaths.map((path) => ({
			url: `${SITE.url}${path}`,
			changeFrequency: "monthly" as const,
			priority: 0.6,
		})),
		{
			url: `${SITE.url}/contact`,
			changeFrequency: "yearly",
			priority: 0.5,
		},
	];
}
