/**
 * Technical, cycle, and statistical indicators used by the Investment Compass engine.
 * Pure functions designed for deterministic testing.
 */

export interface PricePointLike {
	c: number;
	t?: number;
}

/**
 * Simple Moving Average (SMA) of close prices over the last N periods.
 */
export function sma(points: PricePointLike[], period: number): number | null {
	if (!points || points.length < period || period <= 0) return null;
	const slice = points.slice(points.length - period);
	const sum = slice.reduce((acc, p) => acc + p.c, 0);
	return sum / period;
}

/** Exponential Moving Average (EMA) of close prices over the full available series. */
export function ema(points: PricePointLike[], period: number): number | null {
	if (!points || points.length < period || period <= 0) return null;
	const k = 2 / (period + 1);
	let value = points.slice(0, period).reduce((acc, p) => acc + p.c, 0) / period;
	for (let i = period; i < points.length; i++) {
		value = points[i].c * k + value * (1 - k);
	}
	return Number.isFinite(value) ? value : null;
}

/**
 * Percentage distance from current price to a moving average.
 * Positive = price above MA, negative = price below MA.
 */
export function distancePct(price: number, ma: number | null): number | null {
	if (ma == null || ma <= 0) return null;
	return ((price - ma) / ma) * 100;
}

/**
 * Calculates percentage slope of an SMA over a lookback window.
 * Positive = MA is sloping upwards, negative = sloping downwards.
 */
export function maSlopePct(
	points: PricePointLike[],
	period: number,
	lookback = 10,
): number | null {
	if (
		!points ||
		points.length < period + lookback ||
		period <= 0 ||
		lookback <= 0
	) {
		return null;
	}
	const currentMa = sma(points, period);
	const pastMa = sma(points.slice(0, points.length - lookback), period);

	if (currentMa == null || pastMa == null || pastMa <= 0) return null;
	return ((currentMa - pastMa) / pastMa) * 100;
}

/**
 * Percentage drawdown from the 52-week high.
 * Returns a negative number (e.g. -12.4% for a 12.4% drop) or 0.
 */
export function drawdownFromHigh(
	currentPrice: number | null,
	high52w: number | null,
): number | null {
	if (
		currentPrice == null ||
		high52w == null ||
		high52w <= 0 ||
		currentPrice <= 0
	) {
		return null;
	}
	if (currentPrice >= high52w) return 0;
	return ((currentPrice - high52w) / high52w) * 100;
}

/**
 * Calculates annualized realized volatility based on daily percentage returns.
 */
export function realizedVol(
	points: PricePointLike[],
	lookback = 30,
	tradingDays = 252,
): number | null {
	if (!points || points.length < lookback + 1 || lookback <= 1) return null;

	const recent = points.slice(points.length - (lookback + 1));
	const returns: number[] = [];

	for (let i = 1; i < recent.length; i++) {
		const prev = recent[i - 1].c;
		const curr = recent[i].c;
		if (prev > 0 && curr > 0) {
			returns.push(Math.log(curr / prev));
		}
	}

	if (returns.length < lookback - 2) return null;

	const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
	const variance =
		returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (returns.length - 1);
	const stdDev = Math.sqrt(variance);

	// Annualize
	return stdDev * Math.sqrt(tradingDays) * 100;
}

/**
 * Relative Strength Index (RSI 14).
 */
export function rsi(points: PricePointLike[], period = 14): number | null {
	if (!points || points.length < period + 1) return null;

	let gains = 0;
	let losses = 0;

	// Initial SMA of gains and losses
	for (let i = 1; i <= period; i++) {
		const change = points[i].c - points[i - 1].c;
		if (change > 0) gains += change;
		else losses += Math.abs(change);
	}

	let avgGain = gains / period;
	let avgLoss = losses / period;

	// Smoothed averages (Wilder's method)
	for (let i = period + 1; i < points.length; i++) {
		const change = points[i].c - points[i - 1].c;
		const gain = Math.max(change, 0);
		const loss = change < 0 ? Math.abs(change) : 0;

		avgGain = (avgGain * (period - 1) + gain) / period;
		avgLoss = (avgLoss * (period - 1) + loss) / period;
	}

	if (avgLoss === 0) return 100;
	const rs = avgGain / avgLoss;
	return 100 - 100 / (1 + rs);
}

