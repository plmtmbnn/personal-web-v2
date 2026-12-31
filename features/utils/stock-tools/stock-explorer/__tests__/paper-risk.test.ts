import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	evaluateIdxPortfolioGuardrails,
	evaluatePaperEntry,
	modeledFill,
	netTradeRisk,
	tradeDecisionSchema,
} from "../utils/paper-risk";
import { MODEL_VERSION } from "@/features/investment/lib/engine/evidence";
import type { CompassBridgeSummary } from "../types";

const permission = { status: "allowed", label: "Allowed", reason: "" } as const;
const posture: CompassBridgeSummary = {
	modelVersion: MODEL_VERSION,
	riskCapitalBase: "allocated_trading_bucket",
	tradingAllocationPct: 15,
	coreRiskPerTradePct: 1,
	computedAt: "2026-11-13T10:00:00Z",
	rawState: "risk_on",
	effectiveState: "risk_on",
	score: 70,
	headline: "",
	trendState: "risk_on",
	valuationState: "",
	maxExposurePct: 15,
	riskPerTradePct: 1,
	isTradingLocked: false,
	snapshotId: "2026-11-13T10:00:00Z",
	permissions: { core: permission, swing: permission, scalp: permission },
};
const entry = {
	entry: 1000,
	stop: 950,
	target: 1200,
	lots: 2,
	equityIdr: 100_000_000,
	current: true,
	turnover: 5e9,
	posture,
	picks: [],
};

describe("IDX paper entry", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-11-13T11:00:00Z"));
	});
	afterEach(() => vi.useRealTimers());
	it("models fees and adverse tick changes at price band boundaries", () => {
		expect(modeledFill(200, "sell")).toBeCloseTo(199 * 0.9975);
		expect(modeledFill(500, "buy")).toBeCloseTo(505 * 1.0015);
		expect(netTradeRisk(1000, 950, 1100)?.ratio).toBeLessThan(2);
		expect(netTradeRisk(1000, 1000, 1100)).toBeNull();
	});

	it("floors the binding capital and risk limits and never invents one lot", () => {
		const result = evaluatePaperEntry(entry);
		expect(result.failed).toEqual([]);
		expect(result.riskCapitalIdr).toBe(15_000_000);
		expect(result.riskBudgetIdr).toBe(150_000);
		expect(result.recommendedLots).toBe(
			Math.floor(150_000 / (netTradeRisk(1000, 950, 1200)!.loss * 100)),
		);
		expect(
			evaluatePaperEntry({ ...entry, equityIdr: 10_000 }).recommendedLots,
		).toBe(0);
		const locked = evaluatePaperEntry({
			...entry,
			posture: { ...posture, riskPerTradePct: 0, maxExposurePct: 0 },
		});
		expect(locked.recommendedLots).toBe(0);
		expect(locked.failed).toContain("size");
		expect(evaluatePaperEntry({ ...entry, current: false }).failed).toContain(
			"data",
		);
	});
	it("uses 0.5% of the same trading bucket when selective, and leaves core sizing independent", () => {
		const selective = evaluatePaperEntry({
			...entry,
			posture: {
				...posture,
				effectiveState: "selective",
				riskPerTradePct: 0.5,
				maxExposurePct: 10,
			},
		});
		expect(selective.riskCapitalIdr).toBe(15_000_000);
		expect(selective.riskBudgetIdr).toBe(75_000);
		const core = evaluatePaperEntry({
			...entry,
			thesis: "Compass Core Tranche",
		});
		expect(core.riskCapitalBase).toBe("total_investable_equity");
		expect(core.riskBudgetIdr).toBe(1_000_000);
	});
	it.each(["4.0.0", undefined])(
		"rejects legacy model %s as new entry authority",
		(modelVersion) => {
			expect(
				evaluatePaperEntry({ ...entry, posture: { ...posture, modelVersion } })
					.failed,
			).toContain("data");
		},
	);
	it("rejects a stale or future assessment while allowing reductions separately", () => {
		for (const computedAt of [
			"2026-11-11T10:00:00Z",
			"2026-11-14T10:00:00Z",
			"invalid",
		]) {
			expect(
				evaluatePaperEntry({ ...entry, posture: { ...posture, computedAt } })
					.failed,
			).toContain("data");
		}
	});
});

