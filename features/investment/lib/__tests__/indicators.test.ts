import { describe, it, expect } from "vitest";
import {
	sma,
	distancePct,
	maSlopePct,
	drawdownFromHigh,
	realizedVol,
	rsi,
	sahmRule,
	getHalvingCyclePhase,
	linearRamp,
	downsideRealizedVol,
	weeklySma,
	returnZScore,
	seriesDelta,
	seriesDeltaByDays,
	resolveAlignedRealizedPrice,
	trailingHigh,
	rollingCorrelation,
} from "../indicators";

describe("Investment Indicators", () => {
	it("calculates SMA correctly", () => {
		const points = [{ c: 10 }, { c: 20 }, { c: 30 }, { c: 40 }, { c: 50 }];
		expect(sma(points, 3)).toBe(40); // (30+40+50)/3
		expect(sma(points, 5)).toBe(30); // 150/5
		expect(sma(points, 6)).toBeNull(); // not enough points
	});

	it("calculates percentage distance from MA", () => {
		expect(distancePct(110, 100)).toBe(10);
		expect(distancePct(90, 100)).toBe(-10);
		expect(distancePct(100, null)).toBeNull();
		expect(distancePct(100, 0)).toBeNull();
	});

	it("calculates MA slope", () => {
		// 15 points rising steadily
		const points = Array.from({ length: 20 }, (_, i) => ({ c: 100 + i * 2 }));
		const slope = maSlopePct(points, 5, 5);
		expect(slope).not.toBeNull();
		expect(slope!).toBeGreaterThan(0);
	});

	it("calculates drawdown from 52-week high", () => {
		expect(drawdownFromHigh(90, 100)).toBe(-10);
		expect(drawdownFromHigh(100, 100)).toBe(0);
		expect(drawdownFromHigh(110, 100)).toBe(0); // at or above high
		expect(drawdownFromHigh(null, 100)).toBeNull();
	});

	it("calculates annualized realized volatility", () => {
		const points = Array.from({ length: 40 }, (_, i) => ({
			c: 100 + Math.sin(i) * 5,
		}));
		const vol = realizedVol(points, 30);
		expect(vol).not.toBeNull();
		expect(vol!).toBeGreaterThan(0);
	});

	it("calculates RSI", () => {
		// Strictly rising price
		const rising = Array.from({ length: 20 }, (_, i) => ({ c: 100 + i * 5 }));
		expect(rsi(rising, 14)).toBe(100);

		// Flat price
		const flat = Array.from({ length: 20 }, () => ({ c: 100 }));
		expect(rsi(flat, 14)).toBe(100);
	});

	it("calculates Sahm Rule accurately", () => {
		// 20 months of unemployment data
		// baseline 4.0, then rising to 4.8
		const unrateData = [
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.0 },
			{ value: 4.2 },
			{ value: 4.5 },
			{ value: 4.9 },
		];

		const result = sahmRule(unrateData);
		expect(result.triggered).toBe(true);
		expect(result.value!).toBeGreaterThanOrEqual(0.5);
	});

	it("calculates halving cycle phase", () => {
		const testDate = new Date("2024-10-20");
		const cycle = getHalvingCyclePhase(testDate);
		expect(cycle.monthsElapsed).toBe(6);
		expect(cycle.phase).toContain("Euphoria");
	});

	it("clamps and interpolates linearRamp accurately", () => {
		expect(linearRamp(0, -3, 15, 3, 85)).toBe(50);
		expect(linearRamp(-10, -3, 15, 3, 85)).toBe(15);
		expect(linearRamp(10, -3, 15, 3, 85)).toBe(85);
		expect(linearRamp(100, 98, 85, 106, 15)).toBe(67.5);
	});

	it("computes downsideRealizedVol ignoring upside spikes", () => {
		const upsideBreakout = Array.from({ length: 35 }, (_, i) => ({
			c: 100 * 1.04 ** i,
		}));
		expect(downsideRealizedVol(upsideBreakout, 30, 365)).toBe(0);

		const selloff = Array.from({ length: 35 }, (_, i) => ({
			c: 100 * 0.97 ** i,
		}));
		expect(downsideRealizedVol(selloff, 30, 365)).toBeGreaterThan(30);
	});

	it("resamples daily closes into weeklySma", () => {
		const daily = Array.from({ length: 1410 }, (_, i) => ({
			t: 1_577_836_800 + i * 86_400, // daily timestamps starting 2020-01-01
			c: 100,
		}));
		expect(weeklySma(daily, 200)).toBe(100);
		expect(weeklySma(daily.slice(0, 700), 200)).toBeNull();
	});

	it("computes 20-day returnZScore and seriesDelta", () => {
		const pts = Array.from({ length: 22 }, (_, i) => ({
			c: 100 + (i % 2 === 0 ? 0.5 : -0.5),
		}));
		pts.push({ c: 94 }); // sudden -6% drop
		const z = returnZScore(pts, 20);
		expect(z).not.toBeNull();
		expect(z!).toBeLessThan(-2.0);

		const series = [
			{ date: "2026-09-01", value: 100 },
			{ date: "2026-09-08", value: 103 },
			{ date: "2026-09-15", value: 105 },
		];
		const d = seriesDelta(series, 2);
		expect(d?.delta).toBe(5);
		expect(d?.pctChange).toBe(5);

		const calmPts = Array.from({ length: 24 }, (_, i) => ({
			c: 100 + (i % 2 === 0 ? 0.5 : -0.5),
		}));
		const zLive = returnZScore(calmPts, 20, -2.5);
		expect(zLive).not.toBeNull();
		expect(zLive!).toBeLessThan(-2.0);
	});

	it("computes trailingHigh and rollingCorrelation on aligned daily points", () => {
		const ptsA = Array.from({ length: 35 }, (_, i) => ({
			t: 1700000000 + i * 86400,
			c: 100 + i * 2 + (i % 3 === 0 ? 5 : -2),
		}));
		const ptsB = ptsA.map((p) => ({ t: p.t, c: p.c * 10 }));
		expect(trailingHigh(ptsA, 10)).toBe(
			Math.max(...ptsA.slice(-10).map((p) => p.c)),
		);
		expect(rollingCorrelation(ptsA, ptsB, 30)).toBe(1);
		expect(
			rollingCorrelation(ptsA.slice(0, 5), ptsB.slice(0, 5), 30),
		).toBeNull();
	});

	it("anchors seriesDeltaByDays by calendar days across gaps", () => {
		const rows = [
			{ date: "2026-09-01", value: 4.0 },
			{ date: "2026-09-20", value: 4.2 },
			{ date: "2026-09-29", value: 4.5 },
		];
		const res = seriesDeltaByDays(rows, 28, 10);
		expect(res?.prior).toBe(4.0);
		expect(res?.delta).toBeCloseTo(0.5);
	});

	it("aligns BTC implied realized price to the MVRV observation date", () => {
		const btcPts = [
			{ t: Date.parse("2026-10-01T00:00:00Z") / 1000, c: 80000 },
			{ t: Date.parse("2026-10-04T00:00:00Z") / 1000, c: 100000 },
		];
		expect(
			resolveAlignedRealizedPrice(100000, btcPts, 2.0, "2026-10-01T00:00:00Z"),
		).toBe(40000);
	});
});
