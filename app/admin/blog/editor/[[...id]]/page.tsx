import BlogForm from "@/features/blog/components/BlogForm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, ChevronRight, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/core/supabase-server";
import { requireAuth } from "@/features/auth/server";
import { createMetadata } from "@/lib/shared/metadata";
import { z } from "zod";
import type { Metadata } from "next";

export const metadata: Metadata = createMetadata({
	title: "Blog Editor",
	description: "Create and refine entries in the knowledge base.",
	path: "/admin/blog/editor",
	noIndex: true,
});

interface EditorPageProps {
	params: Promise<{
		id?: string[];
	}>;
}

export default async function BlogEditorPage({ params }: EditorPageProps) {
	await requireAuth({ requireAdmin: true, redirectTo: "/admin/blog" });

	const resolvedParams = await params;
	const rawId = resolvedParams.id?.[0];
	const id = rawId === "new" ? undefined : rawId;

	let initialData = null;

	if (id) {
		if (!z.string().uuid().safeParse(id).success) {
			notFound();
		}

		const supabase = await createClient();
		const { data: blog, error } = await supabase
			.from("blogs")
			.select("*")
			.eq("id", id)
			.single();

		if (error || !blog) {
			notFound();
		}
		initialData = blog;
	}

	return (
		<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pt-20 sm:pt-24 pb-32 sm:pb-36">
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
				{/* Top Floating Header Card */}
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs mb-6 sm:mb-8">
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
								<Link
									href="/admin/blog"
									className="inline-flex items-center min-h-11 px-1 !text-slate-600 hover:!text-slate-900 transition-colors !no-underline"
								>
									Manage Blog
								</Link>
								<ChevronRight
									className="w-3.5 h-3.5 text-slate-500"
									aria-hidden="true"
								/>
								<span className="text-slate-900 font-bold">
									{initialData ? "Edit" : "New"}
								</span>
							</nav>

							<h1 className="text-2xl! sm:text-3xl! font-bold text-slate-900 tracking-tight">
								{initialData ? "Edit Article" : "New Article"}
							</h1>

							<p className="text-sm text-slate-600 max-w-xl leading-relaxed">
								{initialData
									? "Update content, metadata, tags, and publishing status for this article."
									: "Draft and compose a new engineering article with live markdown preview."}
							</p>
						</div>

						<div className="flex flex-wrap items-center gap-3">
							<Link
								href="/admin/blog"
								className="inline-flex items-center gap-2 min-h-11 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200/80 text-slate-700 font-semibold text-xs uppercase tracking-wider rounded-xl shadow-2xs transition-all active:scale-95 cursor-pointer !no-underline"
							>
								<ArrowLeft className="w-4 h-4 text-slate-600" />
								<span>Back to Blog</span>
							</Link>
							<div className="inline-flex items-center gap-2 min-h-11 px-3.5 py-2 bg-emerald-50 border border-emerald-200/80 text-emerald-700 rounded-xl shadow-2xs">
								<ShieldCheck className="w-4 h-4 text-emerald-600" />
								<span className="text-[11px] font-bold uppercase tracking-wider">
									Admin Verified
								</span>
							</div>
						</div>
					</div>
				</div>

				<BlogForm initialData={initialData} />
			</div>
		</main>
	);
}