/**
 * Sahm Rule Recession Indicator:
 * Triggers when the 3-month moving average of the national unemployment rate (U3)
 * rises by 0.50 percentage points or more relative to the minimum 3-month average
 * during the previous 12 months.
 */
export function sahmRule(unrateSeries: Array<{ value: number }>): {
	triggered: boolean;
	value: number | null;
	current3m: number | null;
	minPrior12m: number | null;
} {
	if (!unrateSeries || unrateSeries.length < 15) {
		return {
			triggered: false,
			value: null,
			current3m: null,
			minPrior12m: null,
		};
	}

	// Calculate 3-month moving average for each point from index 2 onwards
	const threeMonthAverages: number[] = [];
	for (let i = 2; i < unrateSeries.length; i++) {
		const avg =
			(unrateSeries[i].value +
				unrateSeries[i - 1].value +
				unrateSeries[i - 2].value) /
			3;
		threeMonthAverages.push(avg);
	}

	const current3m = threeMonthAverages[threeMonthAverages.length - 1];
	// Prior 12 months of 3-month averages (excluding the current one)
	const priorAverages = threeMonthAverages.slice(
		Math.max(0, threeMonthAverages.length - 13),
		threeMonthAverages.length - 1,
	);

	if (priorAverages.length < 6) {
		return {
			triggered: false,
			value: null,
			current3m: null,
			minPrior12m: null,
		};
	}

	const minPrior12m = Math.min(...priorAverages);
	const diff = current3m - minPrior12m;

	return {
		triggered: diff >= 0.5,
		value: Number(diff.toFixed(2)),
		current3m: Number(current3m.toFixed(2)),
		minPrior12m: Number(minPrior12m.toFixed(2)),
	};
}

/**
 * Evaluates whether price is decisively above or below an SMA with a hysteresis buffer (e.g. 1.0%).
 * Returns "above" if price > MA * (1 + buffer), "below" if price < MA * (1 - buffer),
 * or "neutral" if price is consolidating inside the buffer band.
 */
export function evalMaHysteresis(
	price: number,
	ma: number | null,
	bufferPct = 1.0,
): "above" | "below" | "neutral" {
	if (ma == null || ma <= 0 || price <= 0) return "neutral";
	const diffPct = ((price - ma) / ma) * 100;
	if (diffPct >= bufferPct) return "above";
	if (diffPct <= -bufferPct) return "below";
	return "neutral";
}

/**
 * Calculates elapsed months since the Bitcoin halving (April 20, 2024).
 * Returns phase interpretation according to historical 4-year cycle patterns.
 * Implements modular 48-month cycle wrapping so it remains accurate perpetually.
 */
export function getHalvingCyclePhase(now = new Date()): {
	monthsElapsed: number;
	cycleMonth: number;
	phase: string;
	description: string;
} {
	const halvingDate = new Date("2024-04-20T00:00:00Z");
	const diffTime = now.getTime() - halvingDate.getTime();
	const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
	const monthsElapsed = Math.floor(diffDays / 30.4375);
	const cycleMonth = ((monthsElapsed % 46.5) + 46.5) % 46.5;

	let phase = "Early Post-Halving Accumulation";
	let description = "Re-accumulation zone following supply issuance reduction.";

	if (cycleMonth >= 6 && cycleMonth < 18) {
		phase = "Parabolic / Euphoria Window";
		description =
			"Historically the strongest momentum phase of the 4-year cycle.";
	} else if (cycleMonth >= 18 && cycleMonth < 30) {
		phase = "Late-Cycle Distribution & Correction";
		description =
			"Historical cycle peak window and subsequent macro liquidity pullback.";
	} else if (cycleMonth >= 30) {
		phase = "Bear Market Floor & Reset";
		description =
			"Cyclical bottoming process approaching the next 200-week moving average.";
	}

	return {
		monthsElapsed,
		cycleMonth,
		phase,
		description,
	};
}

