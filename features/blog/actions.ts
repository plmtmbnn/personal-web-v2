"use server";

import { createClient } from "@/lib/core/supabase-server";
import { revalidatePath } from "next/cache";
import type { Blog } from "@/features/blog/data";
import { checkAdmin } from "@/features/auth/actions";
import { z } from "zod";

export type ActionResponse<T = any> = {
	success: boolean;
	message: string;
	data?: T;
	error?: any;
};

import { isSafeImageUrl, sanitizePostgrestSearch } from "@/features/blog/utils";
import { slugify } from "./utils/slugify";

const uuidSchema = z.string().uuid();
const idsSchema = z.array(uuidSchema).min(1).max(100);
const categorySchema = z.string().trim().min(1).max(60);

const blogMetadataSchema = z.strictObject({
	category: categorySchema.optional(),
	published: z.boolean().optional(),
	is_headline: z.boolean().optional(),
	is_private: z.boolean().optional(),
});

const saveBlogSchema = z.object({
	id: uuidSchema.optional(),
	title: z.string().trim().min(1, "Title is required").max(200),
	slug: z.string().trim().max(200).optional(),
	description: z.string().trim().max(500).optional().default(""),
	content: z.string().optional().default(""),
	date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
		.optional()
		.or(z.literal("")),
	published: z.boolean().optional().default(false),
	category: categorySchema.optional().default("General"),
	image_url: z
		.string()
		.trim()
		.max(1000)
		.refine((val) => val === "" || isSafeImageUrl(val), {
			message: "Cover image URL must use https:// or a site-relative path",
		})
		.nullable()
		.optional(),
	is_headline: z.boolean().optional().default(false),
	is_private: z.boolean().optional().default(false),
});

/**
 * Fetch blogs for admin with filtering, sorting, and pagination.
 */
export async function getBlogsAdmin(
	params: {
		search?: string;
		status?: "all" | "published" | "draft";
		is_headline?: boolean;
		category?: string;
		sort?: "newest" | "oldest";
		page?: number;
		limit?: number;
	} = {},
): Promise<{ blogs: Blog[]; totalCount: number }> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) {
		throw new Error("Unauthorized");
	}

	const {
		search = "",
		status = "all",
		is_headline,
		category,
		sort = "newest",
		page = 1,
		limit = 5,
	} = params;

	const safePage = Number.isFinite(page) ? Math.max(1, Math.trunc(page)) : 1;
	const safeLimit = Number.isFinite(limit)
		? Math.min(50, Math.max(1, Math.trunc(limit)))
		: 5;
	const safeSearch = sanitizePostgrestSearch(search);

	const supabase = await createClient();
	let query = supabase.from("blogs").select("*", { count: "exact" });

	if (safeSearch) {
		query = query.or(
			`title.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%`,
		);
	}

	// Filtering by status
	if (status === "published") {
		query = query.eq("published", true);
	} else if (status === "draft") {
		query = query.eq("published", false);
	}

	// Filtering by headline
	if (is_headline !== undefined) {
		query = query.eq("is_headline", is_headline);
	}

	// Filtering by category
	if (category && category !== "all") {
		query = query.eq("category", category);
	}

	// Sorting
	query = query.order("created_at", { ascending: sort === "oldest" });

	// Pagination
	const from = (safePage - 1) * safeLimit;
	const to = from + safeLimit - 1;
	query = query.range(from, to);

	const { data, error, count } = await query;

	if (error) {
		console.error("Error fetching admin blogs:", error);
		throw new Error("Failed to load blog entries");
	}

	return {
		blogs: (data || []) as Blog[],
		totalCount: count || 0,
	};
}

function revalidateBlogPaths(slugs: (string | null | undefined)[]) {
	revalidatePath("/admin");
	revalidatePath("/blog");
	revalidatePath("/admin/blog");
	revalidatePath("/sitemap.xml");
	for (const slug of new Set(slugs.filter((s): s is string => Boolean(s)))) {
		revalidatePath(`/blog/${slug}`);
	}
}

export async function updateBlogMetadata(
	id: string,
	updates: Partial<Blog>,
): Promise<ActionResponse> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) {
		return { success: false, message: "Unauthorized" };
	}

	if (!uuidSchema.safeParse(id).success) {
		return { success: false, message: "Invalid blog ID" };
	}

	const parsed = blogMetadataSchema.safeParse(updates);
	if (!parsed.success || Object.keys(parsed.data).length === 0) {
		return { success: false, message: "Invalid blog metadata" };
	}
	const supabase = await createClient();

	try {
		const { data, error } = await supabase
			.from("blogs")
			.update(parsed.data)
			.eq("id", id)
			.select("slug")
			.single();

		if (error) {
			console.error("Supabase error updating blog metadata:", error);
			return { success: false, message: "Failed to update blog metadata" };
		}

		revalidateBlogPaths([data?.slug]);

		return { success: true, message: "Updated successfully" };
	} catch {
		return { success: false, message: "An error occurred" };
	}
}

/**
 * Toggle the published status of a blog post.
 */
export async function toggleBlogStatus(
	id: string,
	currentStatus: boolean,
): Promise<ActionResponse> {
	return updateBlogMetadata(id, { published: !currentStatus });
}

/**
 * Create or Update a blog post (Upsert).
 */
