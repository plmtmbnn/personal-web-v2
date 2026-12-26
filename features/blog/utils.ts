/**
 * Shared blog utilities: canonical source of truth for styles,
 * image helpers, and content processing. Prevents duplication
 * between page.tsx and AdminBlogList.tsx.
 */

export const CATEGORIES = [
	"Tech",
	"Running",
	"Finance",
	"Investment",
	"General",
] as const;

export const CATEGORY_STYLES: Record<string, string> = {
	Finance: "bg-emerald-50 text-emerald-700 border-emerald-100",
	Investment: "bg-emerald-50 text-emerald-700 border-emerald-100",
	Tech: "bg-blue-50 text-blue-700 border-blue-100",
	Running: "bg-rose-50 text-rose-700 border-rose-100",
	General: "bg-slate-50 text-slate-700 border-slate-100",
};

export const getCategoryStyles = (category: string): string =>
	CATEGORY_STYLES[category] ?? "bg-slate-50 text-slate-700 border-slate-100";

/**
 * Calculates estimated reading time by stripping Markdown syntax
 * before counting words, preventing inflated estimates from tokens
 * like **, ##, [](), etc.
 */
export const getReadTime = (content: string): string => {
	const plainText = (content || "")
		.replace(/```[\s\S]*?```/g, "") // remove code blocks entirely
		.replace(/`[^`]*`/g, "") // remove inline code
		.replace(/!\[.*?\]\(.*?\)/g, "") // remove images
		.replace(/\[.*?\]\(.*?\)/g, "$1") // keep link text
		.replace(/^#{1,6}\s+/gm, "") // remove heading markers
		.replace(/[*_~>|\\]/g, "") // remove formatting chars
		.replace(/\s+/g, " ")
		.trim();

	const words = plainText.split(/\s+/).filter(Boolean).length;
	const minutes = Math.max(1, Math.ceil(words / 200));
	return `${minutes} MIN READ`;
};

/**
 * Returns the word count of the post content (Markdown-stripped).
 */
export const getWordCount = (content: string): number => {
	const plainText = (content || "")
		.replace(/```[\s\S]*?```/g, "")
		.replace(/`[^`]*`/g, "")
		.replace(/!\[.*?\]\(.*?\)/g, "")
		.replace(/\[.*?\]\(.*?\)/g, "$1")
		.replace(/^#{1,6}\s+/gm, "")
		.replace(/[*_~>|\\]/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return plainText.split(/\s+/).filter(Boolean).length;
};

/**
 * Clean Unsplash placeholder URLs (no double query strings).
 */
export const PLACEHOLDERS = [
	"https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1400&q=80&auto=format&fit=crop",
	"https://images.unsplash.com/photo-1512455011254-e2db8db4ef22?w=1400&q=80&auto=format&fit=crop",
	"https://images.unsplash.com/photo-1522199755839-a2bacb67c546?w=1400&q=80&auto=format&fit=crop",
	"https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=1400&q=80&auto=format&fit=crop",
];

export const getBlogImage = (imageUrl: string | null, seed: string): string => {
	if (imageUrl && imageUrl.trim() !== "") return imageUrl;
	const charSum = seed
		.split("")
		.reduce((acc, char) => acc + char.charCodeAt(0), 0);
	return PLACEHOLDERS[charSum % PLACEHOLDERS.length];
};

const CONFIGURED_IMAGE_HOSTS = [
	"unsplash.com",
	"cloudinary.com",
	"pexels.com",
	"githubusercontent.com",
	"googleusercontent.com",
	"ibb.co",
	"pbrd.co",
	"idx.co.id",
	"liverpoolfc.com",
	"thesportsdb.com",
	"pinimg.com",
];

export function isConfiguredImageHost(url: string): boolean {
	if (!url || url.startsWith("/")) return true;
	try {
		const { hostname, protocol } = new URL(url);
		if (protocol !== "https:") return false;
		return CONFIGURED_IMAGE_HOSTS.some(
			(domain) => hostname === domain || hostname.endsWith(`.${domain}`),
		);
	} catch {
		return false;
	}
}

export function sanitizePostgrestSearch(raw: string): string {
	return raw
		.replace(/[,()\\]/g, " ")
		.replace(/[%_]/g, "\\$&")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 120);
}

export function isSafeImageUrl(url: string): boolean {
	const trimmed = url.trim();
	if (!trimmed) return false;
	if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
	try {
		return new URL(trimmed).protocol === "https:";
	} catch {
		return false;
	}
}

export function escapeCsvCell(
	value: string | boolean | number | null | undefined,
): string {
	if (value === null || value === undefined) return '""';
	const raw = String(value);
	const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
	return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildBlogCsv(
	blogs: ReadonlyArray<{
		id: string;
		title: string;
		slug: string;
		category: string;
		published: boolean;
		is_headline: boolean;
		is_private?: boolean;
		date: string;
		description?: string | null;
	}>,
): string {
	const headers = [
		"id",
		"title",
		"slug",
		"category",
		"published",
		"is_headline",
		"is_private",
		"date",
		"description",
	];
	const rows = blogs.map((b) =>
		[
			b.id,
			b.title,
			b.slug,
			b.category,
			b.published,
			b.is_headline,
			Boolean(b.is_private),
			b.date,
			b.description ?? "",
		]
			.map(escapeCsvCell)
			.join(","),
	);
	return [headers.join(","), ...rows].join("\n");
}

export function formatBlogDate(
	dateStr: string,
	style: "short" | "long" = "short",
): string {
	if (!dateStr) return "";
	const d = new Date(dateStr);
	if (Number.isNaN(d.getTime())) return dateStr;
	return new Intl.DateTimeFormat("en-US", {
		dateStyle: style === "long" ? "long" : "medium",
		timeZone: "UTC",
	}).format(d);
}

export function filterBlogs<
	T extends { title: string; description: string; category: string },
>(blogs: T[], searchQuery: string, category: string): T[] {
	const query = searchQuery.toLowerCase();
	const cat = category.toLowerCase();
	return blogs.filter((blog) => {
		const matchesSearch =
			!query ||
			blog.title.toLowerCase().includes(query) ||
			blog.description.toLowerCase().includes(query);
		const blogCat = blog.category.toLowerCase();
		const matchesCategory =
			category === "All" ||
			cat === "all" ||
			blogCat === cat ||
			(cat === "finance" && blogCat === "investment");
		return matchesSearch && matchesCategory;
	});
}

export type BlogSortOption =
	"date-desc" | "date-asc" | "read-asc" | "read-desc";

export function sortBlogs<
	T extends {
		is_headline?: boolean;
		publishedAt?: string;
		date?: string;
		wordCount?: number;
		content?: string;
	},
>(blogs: T[], sortBy: BlogSortOption = "date-desc"): T[] {
	return [...blogs].sort((a, b) => {
		if (sortBy === "date-desc") {
			if (a.is_headline && !b.is_headline) return -1;
			if (!a.is_headline && b.is_headline) return 1;
			const dateA = new Date(a.publishedAt || a.date || 0).getTime();
			const dateB = new Date(b.publishedAt || b.date || 0).getTime();
			return dateB - dateA;
		}
		if (sortBy === "date-asc") {
			const dateA = new Date(a.publishedAt || a.date || 0).getTime();
			const dateB = new Date(b.publishedAt || b.date || 0).getTime();
			return dateA - dateB;
		}
		const wordsA = a.wordCount ?? getWordCount(a.content || "");
		const wordsB = b.wordCount ?? getWordCount(b.content || "");
		return sortBy === "read-asc" ? wordsA - wordsB : wordsB - wordsA;
	});
}