/**
 * Checks if short-term volatility (14d) is significantly higher than baseline volatility (90d).
 * Returns true if 14d Vol > 1.5x 90d Vol.
 */
export function checkVolatilityExpansion(points: PricePointLike[]): {
	isExpanded: boolean;
	shortVol: number | null;
	baselineVol: number | null;
} {
	const shortVol = realizedVol(points, 14);
	const baselineVol = realizedVol(points, 90);

	if (shortVol != null && baselineVol != null && baselineVol > 0) {
		const isExpanded = shortVol > baselineVol * 1.5;
		return { isExpanded, shortVol, baselineVol };
	}

	return { isExpanded: false, shortVol, baselineVol };
}

/**
 * Clamped piecewise linear interpolation mapping [lowX, highX] -> [lowY, highY].
 */
export function linearRamp(
	value: number,
	lowX: number,
	lowY: number,
	highX: number,
	highY: number,
): number {
	if (!Number.isFinite(value)) return (lowY + highY) / 2;
	if (lowX === highX) return (lowY + highY) / 2;
	const t = Math.min(1, Math.max(0, (value - lowX) / (highX - lowX)));
	return lowY + t * (highY - lowY);
}

/**
 * Annualized downside realized semi-volatility based strictly on negative daily log returns.
 */
export function downsideRealizedVol(
	points: PricePointLike[],
	lookback = 30,
	tradingDays = 252,
): number | null {
	if (!points || points.length < lookback + 1 || lookback <= 1) return null;
	const recent = points.slice(points.length - (lookback + 1));
	const negSquares: number[] = [];
	let validCount = 0;

	for (let i = 1; i < recent.length; i++) {
		const prev = recent[i - 1].c;
		const curr = recent[i].c;
		if (prev > 0 && curr > 0) {
			validCount++;
			const r = Math.log(curr / prev);
			negSquares.push(r < 0 ? r * r : 0);
		}
	}

	if (validCount < lookback - 2) return null;
	const semiVariance =
		negSquares.reduce((acc, s) => acc + s, 0) / Math.max(1, validCount - 1);
	return Math.sqrt(semiVariance) * Math.sqrt(tradingDays) * 100;
}

/**
 * Resamples daily prices to weekly closes (Monday-anchored UTC week) and computes an N-week SMA.
 */
export function weeklySma(
	dailyPoints: PricePointLike[],
	weeks = 200,
): number | null {
	if (!dailyPoints || dailyPoints.length === 0 || weeks <= 0) return null;
	const byWeek = new Map<number, { t: number; c: number }>();

	for (const pt of dailyPoints) {
		if (pt.t == null || !Number.isFinite(pt.c) || pt.c <= 0) continue;
		const ms = pt.t < 1e11 ? pt.t * 1000 : pt.t;
		// Shift so Monday = 0 mod 7 (Unix epoch Jan 1, 1970 was Thursday = day 3)
		const dayIndex = Math.floor(ms / 86_400_000);
		const weekIndex = Math.floor((dayIndex + 3) / 7);
		const existing = byWeek.get(weekIndex);
		if (!existing || ms >= existing.t) {
			byWeek.set(weekIndex, { t: ms, c: pt.c });
		}
	}

	const weeklyCloses = [...byWeek.entries()]
		.sort((a, b) => a[0] - b[0])
		.map((entry) => entry[1].c);

	if (weeklyCloses.length < weeks) return null;
	const slice = weeklyCloses.slice(weeklyCloses.length - weeks);
	return slice.reduce((sum, c) => sum + c, 0) / weeks;
}

/**
 * Latest daily log return expressed in standard deviations of the prior lookback window.
 */
