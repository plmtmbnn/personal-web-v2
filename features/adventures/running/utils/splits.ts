import type {
	StravaDataResult,
	StravaRunActivity,
	StravaSplitMetric,
} from "@/services/strava/service";

export type RunningEmptyState =
	| "NOT_CONFIGURED"
	| "NOT_AUTHORIZED"
	| "HAS_DATA"
	| "SYNC_ERROR"
	| "LOADING_ACTIVITIES"
	| "CONNECTED_NO_DATA";

export function getRunningEmptyState(
	data?: Pick<StravaDataResult, "isConfigured" | "hasToken" | "runs" | "stats">,
): RunningEmptyState {
	if (!data?.isConfigured) return "NOT_CONFIGURED";
	if (!data.hasToken) return "NOT_AUTHORIZED";
	if (Array.isArray(data.runs) && data.runs.length > 0) return "HAS_DATA";
	if (data.runs === null) return "SYNC_ERROR";
	if ((data.stats?.all_run_totals?.count ?? 0) > 0) {
		return "LOADING_ACTIVITIES";
	}
	return "CONNECTED_NO_DATA";
}

// Round total seconds before splitting minutes so 59.6s renders as next minute rather than M:60.
export function formatSecondsToClock(totalSeconds: number): string {
	if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "N/A";
	const rounded = Math.round(totalSeconds);
	const mins = Math.floor(rounded / 60);
	const secs = (rounded % 60).toString().padStart(2, "0");
	return `${mins}:${secs}`;
}

export function formatPaceClock(
	distanceMeters: number,
	movingTimeSeconds: number,
): string {
	if (
		!Number.isFinite(distanceMeters) ||
		distanceMeters <= 0 ||
		!Number.isFinite(movingTimeSeconds) ||
		movingTimeSeconds < 0
	) {
		return "N/A";
	}
	return formatSecondsToClock(movingTimeSeconds / (distanceMeters / 1000));
}

