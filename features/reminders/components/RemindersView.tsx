"use client";

import { useState, useTransition, useMemo, useRef, useEffect } from "react";
import type { Reminder, DueDatePreset } from "../types";
import { addReminder, deleteReminder } from "../actions";
import {
	formatReminderDueDate,
	isReminderOverdue,
	parseReminderText,
	resolveClientTargetIso,
} from "../utils";
import {
	Bell,
	Check,
	Trash2,
	Plus,
	Loader2,
	ChevronRight,
	ArrowLeft,
	Search,
	X,
	Calendar as CalendarIcon,
	AlertCircle,
	Copy,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Link from "next/link";

function sortByDueDate(list: Reminder[]): Reminder[] {
	return [...list].sort((a, b) => {
		const ta = new Date(a.dueDate).getTime();
		const tb = new Date(b.dueDate).getTime();
		if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
		if (Number.isNaN(ta)) return 1;
		if (Number.isNaN(tb)) return -1;
		return ta - tb;
	});
}

function LinkifiedItemText({ text }: { text: string }) {
	const segments = useMemo(() => parseReminderText(text), [text]);

	return (
		<span className="leading-relaxed">
			{segments.map((seg, index) => {
				if (seg.type === "text") {
					return (
						<span key={`text-${index}-${seg.value.slice(0, 8)}`}>
							{seg.value}
						</span>
					);
				}

				return (
					<a
						key={`url-${index}-${seg.href}`}
						href={seg.href}
						target="_blank"
						rel="noopener noreferrer"
						onClick={(e) => e.stopPropagation()}
						className="inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200/80 text-slate-800 hover:text-slate-950 font-mono text-xs font-semibold border border-slate-200/80 transition-colors !no-underline"
						title={seg.href}
					>
						<span>{seg.label}</span>
					</a>
				);
			})}
		</span>
	);
}

export default function RemindersView({
	initialReminders,
}: {
	initialReminders: Reminder[];
}) {
	const reduceMotion = useReducedMotion();
	const [reminders, setReminders] = useState<Reminder[]>(initialReminders);
	const [text, setText] = useState("");
	const [duePreset, setDuePreset] = useState<DueDatePreset>("today");
	const [customDate, setCustomDate] = useState("");
	const [showCustomPicker, setShowCustomPicker] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [isPending, startTransition] = useTransition();

	const [recentlyCompleted, setRecentlyCompleted] = useState<Reminder | null>(
		null,
	);
	const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
		new Map(),
	);
	const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [copiedId, setCopiedId] = useState<string | null>(null);

	useEffect(() => {
		setReminders(initialReminders);
	}, [initialReminders]);

	useEffect(() => {
		const pendingMap = pendingDeletesRef.current;
		return () => {
			if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
			for (const [id, timer] of pendingMap.entries()) {
				clearTimeout(timer);
				pendingMap.delete(id);
				void deleteReminder(id);
			}
		};
	}, []);

	const charsLeft = 150 - text.length;

	const handleAdd = () => {
		if (!text.trim() || isPending) return;
		setErrorMsg(null);

		const targetIso = resolveClientTargetIso(duePreset, customDate);

		startTransition(async () => {
			try {
				const { success, reminder } = await addReminder(text, targetIso);
				if (success && reminder) {
					setReminders((prev) => sortByDueDate([...prev, reminder]));
					setText("");
					setDuePreset("today");
					setShowCustomPicker(false);
					setCustomDate("");
				}
			} catch (err) {
				setErrorMsg(
					err instanceof Error ? err.message : "Could not save reminder.",
				);
			}
		});
	};

	const handleComplete = (reminder: Reminder) => {
		setErrorMsg(null);
		setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
		setRecentlyCompleted(reminder);

		const existingTimer = pendingDeletesRef.current.get(reminder.id);
		if (existingTimer) clearTimeout(existingTimer);

		const timer = setTimeout(() => {
			pendingDeletesRef.current.delete(reminder.id);
			setRecentlyCompleted((curr) => (curr?.id === reminder.id ? null : curr));
			startTransition(async () => {
				try {
					await deleteReminder(reminder.id);
				} catch {
					setReminders((prev) => sortByDueDate([...prev, reminder]));
					setErrorMsg("Could not complete reminder. Restored to list.");
				}
			});
		}, 3500);

		pendingDeletesRef.current.set(reminder.id, timer);
	};

	const handleUndo = () => {
		if (!recentlyCompleted) return;
		const timer = pendingDeletesRef.current.get(recentlyCompleted.id);
		if (timer) {
			clearTimeout(timer);
			pendingDeletesRef.current.delete(recentlyCompleted.id);
		}
		const restored = recentlyCompleted;
		setRecentlyCompleted(null);
		setReminders((prev) => sortByDueDate([...prev, restored]));
	};

	const handleDirectDelete = (reminder: Reminder, e: React.MouseEvent) => {
		e.stopPropagation();
		setErrorMsg(null);
		const pendingTimer = pendingDeletesRef.current.get(reminder.id);
		if (pendingTimer) {
			clearTimeout(pendingTimer);
			pendingDeletesRef.current.delete(reminder.id);
		}
		setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
		startTransition(async () => {
			try {
				await deleteReminder(reminder.id);
			} catch {
				setReminders((prev) => sortByDueDate([...prev, reminder]));
				setErrorMsg("Could not delete reminder. Restored to list.");
			}
		});
	};

	const handleCopyText = async (reminder: Reminder, e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await navigator.clipboard.writeText(reminder.text);
			setCopiedId(reminder.id);
			if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
			copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
		} catch {
			setErrorMsg("Clipboard permission unavailable.");
		}
	};

	const filteredReminders = useMemo(() => {
		const base = !searchQuery.trim()
			? reminders
			: reminders.filter((r) =>
					r.text.toLowerCase().includes(searchQuery.toLowerCase()),
				);
		return sortByDueDate(base);
	}, [reminders, searchQuery]);

	const activeCount = reminders.length;
	const overdueCount = useMemo(
		() => reminders.filter((r) => isReminderOverdue(r.dueDate)).length,
		[reminders],
	);

	return (
		<div className="w-full space-y-6 sm:space-y-7 max-w-4xl mx-auto">
			<div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs">
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
					<div className="flex items-start gap-3.5 sm:gap-4">
						<div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center shrink-0 shadow-2xs text-amber-600">
							<Bell className="w-5 h-5 sm:w-6 sm:h-6" />
						</div>
						<div className="space-y-1">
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
									className="w-3.5 h-3.5 text-slate-500 shrink-0"
									aria-hidden="true"
								/>
								<span className="text-slate-900 font-bold">
									Quick Reminders
								</span>
							</nav>
							<h1 className="text-2xl! sm:text-3xl! font-bold text-slate-900 tracking-tight leading-tight">
								Quick Reminders
							</h1>
							<p className="text-xs sm:text-sm text-slate-600 max-w-lg leading-relaxed">
								Straightforward reminders and due-date tracking.
							</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
						<span className="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs font-bold text-slate-700">
							<span>{activeCount} Active</span>
							{overdueCount > 0 && (
								<span className="px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono font-bold">
									{overdueCount} Overdue
								</span>
							)}
						</span>

						<Link
							href="/admin"
							className="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 hover:text-slate-950 font-semibold text-xs uppercase tracking-wider rounded-xl shadow-2xs transition-[background-color,color] active:scale-95 cursor-pointer !no-underline group"
						>
							<ArrowLeft className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-900 group-hover:-translate-x-0.5 transition-transform" />
							<span>Admin Hub</span>
						</Link>
					</div>
				</div>
			</div>

			{errorMsg && (
				<div
					role="alert"
					className="bg-white rounded-2xl border border-slate-200/80 border-l-4 border-l-rose-600 p-4 shadow-xs flex items-center justify-between gap-3"
				>
					<div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-rose-800">
						<AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
						<span>{errorMsg}</span>
					</div>
					<button
						type="button"
						onClick={() => setErrorMsg(null)}
						aria-label="Dismiss error"
						className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
					>
						<X className="w-4 h-4" />
					</button>
				</div>
			)}

			<form
				onSubmit={(e) => {
					e.preventDefault();
					handleAdd();
				}}
				className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs p-3.5 sm:p-4 space-y-3"
			>
				<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
					<div className="relative flex-1">
						<input
							type="text"
							aria-label="Reminder text"
							value={text}
							onChange={(e) => setText(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && e.nativeEvent.isComposing) {
									e.preventDefault();
								}
							}}
							placeholder="Remind me to... (e.g. check index flows or reply to client)"
							className="w-full min-h-11 pl-3.5 pr-16 py-2.5 bg-slate-50/80 focus:bg-white border border-slate-200/80 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none transition-all shadow-inner"
							maxLength={150}
						/>
						<span
							className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold ${
								charsLeft <= 20 ? "text-amber-800" : "text-slate-600"
							}`}
						>
							{charsLeft}
							<span className="sr-only"> characters remaining</span>
						</span>
					</div>

					<button
						type="submit"
						disabled={!text.trim() || isPending}
						className="min-h-11 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold rounded-xl transition-[background-color,transform] shadow-xs active:scale-95 cursor-pointer touch-manipulation shrink-0"
					>
						{isPending ? (
							<Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
						) : (
							<Plus className="w-3.5 h-3.5 text-white" />
						)}
						<span>Add Reminder</span>
					</button>
				</div>

				<fieldset className="flex flex-wrap items-center gap-1.5 pt-0.5 border-0 p-0 m-0">
					<legend className="sr-only">Due date preset</legend>
					<span className="text-xs font-semibold uppercase tracking-wider text-slate-600 mr-1 hidden sm:inline">
						Due:
					</span>

					<button
						type="button"
						aria-pressed={duePreset === "today" && !showCustomPicker}
						onClick={() => {
							setDuePreset("today");
							setShowCustomPicker(false);
						}}
						className={`min-h-11 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
							duePreset === "today" && !showCustomPicker
								? "bg-slate-900 text-white shadow-2xs"
								: "bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 border border-slate-200/60"
						}`}
					>
						Today
					</button>

					<button
						type="button"
						aria-pressed={duePreset === "tomorrow" && !showCustomPicker}
						onClick={() => {
							setDuePreset("tomorrow");
							setShowCustomPicker(false);
						}}
						className={`min-h-11 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
							duePreset === "tomorrow" && !showCustomPicker
								? "bg-slate-900 text-white shadow-2xs"
								: "bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 border border-slate-200/60"
						}`}
					>
						Tomorrow
					</button>

					<button
						type="button"
						aria-pressed={duePreset === "week" && !showCustomPicker}
						onClick={() => {
							setDuePreset("week");
							setShowCustomPicker(false);
						}}
						className={`min-h-11 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
							duePreset === "week" && !showCustomPicker
								? "bg-slate-900 text-white shadow-2xs"
								: "bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 border border-slate-200/60"
						}`}
					>
						In 1 Week
					</button>

					<button
						type="button"
						aria-pressed={showCustomPicker || duePreset === "custom"}
						onClick={() => {
							setShowCustomPicker((prev) => !prev);
							setDuePreset("custom");
						}}
						className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
							showCustomPicker || duePreset === "custom"
								? "bg-slate-900 text-white shadow-2xs"
								: "bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 border border-slate-200/60"
						}`}
					>
						<CalendarIcon className="w-3.5 h-3.5" />
						<span>{customDate ? customDate : "Pick Date"}</span>
					</button>

					{showCustomPicker && (
						<input
							type="date"
							aria-label="Custom due date"
							value={customDate}
							onChange={(e) => {
								setCustomDate(e.target.value);
								setDuePreset("custom");
							}}
							className="min-h-11 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-white border border-slate-300 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/20 shadow-2xs"
						/>
					)}
				</fieldset>
			</form>

			{reminders.length > 0 && (
				<div className="flex flex-wrap items-center justify-between gap-3 px-1">
					<div className="relative flex-1 min-w-48 max-w-xs group">
						<Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10 group-focus-within:text-slate-900 transition-colors" />
						<input
							type="text"
							aria-label="Search reminders"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder="Search reminders..."
							className="w-full min-h-11 pl-9 pr-10 py-2 bg-white border border-slate-200/80 focus:border-slate-400 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-500 focus:outline-none shadow-2xs transition-all"
						/>
						{searchQuery && (
							<button
								type="button"
								onClick={() => setSearchQuery("")}
								aria-label="Clear search"
								className="absolute right-1 top-1/2 -translate-y-1/2 min-w-9 min-h-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
							>
								<X className="w-3.5 h-3.5" />
							</button>
						)}
					</div>

					<span className="text-xs text-slate-600 font-medium shrink-0">
						{filteredReminders.length} of {reminders.length} items
					</span>
				</div>
			)}

			{filteredReminders.length === 0 ? (
				<div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center shadow-xs space-y-3">
					<div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600 mx-auto shadow-2xs">
						<Bell className="w-5 h-5" />
					</div>
					<div className="space-y-1">
						<h2 className="text-base font-bold text-slate-900">
							{searchQuery
								? "No matching reminders found"
								: "No active reminders"}
						</h2>
						<p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto">
							{searchQuery
								? "Try a different search query or clear the filter."
								: "Add an item above to keep track of tasks with target due dates."}
						</p>
					</div>
					{searchQuery && (
						<button
							type="button"
							onClick={() => setSearchQuery("")}
							className="mt-2 min-h-11 px-4 text-xs font-bold text-slate-800 hover:text-slate-950 underline cursor-pointer"
						>
							Clear Search
						</button>
					)}
				</div>
			) : (
				<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
					<AnimatePresence initial={false}>
						{filteredReminders.map((reminder) => {
							const { label: dueLabel, status: dueStatus } =
								formatReminderDueDate(reminder.dueDate);
							const isCopied = copiedId === reminder.id;

							return (
								<motion.div
									key={reminder.id}
									layout="position"
									initial={reduceMotion ? false : { opacity: 0, y: -8 }}
									animate={{ opacity: 1, y: 0 }}
									exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
									transition={{ duration: 0.18 }}
									className="group p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4"
								>
									<div className="flex items-start gap-2 min-w-0 flex-1">
										<button
											type="button"
											onClick={() => handleComplete(reminder)}
											className="relative -ml-2 -mt-2 min-w-11 min-h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 touch-manipulation group/check"
											title="Mark as completed"
											aria-label={`Complete reminder: ${reminder.text}`}
										>
											<div className="w-5 h-5 rounded-full border-2 border-slate-400 group-hover/check:border-emerald-600 group-hover/check:bg-emerald-50 flex items-center justify-center text-emerald-700 transition-all shadow-2xs">
												<Check className="w-3 h-3 opacity-0 group-hover/check:opacity-100 transition-opacity" />
											</div>
										</button>

										<div className="min-w-0 flex-1 pt-0.5">
											<div className="text-sm font-semibold text-slate-800 leading-snug break-words">
												<LinkifiedItemText text={reminder.text} />
											</div>
										</div>
									</div>

									<div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-2 pl-9 sm:pl-0 shrink-0">
										<span
											className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border shadow-2xs ${
												dueStatus === "overdue"
													? "bg-rose-50 border-rose-200/90 text-rose-700"
													: dueStatus === "today"
														? "bg-amber-50 border-amber-200/90 text-amber-800"
														: "bg-slate-50 border-slate-200/80 text-slate-700"
											}`}
										>
											{dueStatus === "overdue" ? (
												<AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
											) : (
												<CalendarIcon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
											)}
											<span>{dueLabel}</span>
										</span>

										<div className="flex items-center gap-1">
											<button
												type="button"
												onClick={(e) => handleCopyText(reminder, e)}
												className="min-w-11 min-h-11 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all active:scale-90 cursor-pointer touch-manipulation"
												title="Copy note text"
												aria-label={`Copy note: ${reminder.text}`}
											>
												{isCopied ? (
													<Check className="w-4 h-4 text-emerald-700" />
												) : (
													<Copy className="w-4 h-4" />
												)}
											</button>

											<button
												type="button"
												onClick={(e) => handleDirectDelete(reminder, e)}
												className="min-w-11 min-h-11 flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all active:scale-90 cursor-pointer touch-manipulation"
												title="Delete reminder"
												aria-label={`Delete reminder: ${reminder.text}`}
											>
												<Trash2 className="w-4 h-4" />
											</button>
										</div>
									</div>
								</motion.div>
							);
						})}
					</AnimatePresence>
				</div>
			)}

			<AnimatePresence>
				{recentlyCompleted && (
					<motion.div
						role="status"
						aria-live="polite"
						initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 12 }}
						className="fixed bottom-24 left-1/2 -translate-x-1/2 w-auto px-4 py-1.5 bg-slate-900 text-white rounded-2xl font-bold shadow-2xl z-[100] flex items-center gap-3 border border-slate-800"
					>
						<div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
							<Check className="w-4 h-4 text-emerald-400 shrink-0" />
							<span>Reminder completed</span>
						</div>
						<div className="h-4 w-px bg-slate-700" />
						<button
							type="button"
							onClick={handleUndo}
							className="min-h-11 px-2 text-xs font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer active:scale-95"
						>
							Undo
						</button>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
