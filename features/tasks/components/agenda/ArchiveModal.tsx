"use client";

import {
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
	useTransition,
} from "react";
import {
	Archive,
	X,
	RotateCcw,
	Trash2,
	Search,
	Loader2,
	Inbox,
} from "lucide-react";
import type { Task } from "@/features/tasks/types";
import {
	getArchivedTasks,
	unarchiveTask,
	deleteTask,
} from "@/features/tasks/actions/server-actions";
import { useToast } from "@/features/tasks/components/shared/Toast";
import { format, parseISO } from "date-fns";
import CustomModal from "@/features/shared/components/CustomModal";

interface ArchiveModalProps {
	isOpen: boolean;
	onClose: () => void;
}

export default function ArchiveModal({ isOpen, onClose }: ArchiveModalProps) {
	const [tasks, setTasks] = useState<Task[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [deleteTarget, setDeleteTarget] = useState<{
		id: string;
		title: string;
	} | null>(null);
	const [isPending, startTransition] = useTransition();
	const { showSuccess, showError } = useToast();
	const titleId = useId();
	const modalRef = useRef<HTMLDivElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);

	const loadArchived = useCallback(async () => {
		setIsLoading(true);
		try {
			const data = await getArchivedTasks();
			setTasks(data);
		} catch (err) {
			console.error("Failed to load archived tasks:", err);
			showError("Failed to load archived tasks.");
		} finally {
			setIsLoading(false);
		}
	}, [showError]);

	useEffect(() => {
		if (!isOpen) return;

		void loadArchived();
		const previousFocus = document.activeElement as HTMLElement | null;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		const focusTimer = window.requestAnimationFrame(() => {
			closeButtonRef.current?.focus();
		});

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !deleteTarget) {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);

		return () => {
			window.cancelAnimationFrame(focusTimer);
			window.removeEventListener("keydown", handleKeyDown);
			document.body.style.overflow = previousOverflow;
			previousFocus?.focus();
		};
	}, [isOpen, onClose, deleteTarget, loadArchived]);

	const handleKeyDownTrap = useCallback((e: React.KeyboardEvent) => {
		if (e.key !== "Tab" || !modalRef.current) return;
		const focusable = modalRef.current.querySelectorAll<HTMLElement>(
			'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
		);
		if (focusable.length === 0) return;

		const first = focusable[0];
		const last = focusable[focusable.length - 1];

		if (e.shiftKey && document.activeElement === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && document.activeElement === last) {
			e.preventDefault();
			first.focus();
		}
	}, []);

	if (!isOpen) return null;

	const filteredTasks = tasks.filter(
		(t) =>
			t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
			Boolean(t.category?.toLowerCase().includes(searchQuery.toLowerCase())),
	);

	const handleRestore = (taskId: string, title: string) => {
		startTransition(async () => {
			try {
				await unarchiveTask(taskId);
				setTasks((prev) => prev.filter((t) => t.id !== taskId));
				showSuccess(`Restored "${title}"`, "Task moved back to active agenda.");
			} catch (err) {
				console.error(err);
				showError("Failed to restore task.");
			}
		});
	};

	const handleDeleteForever = (taskId: string, title: string) => {
		setDeleteTarget({ id: taskId, title });
	};

	const confirmDeleteForever = () => {
		if (!deleteTarget) return;
		const { id: taskId } = deleteTarget;
		setDeleteTarget(null);

		startTransition(async () => {
			try {
				await deleteTask(taskId);
				setTasks((prev) => prev.filter((t) => t.id !== taskId));
				showSuccess("Task deleted permanently.");
			} catch (err) {
				console.error(err);
				showError("Failed to delete task.");
			}
		});
	};

	return (
		<div
			ref={modalRef}
			role="dialog"
			aria-modal="true"
			aria-labelledby={titleId}
			onKeyDown={handleKeyDownTrap}
			className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
		>
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
				<div className="p-6 border-b border-slate-100 flex items-center justify-between gap-3">
					<div className="flex items-center gap-3">
						<div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700 shrink-0">
							<Archive className="w-5 h-5" aria-hidden="true" />
						</div>
						<div>
							<h2
								id={titleId}
								className="text-lg! font-bold text-slate-900 tracking-tight"
							>
								Archived Objectives
							</h2>
							<p className="text-xs text-slate-600 font-medium">
								Review, restore, or permanently remove archived tasks.
							</p>
						</div>
					</div>
					<button
						ref={closeButtonRef}
						type="button"
						onClick={onClose}
						className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
						aria-label="Close modal"
					>
						<X className="w-5 h-5" aria-hidden="true" />
					</button>
				</div>

				<div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center gap-3">
					<div className="relative flex-1">
						<Search
							className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10"
							aria-hidden="true"
						/>
						<input
							type="text"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder="Search archived tasks..."
							aria-label="Search archived tasks"
							className="w-full min-h-11 pl-9 pr-3 py-1.5 bg-white border border-slate-200/80 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
						/>
					</div>
					<span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 px-2.5 py-1.5 bg-white rounded-lg border border-slate-200/80 shrink-0">
						{tasks.length} total
					</span>
				</div>

				<div className="p-6 overflow-y-auto flex-1 space-y-3">
					{isLoading ? (
						<div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-600">
							<Loader2
								className="w-6 h-6 animate-spin text-slate-600"
								aria-hidden="true"
							/>
							<p className="text-xs font-semibold uppercase tracking-wider">
								Loading archived tasks...
							</p>
						</div>
					) : filteredTasks.length === 0 ? (
						<div className="py-16 text-center border-2 border-dashed border-slate-200/80 rounded-2xl p-6">
							<Inbox
								className="w-10 h-10 text-slate-400 mx-auto mb-2"
								aria-hidden="true"
							/>
							<p className="text-xs font-bold uppercase tracking-wider text-slate-700">
								No archived tasks found
							</p>
							<p className="text-xs text-slate-600 mt-0.5">
								{searchQuery
									? "Try a different search query."
									: "Your archive is currently clear."}
							</p>
						</div>
					) : (
						filteredTasks.map((task) => (
							<div
								key={task.id}
								className="p-4 rounded-2xl border border-slate-200/80 hover:border-slate-300 bg-white shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
							>
								<div className="min-w-0 flex-1">
									<h3 className="text-sm font-bold text-slate-900 truncate">
										{task.title}
									</h3>
									<div className="flex flex-wrap items-center gap-2 mt-1">
										{task.category && (
											<span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md">
												{task.category}
											</span>
										)}
										<span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md">
											{task.priority}
										</span>
										{task.archived_at && (
											<span className="text-[11px] text-slate-600 font-medium">
												Archived{" "}
												{format(parseISO(task.archived_at), "dd MMM yyyy")}
											</span>
										)}
									</div>
								</div>

								<div className="flex items-center gap-2 shrink-0">
									<button
										type="button"
										onClick={() => handleRestore(task.id, task.title)}
										disabled={isPending}
										className="min-h-11 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
										title="Restore to active agenda"
									>
										<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />{" "}
										Restore
									</button>
									<button
										type="button"
										onClick={() => handleDeleteForever(task.id, task.title)}
										disabled={isPending}
										aria-label={`Delete ${task.title} forever`}
										className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
										title="Delete forever"
									>
										<Trash2 className="w-4 h-4" aria-hidden="true" />
									</button>
								</div>
							</div>
						))
					)}
				</div>
			</div>

			<CustomModal
				isOpen={!!deleteTarget}
				onClose={() => setDeleteTarget(null)}
				title="Delete Task Permanently"
				description={
					deleteTarget
						? `Are you sure you want to permanently delete "${deleteTarget.title}"? This action cannot be undone.`
						: "Are you sure you want to permanently delete this task?"
				}
				onConfirm={confirmDeleteForever}
				confirmText="Delete Forever"
				cancelText="Cancel"
				variant="danger"
			/>
		</div>
	);
}