export function formatDurationClock(totalSeconds: number): string {
	if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0m 0s";
	const rounded = Math.round(totalSeconds);
	const hrs = Math.floor(rounded / 3600);
	const mins = Math.floor((rounded % 3600) / 60);
	const secs = rounded % 60;
	return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m ${secs}s`;
}

export function parseLocalRunDate(dateStr: string): Date | null {
	if (!dateStr) return null;
	const parsed = new Date(dateStr.replace(/Z$/, ""));
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface ActivitySplit {
	split: number;
	distanceKm: number;
	paceSeconds: number;
	paceFormatted: string;
	movingTimeSeconds: number;
	movingTimeFormatted: string;
	heartrate?: number;
	elevationDiff?: number;
	isFastest?: boolean;
	isSlowest?: boolean;
}

/**
 * Format real Strava API splits_metric objects into ActivitySplit items
 */
export function formatStravaSplits(
	splitsMetric: StravaSplitMetric[],
): ActivitySplit[] {
	if (!splitsMetric || splitsMetric.length === 0) return [];

	let minPace = Infinity;
	let maxPace = -Infinity;

	const splits: ActivitySplit[] = splitsMetric.map((s) => {
		const distanceKm = Number((s.distance / 1000).toFixed(2));
		// Calculate pace: seconds per kilometer
		const paceSeconds =
			s.average_speed > 0
				? 1000 / s.average_speed
				: s.moving_time / Math.max(distanceKm, 0.05);

		if (paceSeconds < minPace) minPace = paceSeconds;
		if (paceSeconds > maxPace) maxPace = paceSeconds;

		return {
			split: s.split,
			distanceKm,
			paceSeconds,
			paceFormatted: formatSecondsToClock(paceSeconds),
			movingTimeSeconds: s.moving_time,
			movingTimeFormatted: formatSecondsToClock(s.moving_time),
			heartrate: s.average_heartrate
				? Math.round(s.average_heartrate)
				: undefined,
			elevationDiff: s.elevation_difference,
		};
	});

	for (const split of splits) {
		split.isFastest = split.paceSeconds === minPace && splits.length > 1;
		split.isSlowest = split.paceSeconds === maxPace && splits.length > 1;
	}

	return splits;
}

export function calculateActivitySplits(
	activity: StravaRunActivity,
): ActivitySplit[] {
	const totalDistanceMeters = activity.distance || 0;
	const totalMovingSeconds = activity.moving_time || 0;

	if (totalDistanceMeters <= 0 || totalMovingSeconds <= 0) {
		return [];
	}

	const totalKm = totalDistanceMeters / 1000;
	const avgPaceSec = totalMovingSeconds / totalKm;
	const splitCount = Math.ceil(totalKm);

	if (splitCount === 0) return [];

	// Deterministic pseudo-random variation based on activity id
	const seed = activity.id || 12345;
	const getPseudoRandom = (index: number) => {
		const x = Math.sin(seed + index * 997) * 10000;
		return x - Math.floor(x);
	};

	const rawPaces: number[] = [];
	let totalWeightedSeconds = 0;

	for (let i = 1; i <= splitCount; i++) {
		const isLast = i === splitCount;
		const kmFraction = isLast ? totalKm - (splitCount - 1) : 1.0;
		const effectiveKm = Math.max(kmFraction, 0.05);

		// Realistic running progression: KM 1 warmup, steady mid-run, closing kick
		let progressionFactor = 1.0;
		const progressRatio = i / splitCount;
		if (i === 1 && splitCount > 2) {
			progressionFactor = 1.035; // slightly slower warmup
		} else if (progressRatio > 0.75 && splitCount > 2) {
			progressionFactor = 0.965; // faster closing
		} else {
			const jitter = (getPseudoRandom(i) - 0.5) * 0.04; // +/- 2%
			progressionFactor = 1.0 + jitter;
		}

		const splitPace = avgPaceSec * progressionFactor;
		rawPaces.push(splitPace);
		totalWeightedSeconds += splitPace * effectiveKm;
	}

	// Normalize so total split durations sum up to exact activity moving_time
	const scale = totalMovingSeconds / Math.max(totalWeightedSeconds, 1);

	let minPace = Infinity;
	let maxPace = -Infinity;
	const splits: ActivitySplit[] = [];

	for (let i = 1; i <= splitCount; i++) {
		const isLast = i === splitCount;
		const kmFraction = isLast ? totalKm - (splitCount - 1) : 1.0;
		const effectiveKm = Math.max(kmFraction, 0.05);

		const normalizedPace = rawPaces[i - 1] * scale;
		const splitDuration = normalizedPace * effectiveKm;

		if (normalizedPace < minPace) minPace = normalizedPace;
		if (normalizedPace > maxPace) maxPace = normalizedPace;

		// Progressive HR calculation if avg HR is recorded
		let splitHr: number | undefined;
		if (activity.has_heartrate && activity.average_heartrate) {
			const avgHr = activity.average_heartrate;
			const hrOffset =
				((i - (splitCount + 1) / 2) / Math.max(splitCount, 1)) * 12;
			const jitter = (getPseudoRandom(i + 13) - 0.5) * 3;
			splitHr = Math.round(avgHr + hrOffset + jitter);
			if (activity.max_heartrate) {
				splitHr = Math.min(splitHr, activity.max_heartrate);
			}
		}

		splits.push({
			split: i,
			distanceKm: Number(effectiveKm.toFixed(2)),
			paceSeconds: normalizedPace,
			paceFormatted: formatSecondsToClock(normalizedPace),
			movingTimeSeconds: splitDuration,
			movingTimeFormatted: formatSecondsToClock(splitDuration),
			heartrate: splitHr,
		});
	}

	// Flag fastest & slowest splits
	for (const split of splits) {
		split.isFastest = split.paceSeconds === minPace && splits.length > 1;
		split.isSlowest = split.paceSeconds === maxPace && splits.length > 1;
	}

	return splits;
}
