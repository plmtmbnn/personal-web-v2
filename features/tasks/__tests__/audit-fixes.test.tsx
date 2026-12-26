import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../types";

const mocks = vi.hoisted(() => ({
	admin: vi.fn(),
	from: vi.fn(),
	client: vi.fn(),
	redisGet: vi.fn(),
	runReminders: vi.fn(),
	getTaskStats: vi.fn(),
	getWeeklyReviewStats: vi.fn(),
	getArchivedTasks: vi.fn(),
	searchParams: new URLSearchParams(),
}));

vi.mock("@/features/auth/actions", () => ({ checkAdmin: mocks.admin }));
vi.mock("@/lib/core/supabase-server", () => ({
	createAdminClient: mocks.client,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/core/redis", () => ({
	redis: { get: mocks.redisGet, set: vi.fn() },
	CACHE_KEYS: { STATS: (p: string) => `tasks:stats:${p}` },
	invalidateStatsCache: vi.fn(),
}));
vi.mock("@/services/notifications/cron", () => ({
	runTaskReminders: mocks.runReminders,
}));
vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
	useSearchParams: () => mocks.searchParams,
}));
vi.mock("../actions/analytics", async () => {
	const actual = await vi.importActual<typeof import("../actions/analytics")>(
		"../actions/analytics",
	);
	return {
		...actual,
		getTaskStats: mocks.getTaskStats,
		getWeeklyReviewStats: mocks.getWeeklyReviewStats,
	};
});
vi.mock("../actions/server-actions", async () => {
	const actual = await vi.importActual<
		typeof import("../actions/server-actions")
	>("../actions/server-actions");
	return {
		...actual,
		getArchivedTasks: mocks.getArchivedTasks,
	};
});
vi.mock("@hello-pangea/dnd", () => ({
	DragDropContext: ({ children }: { children: React.ReactNode }) => (
		<>{children}</>
	),
	Droppable: ({
		children,
	}: {
		children: (p: unknown, s: unknown) => React.ReactNode;
	}) =>
		children({ innerRef: vi.fn(), droppableProps: {}, placeholder: null }, {}),
	Draggable: ({
		children,
	}: {
		children: (p: unknown, s: unknown) => React.ReactNode;
	}) =>
		children(
			{ innerRef: vi.fn(), draggableProps: {}, dragHandleProps: {} },
			{ isDragging: false },
		),
}));

import { GET as cronGet } from "@/app/api/tasks/cron/route";
import { metadata as tasksMetadata } from "@/app/tasks/page";
import { getSubtasks, getTaskDependencies } from "../actions/tasks";
import GeneralReport from "../components/analytics/GeneralReport";
import WeeklyReview from "../components/analytics/WeeklyReview";
import ArchiveModal from "../components/agenda/ArchiveModal";
import { ToastProvider } from "../components/shared/Toast";
import TasksView from "../components/agenda/TasksView";