export function returnZScore(
	points: PricePointLike[],
	lookback = 20,
	liveChangePct?: number | null,
): number | null {
	if (!points || points.length < lookback + 2 || lookback < 5) return null;
	const latest = points[points.length - 1];
	const prev = points[points.length - 2];
	if (latest.c <= 0 || prev.c <= 0) return null;

	const baseline = points.slice(
		points.length - (lookback + 2),
		points.length - 1,
	);
	const returns: number[] = [];
	for (let i = 1; i < baseline.length; i++) {
		if (baseline[i - 1].c > 0 && baseline[i].c > 0) {
			returns.push(Math.log(baseline[i].c / baseline[i - 1].c));
		}
	}
	if (returns.length < Math.floor(lookback * 0.7)) return null;

	const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
	const variance =
		returns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (returns.length - 1);
	const stdDev = Math.sqrt(variance);
	if (!Number.isFinite(stdDev) || stdDev <= 0) return null;

	const latestReturn =
		liveChangePct != null &&
		Number.isFinite(liveChangePct) &&
		liveChangePct > -99
			? Math.log(1 + liveChangePct / 100)
			: Math.log(latest.c / prev.c);
	return latestReturn / stdDev;
}

/**
 * Computes change and percentage change across an ordered macro series over N observations.
 */
export function seriesDelta(
	series: Array<{ date: string; value: number }> | undefined,
	lookbackPoints: number,
): {
	latest: number;
	prior: number;
	delta: number;
	pctChange: number;
	date: string;
} | null {
	if (!series || series.length < 2 || lookbackPoints <= 0) return null;
	const latest = series[series.length - 1];
	const priorIdx = Math.max(0, series.length - 1 - lookbackPoints);
	if (priorIdx >= series.length - 1) return null;
	const prior = series[priorIdx];
	if (!Number.isFinite(latest.value) || !Number.isFinite(prior.value))
		return null;

	const delta = latest.value - prior.value;
	const pctChange =
		prior.value !== 0 ? (delta / Math.abs(prior.value)) * 100 : 0;

	return {
		latest: latest.value,
		prior: prior.value,
		delta,
		pctChange,
		date: latest.date,
	};
}

/**
 * Computes change and percentage change across an ordered macro series anchored
 * by calendar days instead of row count so holidays do not skew lookbacks.
 */
export function seriesDeltaByDays(
	series: Array<{ date: string; value: number }> | undefined,
	calendarDays: number,
	toleranceDays = 10,
): {
	latest: number;
	prior: number;
	delta: number;
	pctChange: number;
	date: string;
} | null {
	if (!series || series.length < 2 || calendarDays <= 0) return null;
	const latest = series[series.length - 1];
	const latestMs = Date.parse(latest.date);
	if (!Number.isFinite(latestMs) || !Number.isFinite(latest.value)) return null;
	const targetMs = latestMs - calendarDays * 86_400_000;
	const maxAnchorGapMs = Math.max(toleranceDays, 5) * 86_400_000;
	let prior: { date: string; value: number } | undefined;
	let bestGap = Infinity;
	for (let i = series.length - 2; i >= 0; i--) {
		const row = series[i];
		const rowMs = Date.parse(row.date);
		if (
			!Number.isFinite(rowMs) ||
			!Number.isFinite(row.value) ||
			rowMs >= latestMs
		)
			continue;
		const gap = Math.abs(rowMs - targetMs);
		if (rowMs <= targetMs) {
			if (targetMs - rowMs <= maxAnchorGapMs && gap < bestGap) {
				prior = row;
				bestGap = gap;
			}
			break;
		}
		if (gap <= maxAnchorGapMs && gap < bestGap) {
			prior = row;
			bestGap = gap;
		}
	}
	if (!prior || prior.date === latest.date) return null;
	const delta = latest.value - prior.value;
	const pctChange =
		prior.value !== 0 ? (delta / Math.abs(prior.value)) * 100 : 0;
	return {
		latest: latest.value,
		prior: prior.value,
		delta,
		pctChange,
		date: latest.date,
	};
}

/**
 * Derives BTC implied realized price using the spot close nearest the MVRV observation date.
 */
