"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
	ArrowUpRight,
	Search,
	X,
	Lock,
	ChevronDown,
	ChevronRight,
	Calendar,
	Clock,
} from "lucide-react";
import type { BlogListItem } from "@/features/blog/data";
import {
	getBlogImage,
	getCategoryStyles,
	formatBlogDate,
	filterBlogs,
	sortBlogs,
	isConfiguredImageHost,
	type BlogSortOption,
} from "@/features/blog/utils";

interface BlogViewProps {
	allBlogs: BlogListItem[];
}

const PAGE_SIZE = 9;
const BASE_CATEGORIES = ["Tech", "Finance", "Running", "General"];

export default function BlogView({ allBlogs }: BlogViewProps) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();

	const initialCategory = searchParams.get("category") || "All";
	const initialQuery = searchParams.get("q") || "";
	const initialSortParam = searchParams.get("sort");
	const initialSort: BlogSortOption =
		initialSortParam === "date-asc" ||
		initialSortParam === "read-asc" ||
		initialSortParam === "read-desc"
			? initialSortParam
			: "date-desc";

	const [searchQuery, setSearchQuery] = useState(initialQuery);
	const [activeCategory, setActiveCategory] = useState(initialCategory);
	const [sortBy, setSortBy] = useState<BlogSortOption>(initialSort);
	const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
	const reduceMotion = useReducedMotion();
	const sentinelRef = useRef<HTMLDivElement | null>(null);

	const categories = useMemo(() => {
		const extra = new Set<string>();
		for (const post of allBlogs) {
			const cat = post.category.trim();
			if (!cat) continue;
			const lower = cat.toLowerCase();
			if (
				lower !== "investment" &&
				!BASE_CATEGORIES.some((b) => b.toLowerCase() === lower)
			) {
				extra.add(cat);
			}
		}
		return ["All", ...BASE_CATEGORIES, ...Array.from(extra).sort()];
	}, [allBlogs]);

	const syncUrl = useCallback(
		(nextQuery: string, nextCategory: string, nextSort: BlogSortOption) => {
			const params = new URLSearchParams();
			if (nextQuery) params.set("q", nextQuery);
			if (nextCategory !== "All") params.set("category", nextCategory);
			if (nextSort !== "date-desc") params.set("sort", nextSort);
			const qs = params.toString();
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
		},
		[pathname, router],
	);

	const hasActiveFilter =
		searchQuery !== "" || activeCategory !== "All" || sortBy !== "date-desc";

	const categoryCounts = useMemo(() => {
		const counts: Record<string, number> = { All: allBlogs.length };
		for (const cat of categories) {
			if (cat === "All") continue;
			counts[cat] = filterBlogs(allBlogs, "", cat).length;
		}
		return counts;
	}, [allBlogs, categories]);

	const totalWords = useMemo(
		() => allBlogs.reduce((acc, b) => acc + b.wordCount, 0),
		[allBlogs],
	);

	const totalWordsFormatted = useMemo(() => {
		if (totalWords >= 1000) {
			return `${(totalWords / 1000).toFixed(0)}k+`;
		}
		return totalWords.toLocaleString("en-US");
	}, [totalWords]);

	const filteredBlogs = useMemo(
		() => filterBlogs(allBlogs, searchQuery, activeCategory),
		[allBlogs, searchQuery, activeCategory],
	);

	const sortedBlogs = useMemo(
		() => sortBlogs(filteredBlogs, sortBy),
		[filteredBlogs, sortBy],
	);

	const displayedBlogs = useMemo(
		() => sortedBlogs.slice(0, visibleCount),
		[sortedBlogs, visibleCount],
	);

	const hasMore = visibleCount < sortedBlogs.length;

	const handleSearchChange = (query: string) => {
		setSearchQuery(query);
		setVisibleCount(PAGE_SIZE);
		syncUrl(query, activeCategory, sortBy);
	};

	const handleCategoryChange = (category: string) => {
		setActiveCategory(category);
		setVisibleCount(PAGE_SIZE);
		syncUrl(searchQuery, category, sortBy);
	};

	const handleSortChange = (nextSort: BlogSortOption) => {
		setSortBy(nextSort);
		setVisibleCount(PAGE_SIZE);
		syncUrl(searchQuery, activeCategory, nextSort);
	};

	const handleResetFilters = () => {
		setSearchQuery("");
		setActiveCategory("All");
		setSortBy("date-desc");
		setVisibleCount(PAGE_SIZE);
		syncUrl("", "All", "date-desc");
	};

	useEffect(() => {
		if (!hasMore) return;

		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0].isIntersecting) {
					setVisibleCount((prev) => prev + PAGE_SIZE);
				}
			},
			{ rootMargin: "250px" },
		);

		const el = sentinelRef.current;
		if (el) observer.observe(el);

		return () => {
			if (el) observer.unobserve(el);
		};
	}, [hasMore]);

	return (
		<div className="space-y-8 sm:space-y-10">
			<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs">
				<nav
					aria-label="Breadcrumb"
					className="flex items-center gap-1.5 mb-4 text-xs font-semibold text-slate-500"
				>
					<Link
						href="/"
						className="hover:text-slate-900 transition-colors !no-underline"
					>
						Home
					</Link>
					<ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
					<Link
						href="/insights"
						className="hover:text-slate-900 transition-colors !no-underline"
					>
						Insights
					</Link>
					<ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
					<span className="text-slate-900 font-bold">Blog</span>
				</nav>

				<div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
					<div className="flex-1 min-w-0">
						<h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
							Engineering Insights
						</h1>
						<p className="text-sm sm:text-base text-slate-500 font-medium mt-2 max-w-xl leading-relaxed">
							Thoughts, architectural patterns, and production battle stories on
							distributed systems, fintech infrastructure, and building
							resilient software.
						</p>
					</div>

					<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 shrink-0">
						<div className="grid grid-cols-3 divide-x divide-slate-100 bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3 sm:bg-transparent sm:border-0 sm:p-0 sm:flex sm:items-center sm:gap-5">
							<div className="text-center px-2 sm:px-0">
								<p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums font-mono">
									{allBlogs.length}
								</p>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">
									Articles
								</p>
							</div>
							<div className="text-center px-2 sm:px-0">
								<p className="text-xl sm:text-2xl font-bold text-indigo-600 tabular-nums font-mono">
									{categories.length - 1}
								</p>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">
									Domains
								</p>
							</div>
							<div className="text-center px-2 sm:px-0">
								<p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums font-mono">
									{totalWordsFormatted}
								</p>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5">
									Words
								</p>
							</div>
						</div>
					</div>
				</div>
			</div>

			<div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-xs space-y-3">
				<div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4">
					<fieldset
						aria-label="Filter articles by category"
						className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0 min-w-0"
					>
						<legend className="sr-only">Filter articles by category</legend>
						{categories.map((category) => {
							const isActive =
								activeCategory.toLowerCase() === category.toLowerCase();
							const count = categoryCounts[category] ?? 0;
							return (
								<button
									key={category}
									type="button"
									aria-pressed={isActive}
									onClick={() => handleCategoryChange(category)}
									className={`min-h-11 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-[background-color,border-color,color,transform] shrink-0 cursor-pointer active:scale-95 touch-manipulation ${
										isActive
											? "bg-slate-900 text-white shadow-xs"
											: "bg-slate-50/80 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/70"
									}`}
								>
									<span>{category}</span>
									<span
										className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
											isActive
												? "bg-slate-800 text-slate-200"
												: "bg-white text-slate-600 border border-slate-200/60"
										}`}
									>
										{count}
									</span>
								</button>
							);
						})}
					</fieldset>

					<div className="flex items-center gap-2 w-full md:w-auto justify-end">
						<div className="relative flex-1 md:w-60 group">
							<Search
								className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-indigo-600 transition-colors pointer-events-none z-10"
								aria-hidden="true"
							/>
							<input
								type="text"
								aria-label="Search articles"
								placeholder="Search articles..."
								value={searchQuery}
								onChange={(e) => handleSearchChange(e.target.value)}
								className="w-full min-h-11 pl-10 pr-11 py-2 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200/80 focus:border-indigo-500 rounded-xl text-base sm:text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition-all shadow-xs"
							/>
							{searchQuery && (
								<button
									type="button"
									onClick={() => handleSearchChange("")}
									className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer z-10 active:scale-90 touch-manipulation"
									aria-label="Clear search"
								>
									<span className="w-5 h-5 flex items-center justify-center rounded-full bg-slate-200/80 hover:bg-slate-300 transition-colors">
										<X className="w-3 h-3" aria-hidden="true" />
									</span>
								</button>
							)}
						</div>

						<div className="relative shrink-0">
							<select
								id="blog-sort-select"
								value={sortBy}
								onChange={(e) =>
									handleSortChange(e.target.value as BlogSortOption)
								}
								aria-label="Sort articles"
								className="min-h-11 appearance-none bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200/80 rounded-xl pl-3.5 pr-8 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-500 transition-all cursor-pointer shadow-xs touch-manipulation"
							>
								<option value="date-desc">Newest First</option>
								<option value="date-asc">Oldest First</option>
								<option value="read-asc">Quickest Read</option>
								<option value="read-desc">Deepest Read</option>
							</select>
							<ChevronDown
								className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
								aria-hidden="true"
							/>
						</div>
					</div>
				</div>

				{hasActiveFilter && (
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
						<span>
							Showing{" "}
							<strong className="text-slate-900">{sortedBlogs.length}</strong>{" "}
							{sortedBlogs.length === 1 ? "article" : "articles"}
							{activeCategory !== "All" && ` in ${activeCategory}`}
							{searchQuery && ` matching "${searchQuery}"`}
						</span>
						<button
							type="button"
							onClick={handleResetFilters}
							className="min-h-11 inline-flex items-center gap-1 px-2 font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer active:scale-95 touch-manipulation"
						>
							<X className="w-3.5 h-3.5" aria-hidden="true" />
							<span>Reset Filters</span>
						</button>
					</div>
				)}
			</div>

			<AnimatePresence mode="wait">
				{sortedBlogs.length === 0 ? (
					<motion.div
						key="no-results"
						initial={reduceMotion ? false : { opacity: 0, y: 15 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -15 }}
						className="flex flex-col items-center justify-center text-center py-16 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-xs max-w-md mx-auto"
					>
						<div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200/70 flex items-center justify-center mb-4 text-slate-700 shadow-2xs">
							<Search className="w-5 h-5" aria-hidden="true" />
						</div>
						<h2 className="text-lg font-bold text-slate-900 tracking-tight mb-1">
							{allBlogs.length === 0 ? "No Articles Yet" : "No Articles Found"}
						</h2>
						<p className="text-slate-500 text-xs font-normal max-w-xs leading-relaxed">
							{allBlogs.length === 0
								? "The journal is currently empty. Check back soon for engineering insights."
								: "We couldn't find any articles matching your search query or selected category filter."}
						</p>
						{hasActiveFilter && (
							<button
								type="button"
								onClick={handleResetFilters}
								className="mt-5 min-h-11 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-xs transition-[background-color] cursor-pointer"
							>
								Clear Filters
							</button>
						)}
					</motion.div>
				) : (
					<motion.div
						key={`${activeCategory}-${searchQuery}-${sortBy}`}
						initial={reduceMotion ? false : { opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.2 }}
						className="space-y-10 sm:space-y-12"
					>
						<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
							{displayedBlogs.map((post, index) => {
								const imageSrc = getBlogImage(post.image_url, post.id);
								return (
									<motion.article
										key={post.slug}
										initial={reduceMotion ? false : { opacity: 0, y: 15 }}
										animate={{ opacity: 1, y: 0 }}
										transition={{
											duration: 0.3,
											delay: (index % PAGE_SIZE) * 0.03,
										}}
										className="flex"
									>
										<Link
											href={`/blog/${post.slug}`}
											className="group flex flex-col justify-between w-full bg-white border border-slate-200/80 hover:border-slate-300 rounded-3xl p-5 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 !no-underline"
										>
											<div>
												<div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 shadow-2xs border border-slate-100 mb-4">
													<Image
														src={imageSrc}
														alt={post.title}
														fill
														fetchPriority={index === 0 ? "high" : undefined}
														loading={index === 0 ? "eager" : "lazy"}
														unoptimized={!isConfiguredImageHost(imageSrc)}
														className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
														sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
													/>

													<div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
														<span
															className={`px-2.5 py-1 backdrop-blur-md text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-xs border ${getCategoryStyles(post.category)}`}
														>
															{post.category}
														</span>
														{post.is_headline && (
															<span className="px-2.5 py-1 bg-slate-900/90 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-xs">
																Featured
															</span>
														)}
													</div>

													{post.is_private && (
														<div className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500/95 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-xs">
															<Lock
																className="w-2.5 h-2.5"
																aria-hidden="true"
															/>
															<span>Protected</span>
														</div>
													)}
												</div>

												<div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold mb-2.5">
													<div className="flex items-center gap-1.5">
														<Calendar
															className="w-3.5 h-3.5 text-slate-400 shrink-0"
															aria-hidden="true"
														/>
														<span className="tabular-nums">
															{formatBlogDate(post.date, "short")}
														</span>
													</div>
													<div className="flex items-center gap-1 font-mono font-bold text-slate-600 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60">
														<Clock
															className="w-3 h-3 text-slate-400 shrink-0"
															aria-hidden="true"
														/>
														<span>{post.readTime}</span>
													</div>
												</div>

												<h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2 leading-snug">
													{post.title}
												</h2>

												<p className="mt-2 text-xs sm:text-sm text-slate-500 font-normal leading-relaxed line-clamp-3">
													{post.description}
												</p>
											</div>

											<div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
												<span className="text-[11px] font-mono text-slate-500 font-medium">
													{post.wordCount.toLocaleString("en-US")} words
												</span>

												<div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 group-hover:bg-slate-900 text-slate-700 group-hover:text-white border border-slate-200/70 group-hover:border-slate-900 text-xs font-bold transition-all shadow-2xs">
													<span>Read Article</span>
													<ArrowUpRight
														className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
														aria-hidden="true"
													/>
												</div>
											</div>
										</Link>
									</motion.article>
								);
							})}
						</div>

						{hasMore && (
							<div className="pt-6 space-y-6 flex flex-col items-center">
								<div ref={sentinelRef} className="h-4 w-full" />

								<button
									type="button"
									onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
									className="min-h-11 px-6 py-2.5 bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-bold rounded-xl shadow-xs transition-[background-color,border-color,color] flex items-center gap-2 cursor-pointer active:scale-95 touch-manipulation"
								>
									<span>
										Load More Articles (
										{sortedBlogs.length - displayedBlogs.length} remaining)
									</span>
								</button>
							</div>
						)}

						{!hasMore && sortedBlogs.length > 0 && (
							<div className="pt-6 flex justify-center">
								<p className="text-xs font-mono font-medium text-slate-500">
									Showing all {sortedBlogs.length} articles
								</p>
							</div>
						)}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