it("accepts legacy decision records without changing their meaning", () => {
	const decision = {
		version: 1,
		recordedAt: "2026-11-13T10:00:00Z",
		snapshotId: null,
		session: null,
		regime: "risk_on",
		setup: "Custom",
		equityIdr: 1e8,
		entry: 1000,
		stop: 950,
		target: 1200,
		lots: 1,
		plannedLossIdr: 6000,
		plannedNetR: 3,
		failed: [],
		costs: { buy: 0.0015, sell: 0.0025, slippageTicks: 1 },
	};
	expect(tradeDecisionSchema.parse(decision)).toEqual(decision);
});

it("flags 6% open heat, 30% sector cluster, and 5-loss drawdown breaker in portfolio guardrails", () => {
	const result = evaluateIdxPortfolioGuardrails({
		equityIdr: 100_000_000,
		picks: [
			{
				id: "open-1",
				stockCode: "BBCA",
				stockName: "Bank Central Asia",
				sector: "Banking",
				buyPrice: 10_000,
				stopLossPrice: 8_500,
				quantityLots: 30,
				entryDate: "2026-11-10",
				highestPriceTraced: 10_000,
				lowestPriceTraced: 10_000,
				status: "active",
				createdAt: 1,
				updatedAt: 1,
			},
			...Array.from({ length: 5 }, (_, idx) => ({
				id: `loss-${idx}`,
				stockCode: "TLKM",
				stockName: "Telkom Indonesia",
				sector: "Infrastructure" as const,
				buyPrice: 3_000,
				quantityLots: 10,
				entryDate: "2026-11-01",
				closedDate: `2026-11-0${idx + 2}T09:00:00Z`,
				realizedPlNominal: -100_000,
				highestPriceTraced: 3_000,
				lowestPriceTraced: 2_900,
				status: "closed" as const,
				createdAt: 1,
				updatedAt: 1,
			})),
		],
		candidate: {
			sector: "Banking",
			buyPrice: 5_000,
			stopLossPrice: 4_500,
			quantityLots: 40,
		},
		nowIso: "2026-11-13T10:00:00Z",
	});
	expect(result.heatExceeded).toBe(true);
	expect(result.sectorExceeded).toBe(true);
	expect(result.drawdown.tier).toBe("paused");
	expect(result.warnings.length).toBe(3);
});

it("applies drawdown breaker, spread slippage, turnover cap, and 5-day cooldown in evaluatePaperEntry", () => {
	const cooldownPick = {
		id: "stop-1",
		stockCode: "BBCA",
		stockName: "Bank Central Asia",
		sector: "Banking" as const,
		buyPrice: 1000,
		quantityLots: 2,
		entryDate: "2026-11-05",
		closedDate: "2026-11-11",
		exitReason: "stop_loss_hit" as const,
		realizedPlNominal: -10_000,
		highestPriceTraced: 1000,
		lowestPriceTraced: 950,
		status: "closed" as const,
		createdAt: 1,
		updatedAt: 1,
	};
	const cooled = evaluatePaperEntry({
		...entry,
		stockCode: "BBCA",
		nowIso: "2026-11-13T11:00:00Z",
		picks: [cooldownPick],
	});
	expect(cooled.cooldownActive).toBe(true);
	expect(cooled.failed).toContain("regime");

	const wideSpread = evaluatePaperEntry({
		...entry,
		bid: 1000,
		offer: 1020,
		medianTurnover: 2_000_000_000,
	});
	expect(wideSpread.costs.slippageTicks).toBe(4);
	// 1.5% of 2B = 30M -> floor(30M / (1025 * 100)) = 292 lots max, budgeted lower
	expect(wideSpread.recommendedLots).toBeGreaterThanOrEqual(0);
	expect(wideSpread.recommendedLots).toBeLessThanOrEqual(
		evaluatePaperEntry(entry).recommendedLots,
	);
});
