import Link from "next/link";
import { getBlogsAdmin, getBlogStats } from "@/features/blog/actions";
import { Plus, ChevronRight, ArrowUpRight } from "lucide-react";
import AdminBlogList from "@/features/blog/components/AdminBlogList";
import { requireAuth } from "@/features/auth/server";
import { Suspense } from "react";
import type { Metadata } from "next";
import { createMetadata } from "@/lib/shared/metadata";
import ErrorStateFallback from "./ErrorFallback";

export const metadata: Metadata = createMetadata({
	title: "Blog Management",
	description: "Manage, create, and refine entries in the knowledge base.",
	path: "/admin/blog",
	noIndex: true,
});

export const dynamic = "force-dynamic";

interface AdminBlogPageProps {
	searchParams: Promise<{
		page?: string;
		search?: string;
		status?: string;
		sort?: string;
		headline?: string;
		category?: string;
		pageSize?: string;
	}>;
}

export default async function AdminBlogPage({
	searchParams,
}: AdminBlogPageProps) {
	await requireAuth({ requireAdmin: true, redirectTo: "/admin/blog" });

	return (
		<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pt-20 sm:pt-24 pb-32 sm:pb-36">
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
				{/* Top Floating Header Card */}
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs">
					<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
						<div className="space-y-2">
							<nav
								aria-label="Breadcrumb"
								className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"
							>
								<Link
									href="/admin"
									className="inline-flex items-center min-h-11 px-1 -ml-1 !text-slate-600 hover:!text-slate-900 transition-colors !no-underline"
								>
									Admin Dashboard
								</Link>
								<ChevronRight
									className="w-3.5 h-3.5 text-slate-500"
									aria-hidden="true"
								/>
								<span className="text-slate-900 font-bold">Manage Blog</span>
							</nav>
							<h1 className="text-2xl! sm:text-3xl! font-bold text-slate-900 tracking-tight">
								Blog Articles
							</h1>
							<p className="text-sm text-slate-600 max-w-xl leading-relaxed">
								Manage, draft, and publish engineering essays and architecture
								articles.
							</p>
						</div>

						<div className="flex flex-wrap items-center gap-2.5 sm:gap-3 self-start sm:self-center">
							<Link
								href="/blog"
								target="_blank"
								className="inline-flex items-center gap-2 min-h-11 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 hover:text-slate-950 font-semibold text-xs uppercase tracking-wider rounded-xl shadow-2xs transition-[background-color,color] active:scale-95 cursor-pointer !no-underline group"
								title="Open public blog reader in new tab"
							>
								<span>View Public Blog</span>
								<ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-800 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
							</Link>

							<Link
								href="/admin/blog/editor"
								className="inline-flex items-center gap-2 min-h-11 px-4 sm:px-5 py-2.5 bg-slate-900 hover:bg-slate-800 !text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-xs transition-[background-color] active:scale-95 cursor-pointer !no-underline group"
							>
								<Plus className="w-4 h-4 text-white stroke-[2.5] group-hover:rotate-90 transition-transform duration-200" />
								<span className="!text-white">Create New Post</span>
							</Link>
						</div>
					</div>
				</div>

				<Suspense fallback={<BlogListSkeleton />}>
					<BlogListDataLoader searchParams={searchParams} />
				</Suspense>
			</div>
		</main>
	);
}

async function BlogListDataLoader({
	searchParams,
}: {
	searchParams: Promise<{
		page?: string;
		search?: string;
		status?: string;
		sort?: string;
		headline?: string;
		category?: string;
		pageSize?: string;
	}>;
}) {
	try {
		const params = await searchParams;
		const currentPage = Math.max(
			1,
			Number.parseInt(params.page || "1", 10) || 1,
		);
		const currentSearch = params.search || "";
		const currentStatus =
			params.status === "published" || params.status === "draft"
				? params.status
				: "all";
		const currentSort = params.sort === "oldest" ? "oldest" : "newest";
		const currentHeadline = params.headline === "true";
		const currentCategory = params.category || "all";
		const parsedPageSize = Number.parseInt(params.pageSize || "5", 10);
		const currentPageSize = [5, 10, 25].includes(parsedPageSize)
			? parsedPageSize
			: 5;

		const [{ blogs, totalCount }, blogStats] = await Promise.all([
			getBlogsAdmin({
				page: currentPage,
				search: currentSearch,
				status: currentStatus,
				sort: currentSort,
				is_headline: currentHeadline || undefined,
				category: currentCategory !== "all" ? currentCategory : undefined,
				limit: currentPageSize,
			}),
			getBlogStats(),
		]);

		return (
			<AdminBlogList
				initialBlogs={blogs}
				totalCount={totalCount}
				currentPage={currentPage}
				currentSearch={currentSearch}
				currentStatus={currentStatus}
				currentSort={currentSort}
				currentHeadline={currentHeadline}
				currentCategory={currentCategory}
				currentPageSize={currentPageSize}
				blogStats={blogStats}
			/>
		);
	} catch (error) {
		console.error("Failed to load admin blog list:", error);
		return <ErrorStateFallback />;
	}
}