describe("Tasks cron & server boundaries", () => {
	const origSecret = process.env.CRON_SECRET;

	beforeEach(() => {
		vi.clearAllMocks();
		process.env.CRON_SECRET = "super-secret-cron-token";
		mocks.admin.mockResolvedValue(true);
		mocks.client.mockResolvedValue({ from: mocks.from });
	});

	afterEach(() => {
		vi.useRealTimers();
		process.env.CRON_SECRET = origSecret;
		cleanup();
	});

	it("rejects query secret, accepts Bearer header, and masks 500 error details", async () => {
		const queryAttempt = await cronGet(
			new Request(
				"https://example.com/api/tasks/cron?secret=super-secret-cron-token",
			),
		);
		expect(queryAttempt.status).toBe(401);
		expect(mocks.runReminders).not.toHaveBeenCalled();

		mocks.runReminders.mockResolvedValueOnce(undefined);
		const validAttempt = await cronGet(
			new Request("https://example.com/api/tasks/cron", {
				headers: { Authorization: "Bearer super-secret-cron-token" },
			}),
		);
		expect(validAttempt.status).toBe(200);

		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		mocks.runReminders.mockRejectedValueOnce(new Error("DB password leaked"));
		const errorAttempt = await cronGet(
			new Request("https://example.com/api/tasks/cron", {
				headers: { Authorization: "Bearer super-secret-cron-token" },
			}),
		);
		expect(errorAttempt.status).toBe(500);
		expect(await errorAttempt.json()).toEqual({
			error: "Internal server error",
		});
		consoleSpy.mockRestore();
	});

	it("validates UUID inputs in getSubtasks and getTaskDependencies", async () => {
		await expect(getSubtasks("invalid-id")).rejects.toThrow();
		await expect(getTaskDependencies("invalid-id")).rejects.toThrow();
		expect(mocks.from).not.toHaveBeenCalled();
	});

	it("counts tasks created at 00:30 WIB on Monday inside Jakarta week in getWeeklyReviewStats", async () => {
		const actualAnalytics = await vi.importActual<
			typeof import("../actions/analytics")
		>("../actions/analytics");
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-11-18T05:00:00Z")); // Wed in Jakarta week starting Mon 2026-11-16

		const mondayEarlyTask = {
			id: "00000000-0000-4000-8000-000000000010",
			title: "Monday early Jakarta task",
			status: "todo",
			priority: "HIGH",
			category: "Work",
			due_date: "2026-11-16",
			created_at: "2026-11-15T17:30:00.000Z", // 2026-11-16 00:30 WIB
			completed_at: null,
			estimated_minutes: 30,
			reschedule_count: 0,
		};

		const makeQuery = (data: unknown[]) => {
			const q: Record<string, ReturnType<typeof vi.fn>> = {
				select: vi.fn(),
				is: vi.fn(),
				gte: vi.fn(),
				lte: vi.fn(),
				lt: vi.fn(),
			};
			for (const k of Object.keys(q)) q[k].mockReturnValue(q);
			q.lte.mockResolvedValue({ data, error: null });
			q.lt.mockResolvedValue({ data: [], error: null });
			return q;
		};

		mocks.from
			.mockReturnValueOnce(makeQuery([mondayEarlyTask]))
			.mockReturnValueOnce(makeQuery([]));

		const stats = await actualAnalytics.getWeeklyReviewStats();
		expect(stats.createdCount).toBe(1);
	});
});

describe("Tasks UI error states, ARIA, cancelled routing, and metadata", () => {
	afterEach(() => {
		mocks.searchParams = new URLSearchParams();
		vi.clearAllMocks();
		cleanup();
		document.body.style.overflow = "";
	});

	it("marks /tasks metadata noIndex and aligns title", () => {
		expect(tasksMetadata.robots).toEqual({ index: false, follow: false });
		expect(tasksMetadata.title).toEqual({
			absolute: "Daily Objectives | Polma Tambunan",
		});
	});

	it("shows alert with Retry in GeneralReport and WeeklyReview when stats reject", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		mocks.getTaskStats.mockRejectedValue(new Error("RPC down"));
		mocks.getWeeklyReviewStats.mockRejectedValue(new Error("RPC down"));

		render(<GeneralReport tasks={[]} />);
		expect(await screen.findByRole("alert")).toBeDefined();
		expect(screen.getByText("Analytics unavailable")).toBeDefined();
		expect(screen.getByRole("button", { name: "Retry" })).toBeDefined();

		cleanup();

		render(<WeeklyReview />);
		expect(await screen.findByRole("alert")).toBeDefined();
		expect(screen.getByText("Weekly review unavailable")).toBeDefined();
		expect(screen.getByRole("button", { name: "Retry" })).toBeDefined();
		errSpy.mockRestore();
	});

	it("routes cancelled tasks out of Overdue Tasks when ?status=cancelled is active", async () => {
		mocks.searchParams = new URLSearchParams("status=cancelled");
		const tasks = [
			{
				id: "c1",
				title: "Dropped objective",
				status: "cancelled",
				priority: "MEDIUM",
				category: "Work",
				due_date: "2020-01-01",
				recurrence: "none",
				position: 0,
				reschedule_count: 0,
				created_at: "2020-01-01T00:00:00Z",
				completed_at: null,
				description: null,
				parent_id: null,
				estimated_minutes: null,
				tags: [],
				start_date: null,
				due_time: null,
				start_time: null,
				recurrence_origin_id: null,
				archived_at: null,
			} satisfies Task,
		];

		render(<TasksView tasks={tasks} />);

		expect(await screen.findByText("Cancelled Tasks")).toBeDefined();
		expect(screen.queryByText("Overdue Tasks")).toBeNull();
	});

	it("renders ArchiveModal as accessible dialog closing on Escape", async () => {
		mocks.getArchivedTasks.mockResolvedValue([]);
		const onClose = vi.fn();

		render(
			<ToastProvider>
				<ArchiveModal isOpen onClose={onClose} />
			</ToastProvider>,
		);

		const dialog = await screen.findByRole("dialog");
		expect(dialog.getAttribute("aria-modal")).toBe("true");
		expect(screen.getByText("Archived Objectives")).toBeDefined();

		fireEvent.keyDown(window, { key: "Escape" });
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
	});
});
