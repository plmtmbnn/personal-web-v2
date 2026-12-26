import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Blog } from "../data";

const mocks = vi.hoisted(() => ({
	admin: vi.fn(),
	client: vi.fn(),
	from: vi.fn(),
	revalidate: vi.fn(),
	push: vi.fn(),
	refresh: vi.fn(),
	searchParams: new URLSearchParams(),
}));

vi.mock("@/features/auth/actions", () => ({ checkAdmin: mocks.admin }));
vi.mock("@/lib/core/supabase-server", () => ({
	createClient: mocks.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
	usePathname: () => "/admin/blog",
	useSearchParams: () => mocks.searchParams,
}));
vi.mock("../components/BlogContent", () => ({
	default: ({ content }: { content: string }) => <div>{content}</div>,
}));

import {
	buildBlogCsv,
	isSafeImageUrl,
	sanitizePostgrestSearch,
} from "../utils";
import { slugify } from "../utils/slugify";
import {
	bulkDeleteBlogs,
	bulkUpdateCategory,
	getBlogsAdmin,
	saveBlog,
} from "../actions";
import AdminBlogList from "../components/AdminBlogList";
import BlogForm from "../components/BlogForm";

const VALID_UUID = "00000000-0000-4000-8000-000000000001";

function createQueryChain(resolvedValue: {
	data?: unknown;
	error?: unknown;
	count?: number | null;
}) {
	const chain = Promise.resolve(resolvedValue) as Promise<
		typeof resolvedValue
	> &
		Record<string, any>;
	for (const method of [
		"select",
		"insert",
		"update",
		"delete",
		"eq",
		"in",
		"or",
		"order",
		"range",
		"single",
	]) {
		chain[method] = vi.fn(() => chain);
	}
	return chain;
}

afterEach(() => {
	cleanup();
	localStorage.clear();
});

beforeEach(() => {
	vi.clearAllMocks();
	mocks.admin.mockResolvedValue(true);
});

describe("Admin blog helpers", () => {
	it("sanitizes PostgREST .or() search operators and wildcards", () => {
		expect(sanitizePostgrestSearch("React, (Next) 100%_fast\\test")).toBe(
			"React Next 100\\%\\_fast test",
		);
	});

	it("neutralizes CSV formula cells and quotes all columns", () => {
		const csv = buildBlogCsv([
			{
				id: VALID_UUID,
				title: "=cmd('calc')",
				slug: "safe-slug",
				category: "Tech",
				published: true,
				is_headline: false,
				is_private: true,
				date: "2026-01-01",
				description: '+1+1, "quoted"',
			},
		]);
		const [, row] = csv.split("\n");
		expect(row).toContain(`"'=cmd('calc')"`);
		expect(row).toContain(`"'+1+1, ""quoted"""`);
		expect(row).toContain(`"safe-slug"`);
	});

	it("allows only https URLs or single-slash site paths for cover images", () => {
		expect(isSafeImageUrl("https://images.unsplash.com/photo.jpg")).toBe(true);
		expect(isSafeImageUrl("/blog/cover.png")).toBe(true);
		expect(isSafeImageUrl("http://insecure.example/cover.png")).toBe(false);
		expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
		expect(isSafeImageUrl("//evil.example/a.png")).toBe(false);
	});

	it("trims leading and trailing hyphens in slugify", () => {
		expect(slugify(" --Hello World-- ")).toBe("hello-world");
	});
});

