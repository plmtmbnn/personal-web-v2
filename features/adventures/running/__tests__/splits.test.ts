import { describe, expect, it } from "vitest";
import type { StravaRunActivity } from "@/services/strava/service";
import {
	calculateActivitySplits,
	formatDurationClock,
	formatPaceClock,
	formatSecondsToClock,
	formatStravaSplits,
	parseLocalRunDate,
} from "../utils/splits";

describe("Running Splits & Metric Helpers", () => {
	it("rounds total seconds before splitting minutes so 59.6s never becomes M:60", () => {
		expect(formatSecondsToClock(359.7)).toBe("6:00");
		expect(formatSecondsToClock(59.6)).toBe("1:00");
		expect(formatSecondsToClock(-1)).toBe("N/A");
		expect(formatPaceClock(1000, 359.7)).toBe("6:00");
		expect(formatDurationClock(359.7)).toBe("6m 0s");
		expect(formatDurationClock(3661)).toBe("1h 1m");
	});

	it("returns null for invalid timestamps in parseLocalRunDate", () => {
		expect(parseLocalRunDate("invalid-date")).toBeNull();
		expect(parseLocalRunDate("")).toBeNull();
		expect(parseLocalRunDate("2026-12-20T06:00:00Z")).toBeInstanceOf(Date);
	});

	it("formats Strava splits without M:60 overflow and marks fastest/slowest", () => {
		const splits = formatStravaSplits([
			{
				split: 1,
				distance: 1000,
				elapsed_time: 360,
				moving_time: 359.7,
				average_speed: 1000 / 359.7,
			},
			{
				split: 2,
				distance: 1000,
				elapsed_time: 300,
				moving_time: 300,
				average_speed: 1000 / 300,
			},
		]);

		expect(splits[0].paceFormatted).toBe("6:00");
		expect(splits[0].isSlowest).toBe(true);
		expect(splits[1].paceFormatted).toBe("5:00");
		expect(splits[1].isFastest).toBe(true);
	});

	it("calculates simulated splits matching total moving time without invalid clock strings", () => {
		const run: StravaRunActivity = {
			id: 42,
			name: "Morning Tempo",
			distance: 5000,
			moving_time: 1500,
			elapsed_time: 1520,
			total_elevation_gain: 25,
			start_date_local: "2026-12-20T06:00:00Z",
			average_speed: 3.33,
			max_speed: 4.1,
			has_heartrate: true,
			average_heartrate: 158,
			max_heartrate: 172,
		};

		const splits = calculateActivitySplits(run);
		expect(splits).toHaveLength(5);
		const sumSeconds = splits.reduce((acc, s) => acc + s.movingTimeSeconds, 0);
		expect(sumSeconds).toBeCloseTo(1500, 3);
		for (const split of splits) {
			expect(split.paceFormatted).not.toMatch(/:60$/);
		}
	});
});