export function resolveAlignedRealizedPrice(
	spotPrice: number | null,
	btcDaily: PricePointLike[],
	mvrvVal: number | null,
	mvrvAsOf?: string,
): number | null {
	if (mvrvVal == null || !Number.isFinite(mvrvVal) || mvrvVal <= 0) return null;
	let spotRef = spotPrice;
	if (mvrvAsOf && btcDaily.length > 0) {
		const targetMs = Date.parse(mvrvAsOf);
		if (Number.isFinite(targetMs)) {
			let bestPt = btcDaily[btcDaily.length - 1];
			let bestDiff = Infinity;
			for (const pt of btcDaily) {
				if (pt.t == null) continue;
				const ptMs = pt.t < 1e11 ? pt.t * 1000 : pt.t;
				const diff = Math.abs(ptMs - targetMs);
				if (diff < bestDiff) {
					bestDiff = diff;
					bestPt = pt;
				}
			}
			if (bestDiff <= 7 * 86_400_000 && bestPt.c > 0) {
				spotRef = bestPt.c;
			}
		}
	}
	return spotRef != null && spotRef > 0 ? spotRef / mvrvVal : null;
}

/**
 * Maximum close over the trailing N observations (or all available points if fewer).
 */
export function trailingHigh(
	points: PricePointLike[],
	lookback = 252,
): number | null {
	if (!points || points.length === 0 || lookback <= 0) return null;
	const slice = points.slice(-lookback);
	let high = -Infinity;
	for (const pt of slice) {
		if (Number.isFinite(pt.c) && pt.c > high) high = pt.c;
	}
	return high > 0 ? high : null;
}

/**
 * Pearson correlation of aligned daily log returns over the trailing lookback window.
 */
export function rollingCorrelation(
	seriesA: PricePointLike[],
	seriesB: PricePointLike[],
	lookback = 30,
	minOverlap = 20,
): number | null {
	if (!seriesA?.length || !seriesB?.length || lookback < 5) return null;
	const toDay = (t: number) =>
		Math.floor((t < 1e11 ? t * 1000 : t) / 86_400_000);
	const mapA = new Map<number, number>();
	for (const p of seriesA) {
		if (p.t != null && Number.isFinite(p.c) && p.c > 0)
			mapA.set(toDay(p.t), p.c);
	}
	const aligned: Array<[number, number]> = [];
	const mapB = new Map<number, number>();
	for (const p of seriesB) {
		if (p.t != null && Number.isFinite(p.c) && p.c > 0)
			mapB.set(toDay(p.t), p.c);
	}
	const days = [...mapA.keys()]
		.filter((d) => mapB.has(d))
		.sort((a, b) => a - b)
		.slice(-(lookback + 1));
	for (const d of days) {
		aligned.push([mapA.get(d)!, mapB.get(d)!]);
	}
	if (aligned.length < minOverlap + 1) return null;
	const retA: number[] = [];
	const retB: number[] = [];
	for (let i = 1; i < aligned.length; i++) {
		retA.push(Math.log(aligned[i][0] / aligned[i - 1][0]));
		retB.push(Math.log(aligned[i][1] / aligned[i - 1][1]));
	}
	const n = retA.length;
	const meanA = retA.reduce((s, v) => s + v, 0) / n;
	const meanB = retB.reduce((s, v) => s + v, 0) / n;
	let num = 0;
	let denA = 0;
	let denB = 0;
	for (let i = 0; i < n; i++) {
		const da = retA[i] - meanA;
		const db = retB[i] - meanB;
		num += da * db;
		denA += da * da;
		denB += db * db;
	}
	const denom = Math.sqrt(denA * denB);
	if (!Number.isFinite(denom) || denom <= 0) return null;
	return Number(Math.max(-1, Math.min(1, num / denom)).toFixed(2));
}

