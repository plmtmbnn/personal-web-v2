import { Suspense } from "react";
import { getBlogsStatic } from "@/features/blog/data";
import BlogView from "@/features/blog/components/BlogView";
import BlogListLoading from "./loading";
import { createMetadata, serializeJsonLd } from "@/lib/shared/metadata";
import { SITE } from "@/lib/shared/constants";
import type { Metadata } from "next";

export const revalidate = 3600;

export const metadata: Metadata = createMetadata({
	title: "Engineering Insights",
	description:
		"High-fidelity insights on fintech architecture, distributed systems, and modern engineering culture.",
	path: "/blog",
	keywords: [
		"Engineering Blog",
		"Fintech Insights",
		"Software Architecture",
		"Jakarta Tech",
		"Distributed Systems",
	],
});

export default async function BlogPage() {
	const allBlogs = await getBlogsStatic();
	const blogSchema = {
		"@context": "https://schema.org",
		"@type": "Blog",
		name: "Engineering Insights",
		description:
			"Thoughts, architectural patterns, and production battle stories on distributed systems, fintech infrastructure, and building resilient software.",
		url: `${SITE.url}/blog`,
		author: {
			"@type": "Person",
			name: SITE.author,
			url: SITE.url,
		},
	};

	return (
		<>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: serializeJsonLd(blogSchema) }}
			/>
			<main className="min-h-screen bg-slate-50/80 bg-dot-pattern relative overflow-x-hidden pb-32 sm:pb-36 pt-20 sm:pt-24">
				<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
					<Suspense fallback={<BlogListLoading />}>
						<BlogView allBlogs={allBlogs} />
					</Suspense>
				</div>
			</main>
		</>
	);
}