describe("Admin blog server actions", () => {
	it("rejects unauthorized getBlogsAdmin calls before creating client", async () => {
		mocks.admin.mockResolvedValue(false);
		await expect(getBlogsAdmin()).rejects.toThrow("Unauthorized");
		expect(mocks.client).not.toHaveBeenCalled();
	});

	it("clamps pagination, escapes search, and throws on DB failure", async () => {
		const chain = createQueryChain({
			data: null,
			error: { message: "db error" },
			count: null,
		});
		mocks.client.mockResolvedValue({ from: vi.fn(() => chain) });

		await expect(
			getBlogsAdmin({ page: -3, limit: 999, search: "a,b(c)" }),
		).rejects.toThrow("Failed to load blog entries");

		expect(chain.or).toHaveBeenCalledWith(
			"title.ilike.%a b c%,description.ilike.%a b c%",
		);
		expect(chain.range).toHaveBeenCalledWith(0, 49);
	});

	it("normalizes manual slugs in saveBlog and rejects unsafe image URLs", async () => {
		const chain = createQueryChain({
			data: { id: VALID_UUID, slug: "my-custom-slug" },
			error: null,
		});
		mocks.client.mockResolvedValue({ from: vi.fn(() => chain) });

		const badUrlResult = await saveBlog({
			title: "Test",
			image_url: "javascript:alert(1)",
		});
		expect(badUrlResult.success).toBe(false);

		const okResult = await saveBlog({
			title: "Test Post",
			slug: " My Custom Slug!! ",
			description: "Summary",
			content: "Body",
			published: true,
			is_private: true,
			category: "Tech",
		});
		expect(okResult.success).toBe(true);
		expect(chain.insert).toHaveBeenCalledWith([
			expect.objectContaining({
				slug: "my-custom-slug",
				is_private: true,
			}),
		]);
		expect(mocks.revalidate).toHaveBeenCalledWith("/admin");
		expect(mocks.revalidate).toHaveBeenCalledWith("/blog/my-custom-slug");
	});

	it("validates UUIDs and categories in bulk actions", async () => {
		const badBulkDelete = await bulkDeleteBlogs(["not-a-uuid"]);
		expect(badBulkDelete.success).toBe(false);

		const badBulkCategory = await bulkUpdateCategory([VALID_UUID], "   ");
		expect(badBulkCategory.success).toBe(false);

		const chain = createQueryChain({
			data: [{ slug: "post-1" }],
			error: null,
		});
		mocks.client.mockResolvedValue({ from: vi.fn(() => chain) });

		const okBulk = await bulkUpdateCategory([VALID_UUID], "Finance");
		expect(okBulk.success).toBe(true);
	});
});

describe("AdminBlogList and BlogForm UI regressions", () => {
	it("renders 9 columns, colSpan=9 expanded preview, and handles bad dates safely", () => {
		const blogs: Blog[] = [
			{
				id: VALID_UUID,
				title: "Architecture Post",
				slug: "architecture-post",
				description: "Deep dive",
				content: "Body text",
				date: "not-a-real-date",
				published: true,
				category: "Tech",
				image_url: null,
				is_headline: false,
				is_private: true,
			},
		];

		const { container } = render(
			<AdminBlogList
				initialBlogs={blogs}
				totalCount={1}
				currentPage={1}
				currentSearch=""
				currentStatus="all"
				currentSort="newest"
				currentHeadline={false}
				currentCategory="all"
				currentPageSize={5}
				blogStats={{ total: 1, published: 1, draft: 0, headlines: 0 }}
			/>,
		);

		const headers = container.querySelectorAll("thead th");
		expect(headers).toHaveLength(9);

		const previewButtons = screen.getAllByRole("button", {
			name: 'Preview "Architecture Post"',
		});
		fireEvent.click(previewButtons[0]);

		const expandedCell = container.querySelector("td[colspan]");
		expect(expandedCell?.getAttribute("colspan")).toBe("9");
	});

	it("restores is_private when recovering an unsaved draft in BlogForm", () => {
		localStorage.setItem(
			"blog_editor_draft_new",
			JSON.stringify({
				title: "Secret Draft",
				slug: "secret-draft",
				description: "Private notes",
				content: "# Secret",
				category: "Tech",
				image_url: "",
				date: "2026-01-01",
				published: false,
				is_headline: false,
				is_private: true,
				savedAt: "2026-01-01T10:00:00.000Z",
			}),
		);

		render(<BlogForm initialData={null} />);

		fireEvent.click(screen.getByRole("button", { name: "Restore Draft" }));

		const pinCheckbox = screen.getByLabelText(
			/PIN Protection/i,
		) as HTMLInputElement;
		expect(pinCheckbox.checked).toBe(true);
	});
});
