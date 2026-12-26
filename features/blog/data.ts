import { cache } from "react";
import { createClient } from "@/lib/core/supabase-server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { ENV_GLOBAL } from "@/lib/core/env";
import { checkAdmin } from "@/features/auth/actions";
import { getReadTime, getWordCount } from "@/features/blog/utils";

export interface Blog {
	id: string;
	title: string;
	slug: string;
	description: string;
	content: string;
	date: string;
	published: boolean;
	category: string;
	image_url: string | null;
	is_headline: boolean;
	is_private: boolean;
}

export type BlogListItem = Omit<Blog, "content"> & {
	wordCount: number;
	readTime: string;
};

/**
 * Direct Supabase client for build-time (static) fetching where cookies are not available.
 */
const getStaticClient = () =>
	createSupabaseClient(
		ENV_GLOBAL.NEXT_PUBLIC_SUPABASE_URL!,
		ENV_GLOBAL.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
	);

/**
 * Fetch all published blogs for static generation without shipping raw markdown content.
 */
export async function getBlogsStatic(): Promise<BlogListItem[]> {
	const supabase = getStaticClient();
	try {
		const { data, error } = await supabase
			.from("blogs")
			.select(
				"id, title, slug, description, content, date, published, category, image_url, is_headline, is_private",
			)
			.eq("published", true)
			.order("date", { ascending: false });

		if (error) {
			console.error("Supabase error fetching blogs static:", error);
			return [];
		}

		return (data as Blog[]).map(({ content, ...rest }) => ({
			...rest,
			wordCount: getWordCount(content),
			readTime: getReadTime(content),
		}));
	} catch (error) {
		console.error("Unexpected error fetching blogs static:", error);
		return [];
	}
}

/**
 * Fetch a single published blog by slug for static generation.
 * Wrapped in React cache() to deduplicate concurrent calls within
 * the same request (e.g. generateMetadata + page render).
 */
export const getBlogBySlugStatic = cache(
	async (slug: string): Promise<Blog | null> => {
		const supabase = getStaticClient();
		try {
			const { data, error } = await supabase
				.from("blogs")
				.select("*")
				.eq("slug", slug)
				.eq("published", true)
				.single();

			if (error) {
				console.warn(`Blog not found for slug static: ${slug}`, error.message);
				return null;
			}

			return data as Blog;
		} catch (error) {
			console.error(
				`Unexpected error fetching blog by slug static: ${slug}`,
				error,
			);
			return null;
		}
	},
);

/**
 * Fetch a single blog by its unique slug. (Dynamic/Server-Side)
 * Allows admins to fetch draft/unpublished posts for previewing.
 * Wrapped in React cache() to deduplicate concurrent calls within
 * the same request (e.g. generateMetadata + page render).
 */
export const getBlogBySlug = cache(
	async (slug: string): Promise<Blog | null> => {
		const supabase = await createClient();
		const isAdmin = await checkAdmin();
		try {
			let query = supabase.from("blogs").select("*").eq("slug", slug);

			// Public users can only fetch published posts; admins can preview drafts.
			if (!isAdmin) {
				query = query.eq("published", true);
			}

			const { data, error } = await query.single();

			if (error) {
				console.warn(`Blog not found for slug: ${slug}`, error.message);
				return null;
			}

			return data as Blog;
		} catch (error) {
			console.error(`Unexpected error fetching blog by slug: ${slug}`, error);
			return null;
		}
	},
);

/**
 * Fetch related non-private posts from matching category, backfilling with recent posts.
 */
export const getRelatedPostsStatic = cache(
	async (
		currentSlug: string,
		category: string,
		limit = 3,
	): Promise<BlogListItem[]> => {
		const supabase = getStaticClient();
		const selectCols =
			"id, title, slug, description, content, date, published, category, image_url, is_headline, is_private";
		try {
			const { data, error } = await supabase
				.from("blogs")
				.select(selectCols)
				.eq("published", true)
				.eq("is_private", false)
				.eq("category", category)
				.neq("slug", currentSlug)
				.order("date", { ascending: false })
				.limit(limit);

			if (error) {
				console.error("Error fetching related posts static:", error.message);
				return [];
			}

			const matched = (data as Blog[]) || [];
			let combined = matched;

			if (matched.length < limit) {
				const remaining = limit - matched.length;
				const excludedSlugs = [currentSlug, ...matched.map((p) => p.slug)];
				const { data: fallbackData } = await supabase
					.from("blogs")
					.select(selectCols)
					.eq("published", true)
					.eq("is_private", false)
					.not(
						"slug",
						"in",
						`(${excludedSlugs.map((s) => `"${s.replace(/"/g, '\\"')}"`).join(",")})`,
					)
					.order("date", { ascending: false })
					.limit(remaining);

				if (fallbackData) {
					combined = [...matched, ...(fallbackData as Blog[])];
				}
			}

			return combined.map(({ content, ...rest }) => ({
				...rest,
				wordCount: getWordCount(content),
				readTime: getReadTime(content),
			}));
		} catch (error) {
			console.error("Unexpected error fetching related posts static:", error);
			return [];
		}
	},
);