export async function saveBlog(
	formData: Partial<Blog>,
): Promise<ActionResponse<Blog>> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) {
		return { success: false, message: "Unauthorized" };
	}

	const parsed = saveBlogSchema.safeParse(formData);
	if (!parsed.success) {
		return {
			success: false,
			message: parsed.error.issues[0]?.message || "Invalid blog payload",
		};
	}

	const supabase = await createClient();
	const v = parsed.data;
	const slug = slugify(v.slug || v.title) || `post-${Date.now()}`;

	const blogData = {
		title: v.title,
		slug,
		description: v.description,
		content: v.content,
		date: v.date || new Date().toISOString().split("T")[0],
		published: v.published,
		category: v.category,
		image_url: v.image_url || null,
		is_headline: v.is_headline,
		is_private: v.is_private,
	};

	try {
		let result = null;
		let previousSlug: string | undefined;

		if (v.id) {
			const { data: existing } = await supabase
				.from("blogs")
				.select("slug")
				.eq("id", v.id)
				.single();
			previousSlug = existing?.slug;

			result = await supabase
				.from("blogs")
				.update(blogData)
				.eq("id", v.id)
				.select()
				.single();
		} else {
			result = await supabase
				.from("blogs")
				.insert([blogData])
				.select()
				.single();
		}

		if (result.error) {
			console.error("Supabase error saving blog:", result.error);
			const message =
				result.error.code === "23505"
					? "A blog post with this permalink already exists."
					: "Failed to save blog post.";
			return {
				success: false,
				message,
			};
		}

		revalidateBlogPaths([slug, previousSlug]);

		return {
			success: true,
			message: v.id ? "Blog updated successfully" : "Blog created successfully",
			data: result.data as Blog,
		};
	} catch (error) {
		console.error("Unexpected error saving blog:", error);
		return {
			success: false,
			message: "An unexpected error occurred",
		};
	}
}

export async function deleteBlog(id: string): Promise<ActionResponse> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) {
		return { success: false, message: "Unauthorized" };
	}

	if (!uuidSchema.safeParse(id).success) {
		return { success: false, message: "Invalid blog ID" };
	}

	const supabase = await createClient();

	try {
		const { data, error } = await supabase
			.from("blogs")
			.delete()
			.eq("id", id)
			.select("slug")
			.single();

		if (error) {
			console.error("Supabase error deleting blog:", error);
			return { success: false, message: "Failed to delete blog post" };
		}

		revalidateBlogPaths([data?.slug]);

		return { success: true, message: "Blog deleted successfully" };
	} catch (error) {
		console.error("Unexpected error deleting blog:", error);
		return {
			success: false,
			message: "An unexpected error occurred",
		};
	}
}

/**
 * Get aggregate blog statistics for the admin dashboard stats bar.
 */
export async function getBlogStats(): Promise<{
	total: number;
	published: number;
	draft: number;
	headlines: number;
}> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) {
		return { total: 0, published: 0, draft: 0, headlines: 0 };
	}

	const supabase = await createClient();

	const [totalRes, publishedRes, headlineRes] = await Promise.all([
		supabase.from("blogs").select("*", { count: "exact", head: true }),
		supabase
			.from("blogs")
			.select("*", { count: "exact", head: true })
			.eq("published", true),
		supabase
			.from("blogs")
			.select("*", { count: "exact", head: true })
			.eq("is_headline", true),
	]);

	const total = totalRes.count ?? 0;
	const published = publishedRes.count ?? 0;
	const headlines = headlineRes.count ?? 0;

	return { total, published, draft: total - published, headlines };
}

/**
 * Bulk toggle publish status for a set of blog IDs.
 */
export async function bulkToggleStatus(
	ids: string[],
	publish: boolean,
): Promise<ActionResponse> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) return { success: false, message: "Unauthorized" };

	const parsedIds = idsSchema.safeParse(ids);
	if (!parsedIds.success) {
		return { success: false, message: "Invalid blog selection" };
	}

	const supabase = await createClient();

	try {
		const { data, error } = await supabase
			.from("blogs")
			.update({ published: publish })
			.in("id", parsedIds.data)
			.select("slug");

		if (error) return { success: false, message: "Failed to update posts" };

		revalidateBlogPaths((data || []).map((row) => row.slug));

		return {
			success: true,
			message: `${parsedIds.data.length} post(s) ${publish ? "published" : "unpublished"}.`,
		};
	} catch {
		return { success: false, message: "Unexpected error" };
	}
}

export async function bulkDeleteBlogs(ids: string[]): Promise<ActionResponse> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) return { success: false, message: "Unauthorized" };

	const parsedIds = idsSchema.safeParse(ids);
	if (!parsedIds.success) {
		return { success: false, message: "Invalid blog selection" };
	}

	const supabase = await createClient();

	try {
		const { data, error } = await supabase
			.from("blogs")
			.delete()
			.in("id", parsedIds.data)
			.select("slug");

		if (error) return { success: false, message: "Failed to delete posts" };

		revalidateBlogPaths((data || []).map((row) => row.slug));

		return {
			success: true,
			message: `${parsedIds.data.length} post(s) deleted.`,
		};
	} catch {
		return { success: false, message: "Unexpected error" };
	}
}

export async function bulkUpdateCategory(
	ids: string[],
	category: string,
): Promise<ActionResponse> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) return { success: false, message: "Unauthorized" };

	const parsedIds = idsSchema.safeParse(ids);
	const parsedCategory = categorySchema.safeParse(category);
	if (!parsedIds.success || !parsedCategory.success) {
		return { success: false, message: "Invalid selection or category" };
	}

	const supabase = await createClient();

	try {
		const { data, error } = await supabase
			.from("blogs")
			.update({ category: parsedCategory.data })
			.in("id", parsedIds.data)
			.select("slug");

		if (error)
			return { success: false, message: "Failed to update categories" };

		revalidateBlogPaths((data || []).map((row) => row.slug));

		return {
			success: true,
			message: `${parsedIds.data.length} post(s) moved to "${parsedCategory.data}".`,
		};
	} catch {
		return { success: false, message: "Unexpected error" };
	}
}
