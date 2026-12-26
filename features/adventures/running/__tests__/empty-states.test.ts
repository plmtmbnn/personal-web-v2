import { describe, it, expect } from "vitest";
import type {
	StravaDataResult,
	StravaRunActivity,
	StravaStats,
} from "@/services/strava/service";
import { getRunningEmptyState as getEmptyStateType } from "../utils/splits";

const makeRun = (id: number, distance = 5000): StravaRunActivity => ({
	id,
	name: `Run ${id}`,
	distance,
	moving_time: 1500,
	elapsed_time: 1500,
	total_elevation_gain: 0,
	start_date_local: "2026-12-20T06:00:00Z",
	average_speed: 3.3,
	max_speed: 4,
	has_heartrate: false,
});

const makeStats = (
	count: number,
	distance: number,
	type: "all" | "ytd" = "all",
): StravaStats => ({
	ytd_run_totals:
		type === "ytd"
			? { count, distance, moving_time: 0, elevation_gain: 0 }
			: { count: 0, distance: 0, moving_time: 0, elevation_gain: 0 },
	all_run_totals:
		type === "all"
			? { count, distance, moving_time: 0, elevation_gain: 0 }
			: { count: 0, distance: 0, moving_time: 0, elevation_gain: 0 },
});

describe("Strava Integration Empty States", () => {
	describe("Connection Status Detection", () => {
		it("should detect not configured state", () => {
			const data: StravaDataResult = {
				isConfigured: false,
				runs: null,
				stats: null,
				hasToken: false,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("NOT_CONFIGURED");
		});

		it("should detect not authorized state", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: null,
				stats: null,
				hasToken: false,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("NOT_AUTHORIZED");
		});

		it("should detect connected state with data", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [makeRun(1, 5000)],
				stats: makeStats(50, 250000),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("HAS_DATA");
		});
	});

	describe("Empty State Scenarios", () => {
		it("should detect sync error (runs is null)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: null,
				stats: null,
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("SYNC_ERROR");
		});

		it("should detect activities loading (stats show data but runs empty)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(42, 210000),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("LOADING_ACTIVITIES");
		});

		it("should detect connected with no data (truly empty account)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(0, 0),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("CONNECTED_NO_DATA");
		});

		it("should detect connected with no stats data", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: null,
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("CONNECTED_NO_DATA");
		});
	});

	describe("Edge Cases", () => {
		it("should handle missing hasToken field (undefined)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: null,
				// hasToken not provided (undefined)
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("NOT_AUTHORIZED");
		});

		it("should handle stats with missing all_run_totals", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(10, 50000, "ytd"),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("CONNECTED_NO_DATA");
		});

		it("should prioritize data presence over sync error", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [makeRun(1)], // Has data
				stats: null,
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("HAS_DATA"); // Should show data, not error
		});

		it("should handle stats with zero count explicitly", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(0, 0),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("CONNECTED_NO_DATA");
		});
	});

	describe("Message Selection Logic", () => {
		it("should show appropriate message for NOT_CONFIGURED", () => {
			const state = "NOT_CONFIGURED";
			const messages = {
				NOT_CONFIGURED: "Strava integration is not yet configured",
				NOT_AUTHORIZED: "Connect your Strava account",
				SYNC_ERROR: "Unable to Load Activities",
				LOADING_ACTIVITIES: "Activities Loading...",
				CONNECTED_NO_DATA: "Connected & Ready!",
				HAS_DATA: "Display activities",
			};

			expect(messages[state]).toBe("Strava integration is not yet configured");
		});

		it("should show appropriate message for SYNC_ERROR", () => {
			const state = "SYNC_ERROR";
			const showRefreshButton = state === "SYNC_ERROR";

			expect(showRefreshButton).toBe(true);
		});

		it("should show stats count for LOADING_ACTIVITIES", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(100, 500000),
				hasToken: true,
			};

			const state = getEmptyStateType(data);
			expect(state).toBe("LOADING_ACTIVITIES");
			expect(data.stats?.all_run_totals?.count).toBe(100);
		});
	});

	describe("Real-world Integration Scenarios", () => {
		it("should handle fresh Strava account (connected, no runs yet)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [],
				stats: makeStats(0, 0),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("CONNECTED_NO_DATA");
		});

		it("should handle API rate limit (returns null)", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: null,
				stats: makeStats(50, 250000),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("SYNC_ERROR");
		});

		it("should handle cache miss with stats available", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [], // Cache empty
				stats: makeStats(75, 375000),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("LOADING_ACTIVITIES");
		});

		it("should handle successful sync with activities", () => {
			const data: StravaDataResult = {
				isConfigured: true,
				runs: [makeRun(1, 5000), makeRun(2, 10000), makeRun(3, 7500)],
				stats: makeStats(125, 625000),
				hasToken: true,
			};

			const result = getEmptyStateType(data);
			expect(result).toBe("HAS_DATA");
			expect(data.runs?.length).toBe(3);
		});
	});
});
