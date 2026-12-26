"use client";

import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import type { Blog } from "@/features/blog/data";
import { saveBlog } from "@/features/blog/actions";
import { useRouter } from "next/navigation";
import {
	Loader2,
	Save,
	Eye,
	Edit3,
	CheckCircle,
	AlertCircle,
	Calendar,
	Globe,
	FileText,
	Type,
	Layout,
	Tag,
	Image as ImageIcon,
	Star,
	Bold,
	Italic,
	Code,
	Link as LinkIcon,
	List,
	ListOrdered,
	Heading2,
	Quote,
	Table,
	Minus,
	ChevronDown,
	Check,
	Plus,
	Lock,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
	CATEGORIES,
	getCategoryStyles,
	isSafeImageUrl,
} from "@/features/blog/utils";
import { slugify } from "@/features/blog/utils/slugify";
import BlogContent from "./BlogContent";

interface FormCategorySelectProps {
	value: string;
	onChange: (category: string) => void;
}

function FormCategorySelect({ value, onChange }: FormCategorySelectProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [isCustom, setIsCustom] = useState(false);
	const [customValue, setCustomValue] = useState("");
	const dropdownRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const reduceMotion = useReducedMotion();

	const currentCat = value || "General";

	useEffect(() => {
		if (!isOpen) return;
		dropdownRef.current
			?.querySelector<HTMLButtonElement>('[role="dialog"] button')
			?.focus();
		const handleClickOutside = (e: MouseEvent) => {
			if (
				dropdownRef.current &&
				!dropdownRef.current.contains(e.target as Node)
			) {
				setIsOpen(false);
			}
		};
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setIsOpen(false);
				triggerRef.current?.focus();
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen]);

	const dotColor =
		currentCat === "Tech"
			? "bg-blue-500"
			: currentCat === "Running"
				? "bg-rose-500"
				: currentCat === "Finance" || currentCat === "Investment"
					? "bg-emerald-500"
					: "bg-slate-400";

	return (
		<div ref={dropdownRef} className="relative w-full text-left">
			<button
				ref={triggerRef}
				type="button"
				onClick={() => setIsOpen(!isOpen)}
				aria-expanded={isOpen}
				aria-haspopup="dialog"
				aria-label={`Category: ${currentCat}`}
				className={`w-full min-h-11 flex items-center justify-between border font-semibold uppercase tracking-wider rounded-xl px-4 py-2.5 transition-[border-color,color,background-color] duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 active:scale-[0.99] ${getCategoryStyles(currentCat)}`}
			>
				<div className="flex items-center gap-2">
					<span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
					<span className="text-xs">{currentCat}</span>
				</div>
				<ChevronDown
					className={`w-3.5 h-3.5 opacity-75 transition-transform duration-200 ${
						isOpen ? "rotate-180" : ""
					}`}
				/>
			</button>

			<AnimatePresence>
				{isOpen && (
					<motion.div
						initial={reduceMotion ? false : { opacity: 0, scale: 0.95, y: -4 }}
						animate={{ opacity: 1, scale: 1, y: 4 }}
						exit={{ opacity: 0, scale: 0.95, y: -4 }}
						transition={{ type: "spring", stiffness: 400, damping: 28 }}
						className="absolute left-0 right-0 top-full z-50 bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 p-2 space-y-1 mt-1.5"
						role="dialog"
						aria-label="Select category"
					>
						<p className="px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-slate-600">
							Select Category
						</p>
						{CATEGORIES.map((cat) => {
							const isSelected = cat === currentCat;
							const catDot =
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
									aria-pressed={isSelected}
									onClick={() => {
										onChange(cat);
										setIsCustom(false);
										setIsOpen(false);
										triggerRef.current?.focus();
									}}
									className={`w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-[background-color,color] cursor-pointer ${
										isSelected
											? "bg-slate-900 text-white shadow-xs"
											: "text-slate-700 hover:bg-slate-100 hover:text-slate-950 active:scale-[0.98]"
									}`}
								>
									<div className="flex items-center gap-2.5">
										<span className={`w-2 h-2 rounded-full ${catDot}`} />
										<span>{cat}</span>
									</div>
									{isSelected && (
										<Check className="w-3.5 h-3.5 text-white stroke-[3]" />
									)}
								</button>
							);
						})}

						<div className="pt-1.5 border-t border-slate-100 mt-1">
							{!isCustom ? (
								<button
									type="button"
									onClick={() => setIsCustom(true)}
									className="w-full min-h-11 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider text-slate-600 hover:text-blue-700 hover:bg-blue-50/70 transition-[background-color,color] cursor-pointer"
								>
									<Plus className="w-3.5 h-3.5 text-blue-600" />
									<span>Custom Category...</span>
								</button>
							) : (
								<div className="flex items-center gap-2 p-1">
									<input
										type="text"
										aria-label="Custom category name"
										value={customValue}
										onChange={(e) => setCustomValue(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												if (e.nativeEvent.isComposing || !customValue.trim())
													return;
												onChange(customValue.trim());
												setIsOpen(false);
												triggerRef.current?.focus();
											}
										}}
										placeholder="Type custom name..."
										autoFocus
										className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
									/>
									<button
										type="button"
										onClick={() => {
											if (customValue.trim()) {
												onChange(customValue.trim());
												setIsOpen(false);
												triggerRef.current?.focus();
											}
										}}
										className="min-h-11 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-blue-700 transition-[background-color] cursor-pointer"
									>
										Save
									</button>
								</div>
							)}
						</div>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

interface BlogFormProps {
	initialData?: Blog | null;
}

export default function BlogForm({ initialData }: BlogFormProps) {
	const router = useRouter();
	const reduceMotion = useReducedMotion();
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [editorMode, setEditorMode] = useState<"edit" | "preview" | "split">(
		"edit",
	);
	const [status, setStatus] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);

	const [draftAvailable, setDraftAvailable] = useState<
		(Partial<Blog> & { savedAt: string }) | null
	>(null);
	const [prevTitle, setPrevTitle] = useState(initialData?.title || "");
	const draftKey = `blog_editor_draft_${initialData?.id || "new"}`;
	const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
		};
	}, []);

	const {
		register,
		handleSubmit,
		watch,
		setValue,
		reset,
		formState: { errors },
	} = useForm<Partial<Blog>>({
		defaultValues: initialData || {
			title: "",
			slug: "",
			description: "",
			content: "",
			date: new Date().toISOString().split("T")[0],
			published: false,
			category: "General",
			image_url: "",
			is_headline: false,
			is_private: false,
		},
	});

	const content = watch("content") || "";
	const title = watch("title") || "";
	const slug = watch("slug") || "";
	const description = watch("description") || "";
	const imageUrl = watch("image_url") || "";

	useEffect(() => {
		if (title !== prevTitle) {
			setPrevTitle(title);
			const expectedPrevSlug = slugify(prevTitle);

			if (!slug || slug === expectedPrevSlug) {
				setValue("slug", slugify(title));
			}
		}
	}, [title, slug, prevTitle, setValue]);

	useEffect(() => {
		let timeout: ReturnType<typeof setTimeout> | null = null;
		const subscription = watch((values) => {
			if (timeout) clearTimeout(timeout);
			timeout = setTimeout(() => {
				if (
					values.title ||
					values.content ||
					values.description ||
					values.image_url
				) {
					localStorage.setItem(
						draftKey,
						JSON.stringify({
							title: values.title || "",
							slug: values.slug || "",
							description: values.description || "",
							content: values.content || "",
							category: values.category || "General",
							image_url: values.image_url || "",
							date: values.date || "",
							published: Boolean(values.published),
							is_headline: Boolean(values.is_headline),
							is_private: Boolean(values.is_private),
							savedAt: new Date().toISOString(),
						}),
					);
				}
			}, 400);
		});

		return () => {
			subscription.unsubscribe();
			if (timeout) clearTimeout(timeout);
		};
	}, [watch, draftKey]);

	useEffect(() => {
		const saved = localStorage.getItem(draftKey);
		if (!saved) return;
		try {
			const parsed = JSON.parse(saved);
			const base = initialData;
			const hasDiff =
				(parsed.title || "") !== (base?.title || "") ||
				(parsed.slug || "") !== (base?.slug || "") ||
				(parsed.description || "") !== (base?.description || "") ||
				(parsed.content || "") !== (base?.content || "") ||
				(parsed.category || "General") !== (base?.category || "General") ||
				(parsed.image_url || "") !== (base?.image_url || "") ||
				Boolean(parsed.published) !== Boolean(base?.published) ||
				Boolean(parsed.is_headline) !== Boolean(base?.is_headline) ||
				Boolean(parsed.is_private) !== Boolean(base?.is_private);
			if (hasDiff) {
				setDraftAvailable(parsed);
			}
		} catch (e) {
			console.error("Failed to parse draft", e);
		}
	}, [initialData, draftKey]);

	const restoreDraft = () => {
		if (!draftAvailable) return;
		reset({
			title: draftAvailable.title || "",
			slug: draftAvailable.slug || "",
			description: draftAvailable.description || "",
			content: draftAvailable.content || "",
			category: draftAvailable.category || "General",
			image_url: draftAvailable.image_url || "",
			date: draftAvailable.date || new Date().toISOString().split("T")[0],
			published: Boolean(draftAvailable.published),
			is_headline: Boolean(draftAvailable.is_headline),
			is_private: Boolean(draftAvailable.is_private),
		});
		setPrevTitle(draftAvailable.title || "");
		setDraftAvailable(null);
	};

	const discardDraft = () => {
		localStorage.removeItem(draftKey);
		setDraftAvailable(null);
	};

	const onSubmit = async (data: Partial<Blog>) => {
		setIsSubmitting(true);
		setStatus(null);

		try {
			const result = await saveBlog({ ...data, id: initialData?.id });
			if (result.success) {
				setStatus({ type: "success", message: result.message });
				localStorage.removeItem(draftKey);
				if (result.data?.slug) {
					setValue("slug", result.data.slug);
				}
				if (!initialData) {
					if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
					redirectTimerRef.current = setTimeout(
						() => router.push("/admin/blog"),
						1200,
					);
				} else {
					router.refresh();
				}
			} else {
				setStatus({ type: "error", message: result.message });
			}
		} catch {
			setStatus({ type: "error", message: "An unexpected error occurred." });
		} finally {
			setIsSubmitting(false);
		}
	};

	// Metrics
	const wordCount = content
		? content.trim().split(/\s+/).filter(Boolean).length
		: 0;
	const readingTime = Math.ceil(wordCount / 200);
	const charCount = content ? content.length : 0;

	// Toolbar Handler
	const insertMarkdown = (syntax: string) => {
		const textarea = document.getElementById("content") as HTMLTextAreaElement;
		if (!textarea) return;

		const start = textarea.selectionStart;
		const end = textarea.selectionEnd;
		const text = textarea.value;
		const selectedText = text.substring(start, end);

		let replacement = "";
		let selectOffset = 0;
		let selectLength = 0;

		switch (syntax) {
			case "heading":
				replacement = `\n## ${selectedText || "Section Heading"}\n`;
				selectOffset = 4;
				selectLength = selectedText ? selectedText.length : 15;
				break;
			case "bold":
				replacement = `**${selectedText || "bold text"}**`;
				selectOffset = 2;
				selectLength = selectedText ? selectedText.length : 9;
				break;
			case "italic":
				replacement = `*${selectedText || "italic text"}*`;
				selectOffset = 1;
				selectLength = selectedText ? selectedText.length : 11;
				break;
			case "code":
				replacement = `\`${selectedText || "code"}\``;
				selectOffset = 1;
				selectLength = selectedText ? selectedText.length : 4;
				break;
			case "codeblock":
				replacement = `\n\`\`\`javascript\n${selectedText || "// code block"}\n\`\`\`\n`;
				selectOffset = 15;
				selectLength = selectedText ? selectedText.length : 13;
				break;
			case "link":
				replacement = `[${selectedText || "link text"}](https://example.com)`;
				selectOffset = 1;
				selectLength = selectedText ? selectedText.length : 9;
				break;
			case "list":
				replacement = `\n- ${selectedText || "list item"}`;
				selectOffset = 3;
				selectLength = selectedText ? selectedText.length : 9;
				break;
			case "ordered-list":
				replacement = `\n1. ${selectedText || "First item"}\n2. Second item\n`;
				selectOffset = 4;
				selectLength = selectedText ? selectedText.length : 10;
				break;
			case "quote":
				replacement = `\n> [!NOTE]\n> ${selectedText || "Key insight or takeaway"}\n`;
				selectOffset = 13;
				selectLength = selectedText ? selectedText.length : 24;
				break;
			case "table":
				replacement = `\n| Column 1 | Column 2 | Column 3 |\n| :--- | :---: | :---: |\n| Item 1 | Item 2 | Item 3 |\n`;
				selectOffset = 3;
				selectLength = 8;
				break;
			case "divider":
				replacement = `\n---\n`;
				selectOffset = 5;
				selectLength = 0;
				break;
			default:
				return;
		}

		const newContent =
			text.substring(0, start) + replacement + text.substring(end);
		setValue("content", newContent);

		setTimeout(() => {
			textarea.focus();
			textarea.setSelectionRange(
				start + selectOffset,
				start + selectOffset + selectLength,
			);
		}, 50);
	};

	const renderEditorInputs = () => (
		<div className="space-y-6">
			{/* Title Input */}
			<div className="space-y-2">
				<div className="flex justify-between items-center ml-1">
					<label
						htmlFor="title"
						className="text-xs font-semibold uppercase text-slate-700 tracking-wider flex items-center gap-2"
					>
						<Type className="w-3.5 h-3.5" /> Headline
					</label>
					{title.length > 0 && (
						<span
							className={`text-xs font-semibold uppercase tracking-wider ${
								title.length > 60 ? "text-amber-700" : "text-slate-600"
							}`}
						>
							{title.length} / 60 Chars {title.length > 60 && "(Too Long)"}
						</span>
					)}
				</div>
				<input
					id="title"
					{...register("title", { required: "Title is required" })}
					placeholder="Enter article title..."
					className="w-full bg-white border border-slate-200 rounded-xl px-5 py-3.5 font-bold text-xl focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all placeholder:text-slate-400 shadow-sm"
				/>
				{errors.title && (
					<p className="text-xs text-rose-700 font-semibold ml-1">
						{errors.title.message}
					</p>
				)}
			</div>

			<div className="grid grid-cols-1 gap-6">
				<div className="space-y-2">
					<label
						htmlFor="slug"
						className="text-xs font-semibold uppercase text-slate-700 tracking-wider flex items-center gap-2 ml-1"
					>
						<Globe className="w-3.5 h-3.5" /> Permalink
					</label>
					<div className="flex items-center">
						<span className="bg-slate-50 border border-r-0 border-slate-200 px-4 py-2.5 rounded-l-xl text-xs font-mono text-slate-600">
							/blog/
						</span>
						<input
							id="slug"
							{...register("slug")}
							placeholder="auto-generated"
							className="w-full bg-white border border-slate-200 rounded-r-xl px-4 py-2.5 font-mono text-xs focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all"
						/>
					</div>
				</div>

				<div className="space-y-2">
					<div className="flex justify-between items-center ml-1">
						<label
							htmlFor="description"
							className="text-xs font-semibold uppercase text-slate-700 tracking-wider"
						>
							Summary
						</label>
						{description.length > 0 && (
							<span
								className={`text-xs font-semibold uppercase tracking-wider ${
									description.length > 160 ? "text-amber-700" : "text-slate-600"
								}`}
							>
								{description.length} / 160 Chars{" "}
								{description.length > 160 && "(Too Long)"}
							</span>
						)}
					</div>
					<textarea
						id="description"
						{...register("description", {
							required: "Description is required",
						})}
						rows={2}
						placeholder="Brief overview..."
						className="w-full bg-white border border-slate-200 rounded-xl px-5 py-3 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all resize-none shadow-sm"
					/>
					{errors.description && (
						<p className="text-xs text-rose-700 font-semibold ml-1">
							{errors.description.message}
						</p>
					)}
				</div>
			</div>

			<div className="space-y-2">
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ml-1">
					<label
						htmlFor="content"
						className="text-xs font-semibold uppercase text-slate-700 tracking-wider flex items-center gap-2"
					>
						<FileText className="w-3.5 h-3.5" /> Content (Markdown)
					</label>

					<div className="flex flex-wrap items-center gap-0.5 bg-slate-100 p-0.5 border border-slate-200 rounded-lg">
						<button
							type="button"
							onClick={() => insertMarkdown("heading")}
							aria-label="Insert heading 2"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Heading 2"
						>
							<Heading2 className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("bold")}
							aria-label="Insert bold text"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Bold Text"
						>
							<Bold className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("italic")}
							aria-label="Insert italic text"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Italic Text"
						>
							<Italic className="w-3.5 h-3.5" />
						</button>
						<div className="w-px h-4 bg-slate-200 mx-0.5" />
						<button
							type="button"
							onClick={() => insertMarkdown("code")}
							aria-label="Insert inline code"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Inline Code"
						>
							<Code className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("codeblock")}
							aria-label="Insert code block"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Code Block"
						>
							<FileText className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("link")}
							aria-label="Insert hyperlink"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Hyperlink"
						>
							<LinkIcon className="w-3.5 h-3.5" />
						</button>
						<div className="w-px h-4 bg-slate-200 mx-0.5" />
						<button
							type="button"
							onClick={() => insertMarkdown("list")}
							aria-label="Insert bullet list"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Bullet List"
						>
							<List className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("ordered-list")}
							aria-label="Insert numbered list"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Numbered List"
						>
							<ListOrdered className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("quote")}
							aria-label="Insert callout note"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Callout Note [!NOTE]"
						>
							<Quote className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("table")}
							aria-label="Insert markdown table"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Insert Table"
						>
							<Table className="w-3.5 h-3.5" />
						</button>
						<button
							type="button"
							onClick={() => insertMarkdown("divider")}
							aria-label="Insert section divider"
							className="min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center hover:bg-white hover:text-slate-900 rounded text-slate-600 transition-[background-color,color] cursor-pointer"
							title="Section Divider"
						>
							<Minus className="w-3.5 h-3.5" />
						</button>
					</div>
				</div>

				<textarea
					id="content"
					{...register("content", {
						required: "Content is required",
					})}
					rows={editorMode === "split" ? 14 : 18}
					placeholder="# Your story starts here..."
					className="w-full bg-white border border-slate-200 rounded-2xl px-6 py-6 font-mono text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all leading-relaxed shadow-sm"
				/>
				{errors.content && (
					<p className="text-xs text-rose-700 font-semibold ml-1">
						{errors.content.message}
					</p>
				)}

				<div className="flex flex-wrap items-center gap-4 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600">
					<div>
						Words: <span className="text-slate-900">{wordCount}</span>
					</div>
					<div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
					<div>
						Characters: <span className="text-slate-900">{charCount}</span>
					</div>
					<div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
					<div>
						Est. Read Time:{" "}
						<span className="text-slate-900">{readingTime} min</span>
					</div>
				</div>
			</div>
		</div>
	);

	const renderPreviewPane = () => (
		<div className="bg-white border border-slate-200 p-8 sm:p-12 rounded-3xl shadow-sm min-h-[500px] max-h-[800px] overflow-y-auto">
			{editorMode !== "split" && (
				<h2 className="text-3xl! sm:text-4xl! font-bold mb-8 border-b border-slate-100 pb-6 leading-tight tracking-tight text-slate-950">
					{title || "Untitled"}
				</h2>
			)}
			<BlogContent content={content || "*Empty content*"} />
		</div>
	);

	const renderSidebarSettings = () => (
		<>
			<div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-6 shadow-sm">
				<div className="flex items-center gap-2 text-slate-900 mb-2">
					<Layout className="w-4 h-4 text-blue-600" />
					<h2 className="text-xs font-bold uppercase tracking-widest">
						Post Settings
					</h2>
				</div>

				<div className="space-y-2">
					<label
						htmlFor="category"
						className="text-xs font-semibold uppercase text-slate-600 ml-1 flex items-center gap-2"
					>
						<Tag className="w-3 h-3" /> Category
					</label>
					<FormCategorySelect
						value={watch("category") || "General"}
						onChange={(newCategory) =>
							setValue("category", newCategory, {
								shouldValidate: true,
								shouldDirty: true,
							})
						}
					/>
				</div>

				<div className="space-y-2">
					<label
						htmlFor="image_url"
						className="text-xs font-semibold uppercase text-slate-600 ml-1 flex items-center gap-2"
					>
						<ImageIcon className="w-3 h-3" /> Cover Image URL
					</label>
					<input
						id="image_url"
						{...register("image_url", {
							validate: (val) =>
								!val ||
								val.trim() === "" ||
								isSafeImageUrl(val) ||
								"Use an https:// URL or relative / path",
						})}
						placeholder="https://images.unsplash.com/..."
						className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 font-mono text-xs text-slate-700 focus:outline-none focus:border-blue-500 transition-all"
					/>
					{errors.image_url && (
						<p className="text-xs text-rose-700 font-semibold ml-1">
							{errors.image_url.message}
						</p>
					)}
					{isSafeImageUrl(imageUrl) && (
						<div className="mt-2 relative aspect-video rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50 flex items-center justify-center">
							<img
								src={imageUrl}
								alt="Cover Preview"
								className="w-full h-full object-cover"
								onError={(e) => {
									e.currentTarget.style.display = "none";
								}}
							/>
						</div>
					)}
				</div>

				<div className="space-y-2">
					<label
						htmlFor="date"
						className="text-xs font-semibold uppercase text-slate-600 ml-1 flex items-center gap-2"
					>
						<Calendar className="w-3 h-3" /> Publish Date
					</label>
					<input
						id="date"
						type="date"
						{...register("date")}
						className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 font-semibold text-xs text-slate-700 focus:outline-none focus:border-blue-500"
					/>
				</div>

				<div className="flex items-center justify-between p-4 bg-blue-50/50 border border-blue-100 rounded-xl group hover:border-blue-200 transition-colors">
					<div className="space-y-0.5">
						<label
							htmlFor="is_headline"
							className="text-xs font-bold uppercase text-blue-950 block tracking-tight flex items-center gap-1.5 text-left"
						>
							<Star className="w-3.5 h-3.5" /> Featured Story
						</label>
						<span className="text-blue-700 font-medium text-xs block mt-0.5 text-left">
							Mark as headline
						</span>
					</div>
					<label className="relative inline-flex items-center cursor-pointer select-none">
						<input
							id="is_headline"
							type="checkbox"
							{...register("is_headline")}
							className="sr-only peer"
						/>
						<div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
					</label>
				</div>

				<div className="flex items-center justify-between p-4 bg-amber-50/50 border border-amber-100 rounded-xl group hover:border-amber-200 transition-colors">
					<div className="space-y-0.5">
						<label
							htmlFor="is_private"
							className="text-xs font-bold uppercase text-amber-950 block tracking-tight flex items-center gap-1.5 text-left"
						>
							<Lock className="w-3.5 h-3.5 text-amber-700" /> PIN Protection
						</label>
						<span className="text-amber-800 font-medium text-xs block mt-0.5 text-left">
							Requires authenticator PIN
						</span>
					</div>
					<label className="relative inline-flex items-center cursor-pointer select-none">
						<input
							id="is_private"
							type="checkbox"
							{...register("is_private")}
							className="sr-only peer"
						/>
						<div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
					</label>
				</div>

				<div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-xl group hover:border-emerald-200 transition-colors">
					<div className="space-y-0.5">
						<label
							htmlFor="published"
							className="text-xs font-bold uppercase text-slate-900 block tracking-tight text-left"
						>
							Public Visibility
						</label>
						<span className="text-slate-600 font-medium text-xs block mt-0.5 text-left">
							Visible on public blog
						</span>
					</div>
					<label className="relative inline-flex items-center cursor-pointer select-none">
						<input
							id="published"
							type="checkbox"
							{...register("published")}
							className="sr-only peer"
						/>
						<div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
					</label>
				</div>
			</div>

			<div className="p-5 bg-blue-50 border border-blue-100 rounded-2xl shadow-sm">
				<h3 className="text-xs font-bold uppercase text-blue-800 flex items-center gap-2 mb-2">
					<AlertCircle className="w-3.5 h-3.5" /> Headline Note
				</h3>
				<p className="text-xs text-blue-800 font-medium leading-relaxed">
					Headlines appear first on the blog index. Include a cover image for
					featured posts.
				</p>
			</div>
		</>
	);

	return (
		<div className="text-slate-900">
			<form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl px-4 py-3 shadow-xs">
					<fieldset className="flex items-center gap-1 bg-slate-100 p-1 border border-slate-200 rounded-xl">
						<legend className="sr-only">Editor view mode</legend>
						<button
							type="button"
							aria-pressed={editorMode === "edit"}
							onClick={() => setEditorMode("edit")}
							className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-[background-color,color,border-color] cursor-pointer ${
								editorMode === "edit"
									? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<Edit3 className="w-3.5 h-3.5 inline mr-1.5" /> Edit
						</button>
						<button
							type="button"
							aria-pressed={editorMode === "split"}
							onClick={() => setEditorMode("split")}
							className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-[background-color,color,border-color] cursor-pointer hidden lg:inline-flex lg:items-center ${
								editorMode === "split"
									? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<Layout className="w-3.5 h-3.5 mr-1.5" /> Split
						</button>
						<button
							type="button"
							aria-pressed={editorMode === "preview"}
							onClick={() => setEditorMode("preview")}
							className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-[background-color,color,border-color] cursor-pointer ${
								editorMode === "preview"
									? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
									: "text-slate-600 hover:text-slate-900"
							}`}
						>
							<Eye className="w-3.5 h-3.5 inline mr-1.5" /> Preview
						</button>
					</fieldset>

					<button
						type="submit"
						disabled={isSubmitting}
						className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-slate-800 transition-[background-color] shadow-xs disabled:opacity-70 active:scale-95 cursor-pointer"
					>
						{isSubmitting ? (
							<Loader2 className="w-3.5 h-3.5 animate-spin" />
						) : (
							<Save className="w-3.5 h-3.5" />
						)}
						Save Changes
					</button>
				</div>

				<AnimatePresence>
					{draftAvailable && (
						<motion.div
							initial={reduceMotion ? false : { opacity: 0, y: -10 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0 }}
							className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border bg-amber-50 text-amber-900 border-amber-200 shadow-sm"
						>
							<div className="flex items-center gap-3">
								<AlertCircle className="w-5 h-5 text-amber-700 shrink-0" />
								<div>
									<p className="text-xs font-bold uppercase tracking-wider text-amber-900">
										Unsaved draft detected
									</p>
									<p className="text-xs text-amber-800 font-medium mt-0.5">
										Saved on{" "}
										{new Intl.DateTimeFormat("en-US", {
											dateStyle: "medium",
											timeStyle: "short",
										}).format(new Date(draftAvailable.savedAt))}
									</p>
								</div>
							</div>
							<div className="flex items-center gap-2 shrink-0">
								<button
									type="button"
									onClick={restoreDraft}
									className="min-h-11 px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs uppercase tracking-wider rounded-lg shadow-sm transition-all cursor-pointer"
								>
									Restore Draft
								</button>
								<button
									type="button"
									onClick={discardDraft}
									className="min-h-11 px-4 py-2 bg-white border border-amber-300 text-amber-800 hover:bg-amber-100/70 font-semibold text-xs uppercase tracking-wider rounded-lg shadow-sm transition-all cursor-pointer"
								>
									Discard
								</button>
							</div>
						</motion.div>
					)}
				</AnimatePresence>

				<AnimatePresence>
					{status && (
						<motion.div
							initial={reduceMotion ? false : { opacity: 0, y: -10 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0 }}
							className={`p-4 rounded-xl flex items-center gap-3 border ${
								status.type === "success"
									? "bg-emerald-50 text-emerald-800 border-emerald-200"
									: "bg-rose-50 text-rose-800 border-rose-200"
							}`}
						>
							{status.type === "success" ? (
								<CheckCircle className="w-5 h-5" />
							) : (
								<AlertCircle className="w-5 h-5" />
							)}
							<p className="text-xs font-semibold">{status.message}</p>
						</motion.div>
					)}
				</AnimatePresence>

				<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
					{/* Main Editor Area */}
					<div
						className={`${editorMode === "split" ? "lg:col-span-12" : "lg:col-span-8"} space-y-6`}
					>
						<AnimatePresence mode="wait">
							{editorMode === "split" ? (
								<motion.div
									key="split"
									initial={reduceMotion ? false : { opacity: 0 }}
									animate={{ opacity: 1 }}
									className="grid grid-cols-1 lg:grid-cols-2 gap-8"
								>
									{/* Left - Editor Pane */}
									<div className="space-y-6">{renderEditorInputs()}</div>
									{/* Right - Preview Pane */}
									<div className="space-y-6">{renderPreviewPane()}</div>
								</motion.div>
							) : editorMode === "preview" ? (
								<motion.div
									key="preview"
									initial={reduceMotion ? false : { opacity: 0 }}
									animate={{ opacity: 1 }}
								>
									{renderPreviewPane()}
								</motion.div>
							) : (
								<motion.div
									key="editor"
									initial={reduceMotion ? false : { opacity: 0 }}
									animate={{ opacity: 1 }}
									className="space-y-6"
								>
									{renderEditorInputs()}
								</motion.div>
							)}
						</AnimatePresence>
					</div>

					{/* Sidebar */}
					<div
						className={`${editorMode === "split" ? "lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-6 mt-8" : "lg:col-span-4 space-y-6"}`}
					>
						{renderSidebarSettings()}
					</div>
				</div>
			</form>
		</div>
	);
}