function BlogListSkeleton() {
	return (
		<div className="flex flex-col bg-white border border-slate-200/80 rounded-3xl shadow-xs overflow-hidden animate-pulse">
			{/* Stats Bar Skeleton */}
			<div className="px-6 py-4 border-b border-slate-100 bg-slate-50/80">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-4">
						{[1, 2, 3, 4].map((i) => (
							<div key={i} className="h-7 w-20 bg-slate-200 rounded-xl" />
						))}
					</div>
					<div className="h-8 w-28 bg-slate-200 rounded-xl" />
				</div>
			</div>

			{/* Filter Bar Skeleton */}
			<div className="p-6 border-b border-slate-100 bg-slate-50/50 space-y-4">
				<div className="flex flex-col sm:flex-row items-center gap-4">
					<div className="h-10 bg-slate-200 rounded-xl flex-1 w-full" />
					<div className="h-10 w-32 bg-slate-200 rounded-xl" />
				</div>
				<div className="flex items-center gap-2">
					<div className="h-4 w-14 bg-slate-200 rounded" />
					{[1, 2, 3, 4, 5].map((i) => (
						<div key={i} className="h-7 w-16 bg-slate-200 rounded-xl" />
					))}
				</div>
			</div>

			{/* Table Skeleton */}
			<div className="overflow-x-auto">
				<table className="w-full text-left min-w-[1060px]">
					<thead className="bg-slate-50/80 border-b border-slate-100">
						<tr>
							<th className="px-5 py-4 w-12">
								<div className="h-4 w-4 bg-slate-200 rounded" />
							</th>
							<th className="px-4 py-4 w-16">
								<div className="h-4 w-6 bg-slate-200 rounded mx-auto" />
							</th>
							<th className="px-6 py-4">
								<div className="h-4 w-32 bg-slate-200 rounded" />
							</th>
							<th className="px-6 py-4">
								<div className="h-4 w-20 bg-slate-200 rounded" />
							</th>
							<th className="px-6 py-4 text-center">
								<div className="h-4 w-16 bg-slate-200 rounded mx-auto" />
							</th>
							<th className="px-6 py-4 text-center">
								<div className="h-4 w-16 bg-slate-200 rounded mx-auto" />
							</th>
							<th className="px-6 py-4 text-center">
								<div className="h-4 w-16 bg-slate-200 rounded mx-auto" />
							</th>
							<th className="px-6 py-4">
								<div className="h-4 w-24 bg-slate-200 rounded" />
							</th>
							<th className="px-6 py-4 text-right">
								<div className="h-4 w-16 bg-slate-200 rounded ml-auto" />
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{[1, 2, 3, 4, 5].map((row) => (
							<tr key={row}>
								<td className="px-5 py-5">
									<div className="h-4 w-4 bg-slate-200 rounded" />
								</td>
								<td className="px-4 py-5">
									<div className="h-4 w-4 bg-slate-200 rounded mx-auto" />
								</td>
								<td className="px-6 py-5">
									<div className="flex items-center gap-4">
										<div className="w-12 h-12 rounded-xl bg-slate-200" />
										<div className="space-y-2">
											<div className="h-4 w-48 bg-slate-200 rounded" />
											<div className="h-3 w-32 bg-slate-200 rounded" />
										</div>
									</div>
								</td>
								<td className="px-6 py-5">
									<div className="h-6 w-20 bg-slate-200 rounded-full" />
								</td>
								<td className="px-6 py-5">
									<div className="h-6 w-12 bg-slate-200 rounded-full mx-auto" />
								</td>
								<td className="px-6 py-5">
									<div className="h-6 w-12 bg-slate-200 rounded-full mx-auto" />
								</td>
								<td className="px-6 py-5">
									<div className="h-6 w-16 bg-slate-200 rounded-full mx-auto" />
								</td>
								<td className="px-6 py-5">
									<div className="space-y-1">
										<div className="h-3.5 w-24 bg-slate-200 rounded" />
										<div className="h-3 w-16 bg-slate-200 rounded" />
									</div>
								</td>
								<td className="px-6 py-5">
									<div className="h-8 w-24 bg-slate-200 rounded-lg ml-auto" />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}
