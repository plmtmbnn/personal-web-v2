import type { MetadataRoute } from "next";
import { SITE } from "@/lib/shared/constants";
import { getBlogsStatic } from "@/features/blog/data";

function toValidDate(dateStr?: string): Date {
	if (!dateStr) return new Date();
	const d = new Date(dateStr);
	return Number.isNaN(d.getTime()) ? new Date() : d;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const blogs = await getBlogsStatic();
	const blogEntries: MetadataRoute.Sitemap = blogs
		.filter((post) => !post.is_private)
		.map((post) => ({
			url: `${SITE.url}/blog/${post.slug}`,
			lastModified: toValidDate(post.date),
			changeFrequency: "weekly",
			priority: 0.85,
		}));

	return [
		{
			url: `${SITE.url}/`,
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
			lastModified: new Date(),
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
			lastModified: new Date(),
			changeFrequency: "weekly",
			priority: 0.9,
		},
		...blogEntries,
		{
			url: `${SITE.url}/liverpool`,
			lastModified: new Date(),
			changeFrequency: "daily",
			priority: 0.8,
		},
		{
			url: `${SITE.url}/insights`,
			lastModified: new Date(),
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
			lastModified: new Date(),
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
		{
			url: `${SITE.url}/contact`,
			lastModified: new Date(),
			changeFrequency: "yearly",
			priority: 0.5,
		},
	];
}