function isoWeekKey(t: number): string {
	const ms = t < 1e11 ? t * 1000 : t;
	const d = new Date(ms);
	const utc = new Date(
		Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
	);
	const day = utc.getUTCDay() || 7;
	utc.setUTCDate(utc.getUTCDate() + 4 - day);
	const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
	const week = Math.ceil(
		((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
	);
	return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function weeklyCloses(points: PricePointLike[]): Map<string, number> {
	const sorted = [...points]
		.filter((p) => p.t != null && Number.isFinite(p.c) && p.c > 0)
		.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
	const map = new Map<string, number>();
	for (const p of sorted) {
		map.set(isoWeekKey(p.t!), p.c);
	}
	return map;
}

/**
 * Weekly-aligned Pearson correlation using last close of each ISO week.
 * Eliminates UTC close-time offsets (JKSE vs SPX vs BTC) and 72h weekend jumps.
 */
export function weeklyAlignedCorrelation(
	seriesA: PricePointLike[],
	seriesB: PricePointLike[],
	lookbackWeeks = 16,
	minOverlap = 10,
): number | null {
	if (!seriesA?.length || !seriesB?.length || lookbackWeeks < minOverlap)
		return null;
	const mapA = weeklyCloses(seriesA);
	const mapB = weeklyCloses(seriesB);
	const weeks = [...mapA.keys()]
		.filter((w) => mapB.has(w))
		.sort()
		.slice(-(lookbackWeeks + 1));
	if (weeks.length < minOverlap + 1) return null;
	const retA: number[] = [];
	const retB: number[] = [];
	for (let i = 1; i < weeks.length; i++) {
		retA.push(Math.log(mapA.get(weeks[i])! / mapA.get(weeks[i - 1])!));
		retB.push(Math.log(mapB.get(weeks[i])! / mapB.get(weeks[i - 1])!));
	}
	const n = retA.length;
	const meanA = retA.reduce((s, v) => s + v, 0) / n;
	const meanB = retB.reduce((s, v) => s + v, 0) / n;
	let num = 0;
	let denA = 0;
	let denB = 0;
	for (let i = 0; i < n; i++) {
		const da = retA[i] - meanA;
		const db = retB[i] - meanB;
		num += da * db;
		denA += da * da;
		denB += db * db;
	}
	const denom = Math.sqrt(denA * denB);
	if (!Number.isFinite(denom) || denom <= 0) return null;
	return Number(Math.max(-1, Math.min(1, num / denom)).toFixed(2));
}

/** Computes annualized portfolio volatility sqrt(w' * Sigma * w) from weekly log returns. */
export function weeklyPortfolioVolatilityPct(
	sleeves: Array<{ weight: number; points: PricePointLike[] }>,
	lookbackWeeks = 16,
	minOverlap = 10,
): number | null {
	const active = sleeves.filter(
		(s) => s.weight > 0 && s.points.length >= minOverlap + 1,
	);
	if (active.length === 0) return null;
	const wSum = active.reduce((sum, s) => sum + s.weight, 0);
	if (wSum <= 0) return null;
	const weights = active.map((s) => s.weight / wSum);
	const maps = active.map((s) => weeklyCloses(s.points));
	const commonWeeks = [...maps[0].keys()]
		.filter((w) => maps.every((m) => m.has(w)))
		.sort()
		.slice(-(lookbackWeeks + 1));
	if (commonWeeks.length < minOverlap + 1) return null;

	const returns = maps.map((m) => {
		const r: number[] = [];
		for (let i = 1; i < commonWeeks.length; i++) {
			r.push(Math.log(m.get(commonWeeks[i])! / m.get(commonWeeks[i - 1])!));
		}
		return r;
	});
	const n = returns[0].length;
	const means = returns.map((r) => r.reduce((s, v) => s + v, 0) / n);
	const k = active.length;
	let portVarWeekly = 0;
	for (let i = 0; i < k; i++) {
		for (let j = 0; j < k; j++) {
			let cov = 0;
			for (let t = 0; t < n; t++) {
				cov += (returns[i][t] - means[i]) * (returns[j][t] - means[j]);
			}
			cov /= Math.max(1, n - 1);
			portVarWeekly += weights[i] * weights[j] * cov;
		}
	}
	if (!Number.isFinite(portVarWeekly) || portVarWeekly <= 0) return null;
	return Number((Math.sqrt(portVarWeekly * 52) * 100).toFixed(1));
}
