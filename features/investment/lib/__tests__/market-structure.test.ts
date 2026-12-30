import { describe, expect, it } from "vitest";
import { analyzeMarketStructure } from "../market-structure";
import type { PricePoint } from "@/services/market-data/types";

function makeBar(
	day: number,
	o: number,
	h: number,
	l: number,
	c: number,
	v: number,
): PricePoint {
	return {
		t: Date.UTC(2026, 0, 1 + day) / 1000,
		o,
		h,
		l,
		c,
		v,
	};
}

describe("analyzeMarketStructure", () => {
	it("returns null when fewer than 35 valid volume-bearing bars exist", () => {
		const bars = Array.from({ length: 20 }, (_, i) =>
			makeBar(i, 100, 102, 99, 101, 1000),
		);
		expect(analyzeMarketStructure(bars)).toBeNull();
		const zeroVol = Array.from({ length: 40 }, (_, i) =>
			makeBar(i, 100, 102, 99, 101, 0),
		);
		expect(analyzeMarketStructure(zeroVol)).toBeNull();
	});

	it("tracks active distribution days and enters correction at 6+ effective days", () => {
		const bars: PricePoint[] = [];
		let price = 100;
		for (let i = 0; i < 35; i++) {
			price += 0.3;
			bars.push(makeBar(i, price - 0.2, price + 0.5, price - 0.5, price, 1000));
		}
		for (let i = 0; i < 7; i++) {
			price *= 0.992;
			bars.push(
				makeBar(
					35 + i,
					price * 1.005,
					price * 1.006,
					price * 0.998,
					price,
					1200 + i * 150,
				),
			);
		}
		const summary = analyzeMarketStructure(bars, { volumeProxy: "yahoo" });
		expect(summary).not.toBeNull();
		expect(summary!.distributionDays).toBeGreaterThanOrEqual(6);
		expect(summary!.state).toBe("market_in_correction");
	});

	it("expires distribution days after a 5% rally above distribution close", () => {
		const bars: PricePoint[] = [];
		let price = 100;
		for (let i = 0; i < 36; i++) {
			bars.push(makeBar(i, price, price + 1, price - 1, price, 1000));
		}
		// One distribution day
		price = 99;
		bars.push(makeBar(36, 100, 100, 98.5, 99, 1500));
		// Rally > 5% above 99 (>= 103.95)
		for (let i = 1; i <= 5; i++) {
			price += 1.2;
			bars.push(
				makeBar(36 + i, price - 1, price + 0.5, price - 1, price, 1400),
			);
		}
		const summary = analyzeMarketStructure(bars);
		expect(summary?.distributionDays).toBe(0);
	});

	it("confirms a Follow-Through Day on rally day 4-10 with strong gain and rising volume", () => {
		const bars: PricePoint[] = [];
		let price = 100;
		for (let i = 0; i < 40; i++) {
			bars.push(makeBar(i, price, price + 0.5, price - 0.5, price, 1000));
		}
		// Push into correction with 6 distribution days
		for (let i = 0; i < 6; i++) {
			price *= 0.985;
			bars.push(
				makeBar(
					40 + i,
					price * 1.01,
					price * 1.01,
					price,
					price,
					1100 + i * 100,
				),
			);
		}
		const bottomLow = price * 0.995;
		// Day 1 bullish reversal
		price *= 1.005;
		bars.push(makeBar(46, bottomLow, price * 1.003, bottomLow, price, 1100));
		// Days 2-4 holding above Day 1 low
		for (let d = 0; d < 3; d++) {
			price *= 1.002;
			bars.push(
				makeBar(
					47 + d,
					price * 0.999,
					price * 1.004,
					bottomLow + 0.2,
					price,
					950,
				),
			);
		}
		// Day 5 Follow-Through Day: strong surge on elevated volume
		price *= 1.03;
		bars.push(
			makeBar(50, price * 0.98, price * 1.002, price * 0.975, price, 2400),
		);

		const summary = analyzeMarketStructure(bars);
		expect(summary?.ftdConfirmed).toBe(true);
		expect(summary?.ftdDate).toBeTruthy();
	});
});
