"use client";

import { Suspense, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { isSameDay, isAfter, isBefore, parseISO, addDays } from "date-fns";
import TaskErrorBoundary from "@/features/tasks/components/shared/TaskErrorBoundary";
import { ToastProvider } from "@/features/tasks/components/shared/Toast";
import {
	TaskListSkeleton,
	TaskFormSkeleton,
	AnalyticsDashboardSkeleton,
} from "@/features/tasks/components/shared/Skeleton";
import {
	LayoutList,
	Plus,
	Kanban,
	ChevronRight,
	Archive,
	BarChart3,
	CalendarDays,
} from "lucide-react";
import Link from "next/link";
import type { Task, TaskViewTab } from "@/features/tasks/types";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import TaskFilters from "@/features/tasks/components/agenda/TaskFilters";

const DynamicGeneralReport = dynamic(
	() => import("@/features/tasks/components/analytics/GeneralReport"),
	{
		loading: () => <AnalyticsDashboardSkeleton />,
		ssr: false,
	},
);

const DynamicTaskForm = dynamic(
	() => import("@/features/tasks/components/agenda/TaskForm"),
	{
		loading: () => <TaskFormSkeleton />,
		ssr: false,
	},
);

const DynamicTaskList = dynamic(
	() => import("@/features/tasks/components/agenda/TaskList"),
	{
		loading: () => <TaskListSkeleton />,
		ssr: false,
	},
);

const DynamicTaskBoard = dynamic(
	() => import("@/features/tasks/components/agenda/TaskBoard"),
	{
		loading: () => <TaskListSkeleton />,
		ssr: false,
	},
);

const DynamicWeeklyReview = dynamic(
	() => import("@/features/tasks/components/analytics/WeeklyReview"),
	{
		loading: () => <TaskListSkeleton />,
		ssr: false,
	},
);

const DynamicArchiveModal = dynamic(
	() => import("@/features/tasks/components/agenda/ArchiveModal"),
	{
		ssr: false,
	},
);

import { TaskMutations, useTaskMutations } from "./TaskMutations";
import { useTaskDay } from "./useTaskDay";
import TodayTasks from "./TodayTasks";

interface TasksViewProps {
	tasks: Task[];
}

export default function TasksView({ tasks }: TasksViewProps) {
	return (
		<ToastProvider>
			<TaskMutations tasks={tasks}>
				<TasksContent />
			</TaskMutations>
		</ToastProvider>
	);
}

function TasksContent() {
	const { tasks, pending } = useTaskMutations();
	const day = useTaskDay();
	const searchParams = useSearchParams();
	const categoryParam = searchParams.get("category");
	const priorityParam = searchParams.get("priority");
	const statusParam = searchParams.get("status");
	const searchParam = searchParams.get("search");

	const selectedCategory = categoryParam || null;
	const selectedPriority = ["LOW", "MEDIUM", "HIGH"].includes(
		priorityParam || "",
	)
		? priorityParam
		: null;
	const selectedStatus = [
		"todo",
		"in_progress",
		"done",
		"blocked",
		"cancelled",
	].includes(statusParam || "")
		? statusParam
		: null;
	const searchQuery = searchParam?.toLowerCase() || null;

	const [isFormOpen, setIsFormOpen] = useState(false);
	const [isArchiveOpen, setIsArchiveOpen] = useState(false);
	const [activeTab, setActiveTab] = useState<TaskViewTab>("agenda");
	const [viewMode, setViewMode] = useState<"list" | "board">("list");
	const reduceMotion = useReducedMotion();

	const todayRef = useMemo(() => parseISO(day), [day]);

	// Executive Telemetry: Accurate sitewide metrics across all tasks
	const { todayStats, next7DaysCount, next30DaysCount, totalActiveCount } =
		useMemo(() => {
			const isActive = (t: Task) => (t.status || "todo") !== "cancelled";
			const isDone = (t: Task) => t.status === "done";
			const isFuture = (t: Task) =>
				Boolean(t.start_date && isAfter(parseISO(t.start_date), todayRef));

			const todayTasksAll = tasks.filter(
				(t) =>
					isSameDay(parseISO(t.due_date), todayRef) &&
					(isDone(t) || (isActive(t) && !isFuture(t))),
			);
			const todayCompleted = todayTasksAll.filter((t) => isDone(t)).length;

			const next7Days = tasks.filter(
				(t) =>
					!isDone(t) &&
					isActive(t) &&
					isAfter(parseISO(t.due_date), todayRef) &&
					!isAfter(parseISO(t.due_date), addDays(todayRef, 7)),
			).length;

			const next30Days = tasks.filter(
				(t) =>
					!isDone(t) &&
					isActive(t) &&
					isAfter(parseISO(t.due_date), todayRef) &&
					!isAfter(parseISO(t.due_date), addDays(todayRef, 30)),
			).length;

			const totalActive = tasks.filter((t) => !isDone(t) && isActive(t)).length;

			return {
				todayStats: {
					completed: todayCompleted,
					total: todayTasksAll.length,
				},
				next7DaysCount: next7Days,
				next30DaysCount: next30Days,
				totalActiveCount: totalActive,
			};
		}, [tasks, todayRef]);

	// Filtered & Bucketed Tasks for Active Agenda
	const {
		overdueTasks,
		todayTasks,
		upcomingTasks,
		completedTasks,
		cancelledTasks,
	} = useMemo(() => {
		let filtered = tasks;
		if (selectedCategory && selectedCategory !== "all") {
			filtered = filtered.filter((t) => t.category === selectedCategory);
		}
		if (selectedPriority && selectedPriority !== "all") {
			filtered = filtered.filter((t) => t.priority === selectedPriority);
		}
		if (selectedStatus && selectedStatus !== "all") {
			filtered = filtered.filter(
				(t) => (t.status || "todo") === selectedStatus,
			);
		}
		if (searchQuery) {
			filtered = filtered.filter(
				(t) =>
					(t.title || "").toLowerCase().includes(searchQuery) ||
					(t.description || "").toLowerCase().includes(searchQuery),
			);
		}

		const isCancelled = (t: Task) => (t.status || "todo") === "cancelled";
		const isDone = (t: Task) => t.status === "done";
		const isFuture = (t: Task) =>
			Boolean(t.start_date && isAfter(parseISO(t.start_date), todayRef));

		// Overdue: past due, active (neither done nor cancelled), and not scheduled for future start
		const overdue = filtered.filter(
			(t) =>
				!isDone(t) &&
				!isCancelled(t) &&
				!isFuture(t) &&
				isBefore(parseISO(t.due_date), todayRef),
		);

		// Today: due today, active, and actionable today
		const today = filtered.filter(
			(t) =>
				!isDone(t) &&
				!isCancelled(t) &&
				!isFuture(t) &&
				isSameDay(parseISO(t.due_date), todayRef),
		);

		// Upcoming: due in future OR start_date in future, active
		const upcoming = filtered.filter(
			(t) =>
				!isDone(t) &&
				!isCancelled(t) &&
				(isAfter(parseISO(t.due_date), todayRef) || isFuture(t)),
		);

		// Completed: all completed tasks matching filters
		const completed = filtered.filter((t) => isDone(t));
		const cancelled =
			selectedStatus === "cancelled" ? filtered.filter(isCancelled) : [];

		return {
			overdueTasks: overdue,
			todayTasks: today,
			upcomingTasks: upcoming,
			completedTasks: completed,
			cancelledTasks: cancelled,
		};
	}, [
		tasks,
		selectedCategory,
		selectedPriority,
		selectedStatus,
		searchQuery,
		todayRef,
	]);

	const tabs: { id: TaskViewTab; label: string; icon: typeof LayoutList }[] = [
		{ id: "agenda", label: "Agenda", icon: LayoutList },
		{ id: "analytics", label: "Analytics", icon: BarChart3 },
		{ id: "review", label: "Weekly Review", icon: CalendarDays },
	];

	return (
		<TaskErrorBoundary>
			<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pb-32">
				{isFormOpen && (
					<Suspense fallback={null}>
						<div className="lg:hidden">
							<DynamicTaskForm isOpen onClose={() => setIsFormOpen(false)} />
						</div>
					</Suspense>
				)}

				{/* Top Consolidated Header Card */}
				<div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 mb-6 sm:mb-8 relative z-10">
					<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-6">
						{/* Header Breadcrumbs & Title */}
						<div className="space-y-2">
							<nav
								aria-label="Breadcrumb"
								className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"
							>
								<Link
									href="/admin"
									className="inline-flex min-h-11 items-center !text-slate-600 hover:!text-slate-900 transition-colors !no-underline rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
								>
									Admin Dashboard
								</Link>
								<ChevronRight
									className="w-3.5 h-3.5 shrink-0"
									aria-hidden="true"
								/>
								<span className="text-slate-900 font-bold">
									Tasks & Execution
								</span>
							</nav>
							<h1 className="text-2xl! sm:text-3xl! font-bold text-slate-900 tracking-tight">
								Daily Objectives
							</h1>
							<p className="text-sm text-slate-600 max-w-xl leading-relaxed">
								Organize, track, and execute daily priorities and weekly review
								goals.
							</p>
						</div>

						{/* 4-Tile Telemetry Strip */}
						<div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
							{/* Tile 1: Today's Progress */}
							<div className="px-3.5 py-2.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl text-center shadow-2xs">
								<p className="text-[11px] font-semibold uppercase text-slate-600 tracking-wider mb-0.5">
									Today&apos;s Progress
								</p>
								<div className="flex items-baseline justify-center gap-1.5">
									<span className="text-lg font-bold text-slate-900 tracking-tight tabular-nums">
										{todayStats.completed}
									</span>
									<span className="text-xs font-semibold text-slate-600">
										/ {todayStats.total}
									</span>
									<span
										className={`text-[11px] font-bold ml-1 px-1.5 py-0.5 rounded-md ${
											todayStats.total > 0 &&
											todayStats.completed === todayStats.total
												? "text-emerald-700 bg-emerald-100/80"
												: "text-slate-700 bg-slate-200/70"
										}`}
									>
										{todayStats.total > 0
											? `${Math.round((todayStats.completed / todayStats.total) * 100)}%`
											: "0%"}
									</span>
								</div>
							</div>

							{/* Tile 2: Next 7 Days */}
							<div className="px-3.5 py-2.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl text-center shadow-2xs">
								<p className="text-[11px] font-semibold uppercase text-slate-600 tracking-wider mb-0.5">
									Next 7 Days
								</p>
								<div className="flex items-baseline justify-center gap-1">
									<span className="text-lg font-bold text-slate-900 tracking-tight tabular-nums">
										{next7DaysCount}
									</span>
									<span className="text-xs font-semibold text-slate-600">
										tasks
									</span>
								</div>
							</div>

							{/* Tile 3: Next 30 Days */}
							<div className="px-3.5 py-2.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl text-center shadow-2xs">
								<p className="text-[11px] font-semibold uppercase text-slate-600 tracking-wider mb-0.5">
									Next 30 Days
								</p>
								<div className="flex items-baseline justify-center gap-1">
									<span className="text-lg font-bold text-slate-900 tracking-tight tabular-nums">
										{next30DaysCount}
									</span>
									<span className="text-xs font-semibold text-slate-600">
										tasks
									</span>
								</div>
							</div>

							{/* Tile 4: Total Active */}
							<div className="px-3.5 py-2.5 bg-slate-50/80 border border-slate-200/80 rounded-2xl text-center shadow-2xs">
								<p className="text-[11px] font-semibold uppercase text-slate-600 tracking-wider mb-0.5">
									Total Active
								</p>
								<div className="flex items-baseline justify-center gap-1">
									<span className="text-lg font-bold text-slate-900 tracking-tight tabular-nums">
										{totalActiveCount}
									</span>
									<span className="text-xs font-semibold text-slate-600">
										tasks
									</span>
								</div>
							</div>
						</div>

						{/* In-Flow Tab Switcher */}
						<fieldset
							aria-label="Task views"
							className="flex min-w-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 -mb-1"
						>
							{tabs.map((tab) => {
								const isActive = activeTab === tab.id;
								const Icon = tab.icon;
								return (
									<button
										key={tab.id}
										type="button"
										onClick={() => setActiveTab(tab.id)}
										aria-pressed={isActive}
										className={`relative min-h-11 shrink-0 whitespace-nowrap px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
											isActive
												? "text-slate-900"
												: "text-slate-600 hover:text-slate-900"
										}`}
									>
										<Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
										<span>{tab.label}</span>
										{isActive && (
											<motion.div
												layoutId="tasks-tab-underline"
												className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full"
												transition={
													reduceMotion
														? { duration: 0 }
														: { type: "spring", stiffness: 500, damping: 35 }
												}
											/>
										)}
									</button>
								);
							})}
						</fieldset>
					</div>
				</div>

				<div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8 relative z-10">
					<AnimatePresence mode="wait">
						{activeTab === "analytics" ? (
							<motion.div
								key="analytics"
								initial={reduceMotion ? false : { opacity: 0, y: 10 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -10 }}
								className="space-y-6 sm:space-y-8"
							>
								<Suspense fallback={<AnalyticsDashboardSkeleton />}>
									<DynamicGeneralReport key={day} tasks={tasks} />
								</Suspense>
							</motion.div>
						) : activeTab === "review" ? (
							<motion.div
								key="review"
								initial={reduceMotion ? false : { opacity: 0, y: 10 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -10 }}
								className="space-y-6 sm:space-y-8"
							>
								<Suspense fallback={<TaskListSkeleton />}>
									<DynamicWeeklyReview key={day} />
								</Suspense>
							</motion.div>
						) : (
							<motion.div
								key="agenda"
								initial={reduceMotion ? false : { opacity: 0, y: 10 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -10 }}
								className="space-y-6 sm:space-y-8"
							>
								{/* Execution Engine (Task Management) */}
								<section id="agenda-section">
									<div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] border border-slate-200/80 shadow-xl shadow-slate-200/50 overflow-hidden">
										{/* Input Form Area - Hidden on Mobile (moved to Drawer) */}
										<div className="p-6 sm:p-8 bg-slate-50/50 border-b border-slate-100 hidden lg:block">
											<Suspense fallback={<TaskFormSkeleton />}>
												<DynamicTaskForm />
											</Suspense>
										</div>

										{/* Active Agenda Content */}
										<div className="p-6 sm:p-8 space-y-6">
											{/* Agenda Action Bar */}
											<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
												<div className="flex items-center justify-between gap-3">
													<div className="flex items-center gap-3">
														<div className="w-8 h-8 sm:w-10 sm:h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center text-emerald-700 shrink-0">
															<LayoutList
																className="w-4 h-4 sm:w-5 sm:h-5"
																aria-hidden="true"
															/>
														</div>
														<h2 className="text-lg! sm:text-xl! font-bold text-slate-900">
															Active Agenda
														</h2>
													</div>
													<button
														type="button"
														onClick={() => setIsFormOpen(true)}
														className="lg:hidden min-h-11 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 shrink-0"
													>
														<Plus className="w-4 h-4" aria-hidden="true" />
														<span>New task</span>
													</button>
												</div>
												<div className="flex flex-wrap items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200/80">
													<button
														type="button"
														disabled={pending}
														aria-pressed={viewMode === "list"}
														onClick={() => setViewMode("list")}
														className={`min-h-11 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
															viewMode === "list"
																? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
																: "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
														}`}
													>
														<LayoutList
															className="w-3.5 h-3.5"
															aria-hidden="true"
														/>{" "}
														List
													</button>
													<button
														type="button"
														disabled={pending}
														aria-pressed={viewMode === "board"}
														onClick={() => setViewMode("board")}
														className={`min-h-11 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
															viewMode === "board"
																? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
																: "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
														}`}
													>
														<Kanban
															className="w-3.5 h-3.5"
															aria-hidden="true"
														/>{" "}
														Board
													</button>
													<button
														type="button"
														onClick={() => setIsArchiveOpen(true)}
														className="min-h-11 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
														title="View Archived Tasks"
													>
														<Archive
															className="w-3.5 h-3.5"
															aria-hidden="true"
														/>{" "}
														Archive
													</button>
												</div>
											</div>

											{/* Unified Agenda Filter Toolbar */}
											<TaskFilters
												tasks={tasks}
												paramPrefix=""
												showRangeFilter={false}
											/>

											<Suspense fallback={<TaskListSkeleton />}>
												{searchParams.get("focus") === "today" ? (
													<TodayTasks
														tasks={[
															...overdueTasks,
															...todayTasks,
															...upcomingTasks,
														]}
														day={day}
														board={viewMode === "board"}
													/>
												) : viewMode === "board" ? (
													<DynamicTaskBoard
														overdueTasks={overdueTasks}
														todayTasks={[...todayTasks, ...cancelledTasks]}
														upcomingTasks={upcomingTasks}
														completedTasks={completedTasks}
													/>
												) : (
													<DynamicTaskList
														overdueTasks={overdueTasks}
														todayTasks={todayTasks}
														upcomingTasks={upcomingTasks}
														completedTasks={completedTasks}
														cancelledTasks={cancelledTasks}
													/>
												)}
											</Suspense>
										</div>
									</div>
								</section>
							</motion.div>
						)}
					</AnimatePresence>
				</div>

				{/* Archived Tasks Modal */}
				<Suspense fallback={null}>
					<DynamicArchiveModal
						isOpen={isArchiveOpen}
						onClose={() => setIsArchiveOpen(false)}
					/>
				</Suspense>
			</main>
		</TaskErrorBoundary>
	);
}
