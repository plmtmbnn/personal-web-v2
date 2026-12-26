"use client";

import {
	useState,
	useTransition,
	useEffect,
	useCallback,
	useMemo,
	useRef,
	Fragment,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import type { Blog } from "@/features/blog/data";
import {
	deleteBlog,
	toggleBlogStatus,
	updateBlogMetadata,
	bulkToggleStatus,
	bulkDeleteBlogs,
	bulkUpdateCategory,
} from "@/features/blog/actions";
import {
	Edit,
	Trash2,
	Calendar,
	Search,
	Loader2,
	Eye,
	Inbox,
	ChevronLeft,
	ChevronRight,
	ArrowUpDown,
	Star,
	ImageIcon,
	ChevronDown,
	MoreHorizontal,
	X,
	Download,
	CheckSquare,
	Square,
	FileText,
	Copy,
	Check,
	Lock,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import CustomModal from "@/features/shared/components/CustomModal";
import {
	AdminToastProvider,
	useAdminToast,
} from "@/features/shared/components/AdminToast";
import {
	CATEGORIES,
	buildBlogCsv,
	formatBlogDate,
	getCategoryStyles,
} from "@/features/blog/utils";
import { Skeleton } from "@/features/shared/components/Skeleton";

const PAGE_SIZE_OPTIONS = [5, 10, 25] as const;

function safeRelativeDate(dateStr: string): string {
	if (!dateStr) return "";
	const d = new Date(dateStr);
	if (Number.isNaN(d.getTime())) return dateStr;
	return formatDistanceToNow(d, { addSuffix: true });
}

interface BlogStats {
	total: number;
	published: number;
	draft: number;
	headlines: number;
}

interface AdminBlogListProps {
	initialBlogs: Blog[];
	totalCount: number;
	currentPage: number;
	currentSearch: string;
	currentStatus: "all" | "published" | "draft";
	currentSort: "newest" | "oldest";
	currentHeadline: boolean;
	currentCategory: string;
	currentPageSize: number;
	blogStats: BlogStats;
}

// Category dropdown selector
interface CategoryDropdownProps {
	value: string;
	onChange: (newCategory: string) => void;
	disabled?: boolean;
	isLoading?: boolean;
	size?: "sm" | "md";
}

function CategoryDropdown({
	value,
	onChange,
	disabled = false,
	isLoading = false,
	size = "sm",
}: CategoryDropdownProps) {
	const [isOpen, setIsOpen] = useState(false);
	const dropdownRef = useRef<HTMLDivElement>(null);
	const reduceMotion = useReducedMotion();

	useEffect(() => {
		if (!isOpen) return;
		const handleClickOutside = (e: MouseEvent) => {
			if (
				dropdownRef.current &&
				!dropdownRef.current.contains(e.target as Node)
			) {
				setIsOpen(false);
			}
		};
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setIsOpen(false);
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen]);

	const currentCat = value || "General";

	return (
		<div ref={dropdownRef} className="relative inline-block text-left">
			<button
				type="button"
				onClick={() => !disabled && !isLoading && setIsOpen(!isOpen)}
				disabled={disabled || isLoading}
				aria-expanded={isOpen}
				aria-haspopup="listbox"
				aria-label={`Category: ${currentCat}`}
				className={`group min-h-9 inline-flex items-center gap-1.5 border font-semibold uppercase tracking-wider rounded-full transition-[border-color,color,background-color] duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${getCategoryStyles(currentCat)} ${
					size === "sm" ? "px-2.5 py-1 text-[10px]" : "px-3 py-1.5 text-xs"
				}`}
			>
				<span
					className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
						currentCat === "Tech"
							? "bg-blue-500"
							: currentCat === "Running"
								? "bg-rose-500"
								: currentCat === "Finance" || currentCat === "Investment"
									? "bg-emerald-500"
									: "bg-slate-400"
					}`}
				/>
				<span>{currentCat}</span>
				{isLoading ? (
					<Loader2 className="w-3 h-3 animate-spin text-current ml-0.5" />
				) : (
					<ChevronDown
						className={`w-3 h-3 opacity-70 transition-transform duration-200 ${
							isOpen ? "rotate-180" : ""
						}`}
					/>
				)}
			</button>

			<AnimatePresence>
				{isOpen && (
					<motion.div
						initial={reduceMotion ? false : { opacity: 0, scale: 0.95, y: -4 }}
						animate={{ opacity: 1, scale: 1, y: 4 }}
						exit={{ opacity: 0, scale: 0.95, y: -4 }}
						transition={{ type: "spring", stiffness: 400, damping: 28 }}
						className="absolute left-0 top-full z-50 min-w-[155px] bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 p-1.5 space-y-0.5 mt-1"
						role="listbox"
					>
						{CATEGORIES.map((cat) => {
							const isSelected = cat === currentCat;
							const dotColor =
								cat === "Tech"
									? "bg-blue-500"
									: cat === "Running"
										? "bg-rose-500"
										: cat === "Finance" || cat === "Investment"
											? "bg-emerald-500"
											: "bg-slate-400";
							return (
								<button
									key={cat}
									type="button"
									role="option"
									aria-selected={isSelected}
									onClick={() => {
										onChange(cat);
										setIsOpen(false);
									}}
									className={`w-full min-h-10 flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-[background-color,color] cursor-pointer ${
										isSelected
											? "bg-slate-900 text-white shadow-xs"
											: "text-slate-700 hover:bg-slate-100 hover:text-slate-950 active:scale-[0.98]"
									}`}
								>
									<div className="flex items-center gap-2">
										<span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
										<span>{cat}</span>
									</div>
									{isSelected && (
										<Check className="w-3 h-3 text-white stroke-[3]" />
									)}
								</button>
							);
						})}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

function AdminBlogListInner({
	initialBlogs,
	totalCount,
	currentPage,
	currentSearch,
	currentStatus,
	currentSort,
	currentHeadline,
	currentCategory,
	currentPageSize,
	blogStats,
}: AdminBlogListProps) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const { toast } = useAdminToast();
	const [isPending, startTransition] = useTransition();
	const reduceMotion = useReducedMotion();

	const [isDeleting, setIsDeleting] = useState<string | null>(null);
	const [togglingId, setTogglingId] = useState<string | null>(null);
	const [updatingMetadataId, setUpdatingMetadataId] = useState<string | null>(
		null,
	);
	const [expandedRow, setExpandedRow] = useState<string | null>(null);

	const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
	const [bulkDeleteModal, setBulkDeleteModal] = useState(false);

	const [searchQuery, setSearchQuery] = useState(currentSearch);
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Global keyboard shortcuts (/ to search, Esc to clear)
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			const targetTag = (e.target as HTMLElement)?.tagName;
			if (["INPUT", "TEXTAREA", "SELECT"].includes(targetTag)) {
				if (e.key === "Escape" && searchQuery) {
					setSearchQuery("");
				}
				return;
			}

			if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key === "k")) {
				e.preventDefault();
				searchInputRef.current?.focus();
			} else if (e.key === "Escape") {
				if (expandedRow) setExpandedRow(null);
				if (searchQuery) setSearchQuery("");
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [searchQuery, expandedRow]);

	const handleCopyLink = useCallback(
		(slug: string, id: string) => {
			const origin =
				typeof window !== "undefined" ? window.location.origin : "";
			const url = `${origin}/blog/${slug}`;
			navigator.clipboard.writeText(url);
			setCopiedId(id);
			toast("Live link copied to clipboard!", "success");
			setTimeout(() => setCopiedId(null), 2000);
		},
		[toast],
	);

	const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
	const [isBulkLoading, setIsBulkLoading] = useState(false);
	const [bulkCategoryValue, setBulkCategoryValue] = useState("Tech");

	const hasActiveFilters =
		currentSearch !== "" ||
		currentStatus !== "all" ||
		currentHeadline ||
		currentCategory !== "all";

	const totalPages = Math.ceil(totalCount / currentPageSize);

	const allSelected =
		initialBlogs.length > 0 && initialBlogs.every((b) => selectedIds.has(b.id));
	const someSelected = selectedIds.size > 0;

	const updateParams = useCallback(
		(updates: Record<string, string | null>) => {
			const params = new URLSearchParams(searchParams.toString());
			for (const [key, value] of Object.entries(updates)) {
				if (
					value === null ||
					value === "all" ||
					(key === "page" && value === "1") ||
					(key === "pageSize" && value === "5")
				) {
					params.delete(key);
				} else {
					params.set(key, value);
				}
			}
			startTransition(() => {
				router.push(`${pathname}?${params.toString()}`);
			});
		},
		[searchParams, router, pathname],
	);

	// Debounced search sync
	useEffect(() => {
		if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
		searchDebounceRef.current = setTimeout(() => {
			if (searchQuery !== currentSearch) {
				updateParams({ search: searchQuery, page: "1" });
			}
		}, 300); // Reduced debounce delay to 300ms
		return () => {
			if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
		};
	}, [searchQuery]); // Intentionally limited: updateParams and currentSearch are stable

	// Clear selection on page or filter change
	useEffect(() => {
		setSelectedIds(new Set());
	}, [currentPage, currentSearch, currentStatus, currentCategory]);

	const handleToggleStatus = async (id: string, currentPublished: boolean) => {
		setTogglingId(id);
		startTransition(async () => {
			const result = await toggleBlogStatus(id, currentPublished);
			if (result.success) {
				toast(
					currentPublished ? "Post unpublished." : "Post published!",
					currentPublished ? "info" : "success",
				);
			} else {
				toast(`Error: ${result.message}`, "error");
			}
			setTogglingId(null);
		});
	};

	const handleUpdateMetadata = async (id: string, updates: Partial<Blog>) => {
		setUpdatingMetadataId(id);
		startTransition(async () => {
			const result = await updateBlogMetadata(id, updates);
			if (!result.success) {
				toast(`Error: ${result.message}`, "error");
			} else {
				toast("Metadata updated.", "success");
			}
			setUpdatingMetadataId(null);
		});
	};

	const confirmDelete = async () => {
		if (!deleteModalId) return;
		setIsDeleting(deleteModalId);
		const result = await deleteBlog(deleteModalId);
		if (result.success) {
			toast("Entry purged.", "success");
		} else {
			toast(`Error: ${result.message}`, "error");
		}
		setDeleteModalId(null);
		setIsDeleting(null);
	};

	const handleBulkPublish = async (publish: boolean) => {
		setIsBulkLoading(true);
		const result = await bulkToggleStatus([...selectedIds], publish);
		if (result.success) {
			toast(result.message, "success");
			setSelectedIds(new Set());
			startTransition(() => router.refresh());
		} else {
			toast(`Error: ${result.message}`, "error");
		}
		setIsBulkLoading(false);
	};

	const handleBulkDelete = async () => {
		setIsBulkLoading(true);
		const result = await bulkDeleteBlogs([...selectedIds]);
		if (result.success) {
			toast(result.message, "success");
			setSelectedIds(new Set());
			startTransition(() => router.refresh());
		} else {
			toast(`Error: ${result.message}`, "error");
		}
		setBulkDeleteModal(false);
		setIsBulkLoading(false);
	};

	const handleBulkCategory = async () => {
		setIsBulkLoading(true);
		const result = await bulkUpdateCategory(
			[...selectedIds],
			bulkCategoryValue,
		);
		if (result.success) {
			toast(result.message, "success");
			setSelectedIds(new Set());
			startTransition(() => router.refresh());
		} else {
			toast(`Error: ${result.message}`, "error");
		}
		setIsBulkLoading(false);
	};

	const toggleSelectAll = () => {
		if (allSelected) {
			setSelectedIds(new Set());
		} else {
			setSelectedIds(new Set(initialBlogs.map((b) => b.id)));
		}
	};

	const toggleSelectOne = (id: string) => {
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	};

	const handleExportCSV = () => {
		const csv = buildBlogCsv(initialBlogs);
		const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `blogs-export-${new Date().toISOString().slice(0, 10)}.csv`;
		a.click();
		URL.revokeObjectURL(url);
		toast("CSV exported successfully.", "success");
	};

	const pageNumbers = useMemo(() => {
		const pages: (number | "...")[] = [];
		const maxVisible = 5;
		if (totalPages <= maxVisible) {
			for (let i = 1; i <= totalPages; i++) pages.push(i);
		} else {
			if (currentPage <= 3) {
				pages.push(1, 2, 3, 4, "...", totalPages);
			} else if (currentPage >= totalPages - 2) {
				pages.push(
					1,
					"...",
					totalPages - 3,
					totalPages - 2,
					totalPages - 1,
					totalPages,
				);
			} else {
				pages.push(
					1,
					"...",
					currentPage - 1,
					currentPage,
					currentPage + 1,
					"...",
					totalPages,
				);
			}
		}
		return pages;
	}, [currentPage, totalPages]);

	const showFrom =
		totalCount === 0 ? 0 : (currentPage - 1) * currentPageSize + 1;
	const showTo = Math.min(currentPage * currentPageSize, totalCount);

	return (
		<div className="flex flex-col bg-white border border-slate-200/80 rounded-3xl shadow-xs overflow-hidden text-slate-900">
			<CustomModal
				isOpen={!!deleteModalId}
				onClose={() => setDeleteModalId(null)}
				onConfirm={confirmDelete}
				title="Delete Article"
				description="This permanently removes the article from the knowledge base and public blog."
				variant="danger"
				confirmText="Delete"
				isLoading={!!isDeleting}
			/>

			<CustomModal
				isOpen={bulkDeleteModal}
				onClose={() => setBulkDeleteModal(false)}
				onConfirm={handleBulkDelete}
				title={`Delete ${selectedIds.size} Articles?`}
				description="This permanently removes all selected articles from the blog."
				variant="danger"
				confirmText="Delete All"
				isLoading={isBulkLoading}
			/>

			{/* ═══════════════════════════════════════
			    STATS & STATUS FILTER BAR
			═══════════════════════════════════════ */}
			<div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 bg-slate-50/80">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
						{(
							[
								{
									label: "Total",
									value: blogStats.total,
									color: "text-slate-900",
									activeColor:
										"bg-white text-slate-900 ring-1 ring-slate-200 shadow-xs",
									active: currentStatus === "all" && !currentHeadline,
									onClick: () =>
										updateParams({ status: "all", headline: null, page: "1" }),
								},
								{
									label: "Published",
									value: blogStats.published,
									color: "text-emerald-600",
									activeColor:
										"bg-white text-emerald-700 ring-1 ring-emerald-200 shadow-xs",
									active: currentStatus === "published" && !currentHeadline,
									onClick: () =>
										updateParams({
											status: "published",
											headline: null,
											page: "1",
										}),
								},
								{
									label: "Drafts",
									value: blogStats.draft,
									color: "text-amber-600",
									activeColor:
										"bg-white text-amber-700 ring-1 ring-amber-200 shadow-xs",
									active: currentStatus === "draft" && !currentHeadline,
									onClick: () =>
										updateParams({
											status: "draft",
											headline: null,
											page: "1",
										}),
								},
								{
									label: "Headlines",
									value: blogStats.headlines,
									color: "text-blue-600",
									activeColor:
										"bg-white text-blue-700 ring-1 ring-blue-200 shadow-xs",
									active: currentHeadline,
									onClick: () =>
										updateParams({
											headline: !currentHeadline ? "true" : null,
											page: "1",
										}),
								},
							] as const
						).map(({ label, value, color, activeColor, active, onClick }) => (
							<button
								key={label}
								type="button"
								aria-pressed={active}
								onClick={onClick}
								className={`min-h-11 flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl transition-[background-color,color,box-shadow] cursor-pointer ${
									active
										? activeColor
										: "hover:bg-white/80 text-slate-700 hover:text-slate-950"
								}`}
								title={`Filter by ${label}`}
							>
								<span
									className={`text-sm sm:text-base font-bold ${active ? "" : color}`}
								>
									{value}
								</span>
								<span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
									{label}
								</span>
							</button>
						))}
					</div>

					<div className="flex items-center gap-2">
						<button
							type="button"
							onClick={handleExportCSV}
							aria-label="Export visible articles to CSV"
							className="min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold uppercase tracking-wider transition-[background-color,border-color] shadow-2xs active:scale-95 cursor-pointer"
						>
							<Download className="w-3.5 h-3.5 text-slate-600" />
							<span className="hidden sm:inline">Export CSV</span>
						</button>
					</div>
				</div>
			</div>

			<div className="p-4 sm:p-5 md:p-6 border-b border-slate-100 bg-slate-50/50 space-y-3 sm:space-y-4">
				<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
					<div className="relative flex-1 w-full group">
						<Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-indigo-600 transition-colors pointer-events-none z-10" />
						<input
							ref={searchInputRef}
							type="text"
							aria-label="Search articles by title or description"
							placeholder="Search by title or description... (Press / to search)"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							className="w-full min-h-11 pl-10 pr-14 py-2.5 bg-white border border-slate-200/80 focus:border-indigo-500 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-500 placeholder:font-normal focus:outline-none transition-[border-color,box-shadow] shadow-2xs"
						/>
						{searchQuery ? (
							<button
								type="button"
								onClick={() => setSearchQuery("")}
								className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-9 min-h-9 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 transition-colors cursor-pointer z-10"
								aria-label="Clear search"
							>
								<X className="w-4 h-4" />
							</button>
						) : (
							<kbd className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 bg-slate-100 border border-slate-200/80 rounded shadow-2xs pointer-events-none z-10">
								/
							</kbd>
						)}
					</div>

					<div className="flex items-center gap-2 sm:gap-3 shrink-0">
						<button
							type="button"
							onClick={() =>
								updateParams({
									sort: currentSort === "newest" ? "oldest" : "newest",
									page: "1",
								})
							}
							aria-label={`Sort order: ${currentSort === "newest" ? "Newest First" : "Oldest First"}`}
							className="min-h-11 flex items-center gap-2 px-3.5 sm:px-4 py-2.5 bg-white border border-slate-200/80 rounded-xl text-xs font-semibold uppercase tracking-wider text-slate-700 hover:bg-slate-50 transition-[background-color] shadow-2xs cursor-pointer"
						>
							<ArrowUpDown className="w-3.5 h-3.5 text-slate-600" />
							<span className="hidden sm:inline">
								{currentSort === "newest" ? "Newest First" : "Oldest First"}
							</span>
						</button>

						<AnimatePresence>
							{hasActiveFilters && (
								<motion.button
									type="button"
									initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
									animate={{ opacity: 1, scale: 1 }}
									exit={{ opacity: 0, scale: 0.9 }}
									onClick={() => {
										setSearchQuery("");
										updateParams({
											search: null,
											status: null,
											headline: null,
											category: null,
											page: "1",
										});
									}}
									className="min-h-11 flex items-center gap-1.5 px-3 py-2 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold uppercase tracking-wider text-rose-700 hover:bg-rose-100 transition-[background-color] shadow-xs cursor-pointer"
								>
									<X className="w-3.5 h-3.5 text-rose-700" />
									Clear
								</motion.button>
							)}
						</AnimatePresence>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
					<span className="text-xs font-semibold uppercase tracking-wider text-slate-600 mr-1">
						Category
					</span>
					{(["all", ...CATEGORIES] as const).map((cat) => (
						<button
							key={cat}
							type="button"
							aria-pressed={currentCategory === cat}
							onClick={() => updateParams({ category: cat, page: "1" })}
							className={`min-h-9 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border transition-[background-color,border-color,color] cursor-pointer ${
								currentCategory === cat
									? `${getCategoryStyles(cat)} ring-2 ring-offset-1 ring-current/20 shadow-xs`
									: "bg-white border-slate-200/80 text-slate-700 hover:text-slate-950 hover:bg-slate-50"
							}`}
						>
							{cat}
						</button>
					))}
				</div>
			</div>

			<div className="hidden md:block">
				<AnimatePresence>
					{someSelected && (
						<motion.div
							initial={reduceMotion ? false : { height: 0, opacity: 0 }}
							animate={{ height: "auto", opacity: 1 }}
							exit={{ height: 0, opacity: 0 }}
							transition={{ duration: 0.2 }}
							className="overflow-hidden"
						>
							<div className="px-6 py-3 bg-blue-50 border-b border-blue-100 flex flex-wrap items-center gap-3">
								<span className="text-xs font-bold uppercase tracking-wider text-blue-800">
									{selectedIds.size} selected
								</span>
								<div className="h-4 w-px bg-blue-200" />

								<button
									type="button"
									onClick={() => handleBulkPublish(true)}
									disabled={isBulkLoading}
									className="min-h-10 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-emerald-700 transition-[background-color] disabled:opacity-50 cursor-pointer"
								>
									Publish All
								</button>
								<button
									type="button"
									onClick={() => handleBulkPublish(false)}
									disabled={isBulkLoading}
									className="min-h-10 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-amber-700 transition-[background-color] disabled:opacity-50 cursor-pointer"
								>
									Unpublish All
								</button>

								<div className="flex items-center gap-2 bg-white border border-blue-200 rounded-xl px-2.5 py-1 shadow-xs">
									<CategoryDropdown
										value={bulkCategoryValue}
										onChange={(newCategory) =>
											setBulkCategoryValue(newCategory)
										}
										disabled={isBulkLoading}
									/>
									<button
										type="button"
										onClick={handleBulkCategory}
										disabled={isBulkLoading}
										className="min-h-9 px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-blue-700 transition-[background-color] active:scale-95 disabled:opacity-50 cursor-pointer"
									>
										Apply
									</button>
								</div>

								<button
									type="button"
									onClick={() => setBulkDeleteModal(true)}
									disabled={isBulkLoading}
									className="min-h-10 px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-rose-700 transition-[background-color] disabled:opacity-50 ml-auto cursor-pointer"
								>
									<span className="flex items-center gap-1.5">
										<Trash2 className="w-3.5 h-3.5" />
										Delete {selectedIds.size}
									</span>
								</button>

								{isBulkLoading && (
									<Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
								)}
							</div>
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			<div className="relative">
				<AnimatePresence>
					{isPending && (
						<motion.div
							initial={reduceMotion ? false : { opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							className="absolute inset-0 bg-white/75 z-20 flex flex-col items-center justify-center gap-3"
						>
							<div className="w-11 h-11 bg-white border border-slate-200 rounded-2xl flex items-center justify-center shadow-md">
								<Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
							</div>
							<p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
								Updating list...
							</p>
						</motion.div>
					)}
				</AnimatePresence>

				{isPending && initialBlogs.length === 0 && (
					<div className="p-6 space-y-4">
						{/* Stats skeleton */}
						<div className="flex flex-wrap gap-6">
							{[1, 2, 3, 4].map((i) => (
								<div key={i} className="flex items-center gap-2">
									<Skeleton width="2rem" height="1.5rem" />
									<Skeleton width="3rem" height="0.75rem" />
								</div>
							))}
						</div>
						{/* Table rows skeleton */}
						{Array.from({ length: 5 }).map((_, i) => (
							<div
								key={i}
								className="flex items-center gap-4 p-4 border border-slate-100 rounded-xl"
							>
								<Skeleton width="1.5rem" height="1.5rem" variant="circle" />
								<Skeleton width="3rem" height="0.75rem" />
								<div className="flex items-center gap-3 flex-1">
									<Skeleton width="3rem" height="3rem" variant="rounded" />
									<div className="flex-1 space-y-2">
										<Skeleton width="60%" height="1rem" />
										<Skeleton width="40%" height="0.75rem" />
									</div>
								</div>
								<Skeleton width="4rem" height="1.5rem" variant="rounded" />
								<Skeleton width="2rem" height="2rem" variant="circle" />
							</div>
						))}
					</div>
				)}

				{/* ═══════════════════════════════════
				    DESKTOP TABLE (hidden on mobile)
				═══════════════════════════════════ */}
				{initialBlogs.length > 0 && (
					<div className="hidden md:block overflow-x-auto custom-scrollbar">
						<table className="w-full text-left min-w-[1060px]">
							<thead className="bg-slate-50 border-b border-slate-100">
								<tr className="text-xs font-bold uppercase tracking-wider text-slate-600">
									<th className="px-5 py-4 w-12">
										<button
											type="button"
											onClick={toggleSelectAll}
											className="text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
											title={allSelected ? "Deselect all" : "Select all"}
											aria-label={allSelected ? "Deselect all" : "Select all"}
										>
											{allSelected ? (
												<CheckSquare className="w-4 h-4 text-blue-600" />
											) : (
												<Square className="w-4 h-4" />
											)}
										</button>
									</th>
									<th className="px-4 py-4 text-center w-16">#</th>
									<th className="px-6 py-4">Article</th>
									<th className="px-6 py-4">Category</th>
									<th className="px-6 py-4 text-center">Headline</th>
									<th className="px-6 py-4 text-center">PIN Lock</th>
									<th className="px-6 py-4 text-center">Status</th>
									<th className="px-6 py-4">Date</th>
									<th className="px-6 py-4 text-right sticky right-0 bg-slate-50 z-20 shadow-[-12px_0_20px_-12px_rgba(0,0,0,0.08)]">
										Actions
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{initialBlogs.map((blog, idx) => {
									const isExpanded = expandedRow === blog.id;
									const isSelected = selectedIds.has(blog.id);
									return (
										<Fragment key={blog.id}>
											<tr
												className={`transition-colors group ${
													isSelected ? "bg-blue-50/40" : "hover:bg-blue-50/20"
												}`}
											>
												<td className="px-5 py-5">
													<button
														type="button"
														onClick={() => toggleSelectOne(blog.id)}
														className="text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
														aria-label={`Select "${blog.title}"`}
													>
														{isSelected ? (
															<CheckSquare className="w-4 h-4 text-blue-600" />
														) : (
															<Square className="w-4 h-4" />
														)}
													</button>
												</td>

												<td className="px-4 py-5 text-center font-mono text-xs font-semibold text-slate-600">
													{(currentPage - 1) * currentPageSize + idx + 1}
												</td>

												<td className="px-6 py-5">
													<div className="flex items-center gap-4">
														<div className="relative w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex-shrink-0">
															{blog.image_url ? (
																<Image
																	src={blog.image_url}
																	alt={blog.title}
																	fill
																	loading={idx < 3 ? "eager" : "lazy"}
																	className="object-cover"
																	sizes="48px"
																/>
															) : (
																<div className="w-full h-full flex items-center justify-center text-slate-500">
																	<ImageIcon className="w-5 h-5" />
																</div>
															)}
														</div>
														<div className="flex flex-col min-w-0">
															<Link
																href={`/admin/blog/editor/${blog.id}`}
																className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors truncate"
															>
																{blog.title}
															</Link>
															{blog.description && (
																<p className="text-xs text-slate-600 mt-0.5 line-clamp-1 max-w-xs">
																	{blog.description}
																</p>
															)}
															<span className="text-xs font-mono text-slate-600 mt-0.5 truncate lowercase">
																/{blog.slug}
															</span>
														</div>
													</div>
												</td>

												<td className="px-6 py-5">
													<CategoryDropdown
														value={blog.category}
														onChange={(newCategory) =>
															handleUpdateMetadata(blog.id, {
																category: newCategory,
															})
														}
														disabled={!!updatingMetadataId}
														isLoading={updatingMetadataId === blog.id}
													/>
												</td>

												<td className="px-6 py-5">
													<div className="flex justify-center">
														<button
															type="button"
															onClick={() =>
																handleUpdateMetadata(blog.id, {
																	is_headline: !blog.is_headline,
																})
															}
															aria-label={
																blog.is_headline
																	? `Remove headline from "${blog.title}"`
																	: `Set "${blog.title}" as headline`
															}
															className={`p-2 rounded-xl border transition-[background-color,border-color,color] duration-300 cursor-pointer ${
																blog.is_headline
																	? "bg-blue-50 border-blue-200 text-blue-600 shadow-sm"
																	: "bg-white border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-slate-50"
															}`}
														>
															<Star
																className={`w-4 h-4 ${blog.is_headline ? "fill-blue-600" : ""}`}
															/>
														</button>
													</div>
												</td>

												<td className="px-6 py-5">
													<div className="flex justify-center">
														<button
															type="button"
															onClick={() =>
																handleUpdateMetadata(blog.id, {
																	is_private: !blog.is_private,
																})
															}
															aria-label={
																blog.is_private
																	? `Remove PIN Lock from "${blog.title}"`
																	: `Set "${blog.title}" as PIN Locked`
															}
															title={
																blog.is_private
																	? "PIN Protection Active"
																	: "No PIN Protection"
															}
															className={`p-2 rounded-xl border transition-[background-color,border-color,color] duration-300 cursor-pointer ${
																blog.is_private
																	? "bg-amber-50 border-amber-200 text-amber-700 shadow-sm"
																	: "bg-white border-slate-200 text-slate-500 hover:text-amber-700 hover:bg-amber-50"
															}`}
														>
															<Lock
																className={`w-4 h-4 ${blog.is_private ? "text-amber-700 fill-amber-500/20" : ""}`}
															/>
														</button>
													</div>
												</td>

												<td className="px-6 py-5">
													<div className="flex items-center justify-center">
														<button
															type="button"
															onClick={() =>
																handleToggleStatus(blog.id, blog.published)
															}
															disabled={togglingId === blog.id}
															aria-label={
																blog.published
																	? `Unpublish "${blog.title}"`
																	: `Publish "${blog.title}"`
															}
															className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 cursor-pointer ${
																blog.published
																	? "bg-emerald-500"
																	: "bg-slate-300"
															}`}
														>
															<span
																className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${blog.published ? "translate-x-6" : "translate-x-1"}`}
															/>
															{togglingId === blog.id && (
																<div className="absolute -right-6">
																	<Loader2 className="w-3 h-3 text-blue-600 animate-spin" />
																</div>
															)}
														</button>
													</div>
												</td>

												<td className="px-6 py-5">
													<div
														className="flex items-center gap-2 text-xs font-medium text-slate-600 whitespace-nowrap group/date cursor-default"
														title={safeRelativeDate(blog.date)}
													>
														<Calendar className="w-3.5 h-3.5 text-slate-500" />
														<span className="group-hover/date:hidden">
															{formatBlogDate(blog.date)}
														</span>
														<span className="hidden group-hover/date:inline text-slate-600 text-xs font-semibold">
															{safeRelativeDate(blog.date)}
														</span>
													</div>
												</td>

												<td
													className={`px-6 py-5 sticky right-0 z-10 transition-colors shadow-[-12px_0_20px_-12px_rgba(0,0,0,0.08)] ${isSelected ? "bg-blue-50/40" : "bg-white group-hover:bg-blue-50/20"}`}
												>
													<div className="flex items-center justify-end gap-1">
														<button
															type="button"
															onClick={() =>
																setExpandedRow(isExpanded ? null : blog.id)
															}
															aria-label={`Preview "${blog.title}"`}
															className={`p-2 rounded-lg transition-[background-color,color] cursor-pointer ${isExpanded ? "text-blue-700 bg-blue-50" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"}`}
															title="Preview"
														>
															<FileText className="w-4 h-4" />
														</button>
														<button
															type="button"
															onClick={() => handleCopyLink(blog.slug, blog.id)}
															aria-label={`Copy live link for "${blog.title}"`}
															className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-all cursor-pointer"
															title="Copy Live Link"
														>
															{copiedId === blog.id ? (
																<Check className="w-4 h-4 text-emerald-700" />
															) : (
																<Copy className="w-4 h-4" />
															)}
														</button>
														<Link
															href={`/blog/${blog.slug}`}
															target="_blank"
															aria-label={
																blog.published
																	? `View live post "${blog.title}"`
																	: `Preview draft "${blog.title}"`
															}
															className={`p-2 rounded-lg transition-[background-color,color] ${
																blog.published
																	? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
																	: "text-amber-700 hover:text-amber-900 hover:bg-amber-50"
															}`}
															title={
																blog.published
																	? "View Live"
																	: "Preview Draft Live"
															}
														>
															<Eye className="w-4 h-4" />
														</Link>
														<Link
															href={`/admin/blog/editor/${blog.id}`}
															aria-label={`Edit "${blog.title}"`}
															className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-all"
															title="Edit Entry"
														>
															<Edit className="w-4 h-4" />
														</Link>
														<button
															type="button"
															onClick={() => setDeleteModalId(blog.id)}
															aria-label={`Delete "${blog.title}"`}
															className="p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
															title="Delete"
														>
															<Trash2 className="w-4 h-4" />
														</button>
													</div>
												</td>
											</tr>

											<AnimatePresence>
												{isExpanded && (
													<motion.tr
														key={`preview-${blog.id}`}
														initial={reduceMotion ? false : { opacity: 0 }}
														animate={{ opacity: 1 }}
														exit={{ opacity: 0 }}
													>
														<td colSpan={9} className="px-0 py-0">
															<motion.div
																initial={reduceMotion ? false : { height: 0 }}
																animate={{ height: "auto" }}
																exit={{ height: 0 }}
																transition={{
																	duration: 0.2,
																	ease: "easeInOut",
																}}
																className="overflow-hidden"
															>
																<div className="px-6 py-5 bg-slate-50/70 border-t border-b border-slate-100 flex gap-6">
																	{blog.image_url && (
																		<div className="relative w-28 h-20 rounded-xl overflow-hidden flex-shrink-0 border border-slate-200">
																			<Image
																				src={blog.image_url}
																				alt={blog.title}
																				fill
																				className="object-cover"
																				sizes="112px"
																				loading="lazy"
																			/>
																		</div>
																	)}
																	<div className="flex flex-col gap-1.5 min-w-0">
																		<p className="text-xs font-bold text-slate-800">
																			{blog.title}
																		</p>
																		{blog.description ? (
																			<p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
																				{blog.description}
																			</p>
																		) : (
																			<p className="text-xs text-slate-600 italic">
																				No description provided.
																			</p>
																		)}
																		<div className="flex items-center gap-3 mt-1">
																			<span
																				className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${getCategoryStyles(blog.category)}`}
																			>
																				{blog.category}
																			</span>
																			<span
																				className={`text-[10px] font-semibold uppercase tracking-wider ${blog.published ? "text-emerald-700" : "text-amber-700"}`}
																			>
																				{blog.published ? "Published" : "Draft"}
																			</span>
																			{blog.is_headline && (
																				<span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-blue-700">
																					<Star className="w-3 h-3 fill-blue-600" />
																					Headline
																				</span>
																			)}
																		</div>
																	</div>
																</div>
															</motion.div>
														</td>
													</motion.tr>
												)}
											</AnimatePresence>
										</Fragment>
									);
								})}
							</tbody>
						</table>
					</div>
				)}

				{initialBlogs.length > 0 && (
					<div className="md:hidden p-4 space-y-3">
						{initialBlogs.map((blog, idx) => {
							const isExpanded = expandedRow === blog.id;
							const isSelected = selectedIds.has(blog.id);
							return (
								<motion.div
									key={blog.id}
									initial={reduceMotion ? false : { opacity: 0, y: 10 }}
									animate={{ opacity: 1, y: 0 }}
									transition={{ delay: idx * 0.03 }}
									className={`border rounded-2xl p-4 transition-[border-color,background-color,box-shadow] ${
										isSelected
											? "border-blue-200 bg-blue-50/40 shadow-sm"
											: "border-slate-200 bg-white shadow-sm"
									}`}
								>
									<div className="flex items-start gap-3">
										<button
											type="button"
											onClick={() => toggleSelectOne(blog.id)}
											className="min-w-11 min-h-11 -m-2 inline-flex items-center justify-center text-slate-600 hover:text-blue-600 transition-colors flex-shrink-0"
											aria-label={`Select "${blog.title}"`}
										>
											{isSelected ? (
												<CheckSquare className="w-5 h-5 text-blue-600" />
											) : (
												<Square className="w-5 h-5" />
											)}
										</button>

										<div className="relative w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex-shrink-0">
											{blog.image_url ? (
												<Image
													src={blog.image_url}
													alt={blog.title}
													fill
													loading={idx < 2 ? "eager" : "lazy"}
													className="object-cover"
													sizes="56px"
												/>
											) : (
												<div className="w-full h-full flex items-center justify-center text-slate-500">
													<ImageIcon className="w-5 h-5" />
												</div>
											)}
										</div>

										<div className="flex-1 min-w-0">
											<Link
												href={`/admin/blog/editor/${blog.id}`}
												className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors line-clamp-2"
											>
												{blog.title}
											</Link>
											<span className="text-xs font-mono text-slate-600 mt-0.5 block truncate lowercase">
												/{blog.slug}
											</span>
										</div>
									</div>

									<div className="mt-3 flex flex-wrap items-center gap-2">
										<CategoryDropdown
											value={blog.category}
											onChange={(newCategory) =>
												handleUpdateMetadata(blog.id, {
													category: newCategory,
												})
											}
											disabled={!!updatingMetadataId}
											isLoading={updatingMetadataId === blog.id}
										/>
										<span
											className={`text-xs font-semibold uppercase tracking-wider ${blog.published ? "text-emerald-700" : "text-amber-700"}`}
										>
											{blog.published ? "Published" : "Draft"}
										</span>
										{blog.is_headline && (
											<span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-blue-700">
												<Star className="w-3 h-3 fill-blue-600" />
												Headline
											</span>
										)}
										{blog.is_private && (
											<span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-amber-800">
												<Lock className="w-3 h-3 text-amber-700" />
												PIN Locked
											</span>
										)}
										<div className="flex items-center gap-1 text-xs text-slate-600 ml-auto">
											<Calendar className="w-3.5 h-3.5" />
											{formatBlogDate(blog.date)}
										</div>
									</div>

									<div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
										<div className="flex items-center gap-1">
											<button
												type="button"
												onClick={() =>
													handleToggleStatus(blog.id, blog.published)
												}
												disabled={togglingId === blog.id}
												aria-label={
													blog.published
														? `Unpublish "${blog.title}"`
														: `Publish "${blog.title}"`
												}
												className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 ${
													blog.published ? "bg-emerald-500" : "bg-slate-300"
												}`}
											>
												<span
													className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${blog.published ? "translate-x-6" : "translate-x-1"}`}
												/>
											</button>
										</div>
										<div className="flex items-center gap-1">
											<button
												type="button"
												onClick={() =>
													setExpandedRow(isExpanded ? null : blog.id)
												}
												className={`min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl transition-[background-color,color] ${isExpanded ? "text-blue-700 bg-blue-50" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"}`}
												aria-label={`Preview "${blog.title}"`}
											>
												<FileText className="w-4 h-4" />
											</button>
											<button
												type="button"
												onClick={() => handleCopyLink(blog.slug, blog.id)}
												className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all"
												aria-label={`Copy live link for "${blog.title}"`}
											>
												{copiedId === blog.id ? (
													<Check className="w-4 h-4 text-emerald-700" />
												) : (
													<Copy className="w-4 h-4" />
												)}
											</button>
											<Link
												href={`/blog/${blog.slug}`}
												target="_blank"
												className={`min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl transition-[background-color,color] ${
													blog.published
														? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
														: "text-amber-700 hover:text-amber-900 hover:bg-amber-50"
												}`}
												aria-label={
													blog.published
														? `View live post "${blog.title}"`
														: `Preview draft "${blog.title}"`
												}
											>
												<Eye className="w-4 h-4" />
											</Link>
											<Link
												href={`/admin/blog/editor/${blog.id}`}
												className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all"
												aria-label={`Edit "${blog.title}"`}
											>
												<Edit className="w-4 h-4" />
											</Link>
											<button
												type="button"
												onClick={() => setDeleteModalId(blog.id)}
												className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-xl transition-all"
												aria-label={`Delete "${blog.title}"`}
											>
												<Trash2 className="w-4 h-4" />
											</button>
										</div>
									</div>

									<AnimatePresence>
										{isExpanded && (
											<motion.div
												initial={
													reduceMotion ? false : { height: 0, opacity: 0 }
												}
												animate={{ height: "auto", opacity: 1 }}
												exit={{ height: 0, opacity: 0 }}
												transition={{ duration: 0.2, ease: "easeInOut" }}
												className="overflow-hidden"
											>
												<div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
													{blog.image_url && (
														<div className="relative w-full h-32 rounded-xl overflow-hidden border border-slate-200">
															<Image
																src={blog.image_url}
																alt={blog.title}
																fill
																className="object-cover"
																sizes="(max-width: 768px) 100vw, 384px"
																loading="lazy"
															/>
														</div>
													)}
													<p className="text-xs text-slate-600 leading-relaxed">
														{blog.description || "No description provided."}
													</p>
												</div>
											</motion.div>
										)}
									</AnimatePresence>
								</motion.div>
							);
						})}
					</div>
				)}

				{initialBlogs.length === 0 && !isPending && (
					<div className="px-6 py-24 text-center">
						<div className="flex flex-col items-center gap-4">
							<div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400">
								<Inbox className="w-6 h-6" />
							</div>
							<p className="text-slate-600 font-semibold text-sm">
								No articles found for these filters.
							</p>
							{hasActiveFilters && (
								<button
									type="button"
									onClick={() => {
										setSearchQuery("");
										updateParams({
											search: null,
											status: null,
											headline: null,
											category: null,
											page: "1",
										});
									}}
									className="min-h-11 px-4 text-xs font-semibold uppercase tracking-wider text-blue-700 hover:underline cursor-pointer"
								>
									Clear all filters
								</button>
							)}
						</div>
					</div>
				)}
			</div>

			<div className="md:hidden">
				<AnimatePresence>
					{someSelected && (
						<motion.div
							initial={reduceMotion ? false : { y: 100, opacity: 0 }}
							animate={{ y: 0, opacity: 1 }}
							exit={{ y: 100, opacity: 0 }}
							transition={{ type: "spring", damping: 25, stiffness: 300 }}
							className="fixed bottom-24 left-4 right-4 z-50"
						>
							<div className="bg-slate-900 text-white rounded-2xl p-4 shadow-2xl border border-slate-700">
								<div className="flex items-center justify-between mb-3">
									<span className="text-xs font-bold">
										{selectedIds.size} selected
									</span>
									<button
										type="button"
										onClick={() => setSelectedIds(new Set())}
										className="min-w-10 min-h-10 inline-flex items-center justify-center text-slate-300 hover:text-white transition-colors"
										aria-label="Clear selection"
									>
										<X className="w-4 h-4" />
									</button>
								</div>
								<div className="flex items-center gap-2">
									<button
										type="button"
										onClick={() => handleBulkPublish(true)}
										disabled={isBulkLoading}
										className="min-h-11 flex-1 px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-emerald-700 transition-[background-color] disabled:opacity-50"
									>
										Publish
									</button>
									<button
										type="button"
										onClick={() => handleBulkPublish(false)}
										disabled={isBulkLoading}
										className="min-h-11 flex-1 px-3 py-2 bg-amber-600 text-white rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-amber-700 transition-[background-color] disabled:opacity-50"
									>
										Draft
									</button>
									<button
										type="button"
										onClick={() => setBulkDeleteModal(true)}
										disabled={isBulkLoading}
										className="min-h-11 flex-1 px-3 py-2 bg-rose-600 text-white rounded-xl text-xs font-semibold uppercase tracking-wider hover:bg-rose-700 transition-[background-color] disabled:opacity-50"
									>
										Delete
									</button>
								</div>
								{isBulkLoading && (
									<div className="flex justify-center mt-2">
										<Loader2 className="w-4 h-4 text-white animate-spin" />
									</div>
								)}
							</div>
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			<div className="p-4 sm:p-6 bg-slate-50/50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
				<div className="flex items-center gap-3 sm:gap-4">
					<div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
						{totalCount === 0 ? (
							<span className="text-slate-900">0</span>
						) : (
							<>
								Showing <span className="text-slate-900">{showFrom}</span>–
								<span className="text-slate-900">{showTo}</span>
							</>
						)}
						<span className="mx-2 text-slate-400">/</span>
						<span className="text-slate-900">{totalCount}</span> Total
					</div>

					<div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
						{PAGE_SIZE_OPTIONS.map((size) => (
							<button
								key={size}
								type="button"
								aria-label={`Show ${size} entries per page`}
								aria-pressed={currentPageSize === size}
								onClick={() =>
									updateParams({ pageSize: String(size), page: "1" })
								}
								className={`min-h-9 min-w-9 px-2.5 py-1 rounded-lg text-xs font-semibold transition-[background-color,color] cursor-pointer ${
									currentPageSize === size
										? "bg-slate-900 text-white"
										: "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
								}`}
							>
								{size}
							</button>
						))}
					</div>
				</div>

				<div className="flex items-center gap-1">
					<button
						type="button"
						onClick={() => updateParams({ page: String(currentPage - 1) })}
						disabled={currentPage <= 1 || isPending}
						aria-label="Previous page"
						className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-[border-color,color] disabled:opacity-30 disabled:pointer-events-none shadow-sm mr-1 sm:mr-2 cursor-pointer"
					>
						<ChevronLeft className="w-4 h-4" />
					</button>

					<div className="flex items-center gap-1">
						{pageNumbers.map((page, idx) => {
							if (page === "...") {
								return (
									<div
										key={`dots-${idx}`}
										className="w-9 h-11 flex items-center justify-center text-slate-500"
									>
										<MoreHorizontal className="w-4 h-4" />
									</div>
								);
							}
							const isActive = page === currentPage;
							return (
								<button
									key={`page-${page}`}
									type="button"
									onClick={() => updateParams({ page: String(page) })}
									disabled={isPending}
									aria-label={`Page ${page}`}
									aria-current={isActive ? "page" : undefined}
									className={`min-w-11 min-h-11 px-3 rounded-xl text-xs font-semibold transition-[background-color,border-color,color] shadow-sm cursor-pointer ${
										isActive
											? "bg-blue-600 text-white shadow-blue-200"
											: "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
									}`}
								>
									{page}
								</button>
							);
						})}
					</div>

					<button
						type="button"
						onClick={() => updateParams({ page: String(currentPage + 1) })}
						disabled={currentPage >= totalPages || isPending}
						aria-label="Next page"
						className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 transition-[border-color,color] disabled:opacity-30 disabled:pointer-events-none shadow-sm ml-1 sm:ml-2 cursor-pointer"
					>
						<ChevronRight className="w-4 h-4" />
					</button>
				</div>
			</div>
		</div>
	);
}

// Exported wrapper providing toast context
export default function AdminBlogList(props: AdminBlogListProps) {
	return (
		<AdminToastProvider>
			<AdminBlogListInner {...props} />
		</AdminToastProvider>
	);
}
