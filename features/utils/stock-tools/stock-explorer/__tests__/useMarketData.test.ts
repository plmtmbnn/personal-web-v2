import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useMarketData } from "../hooks/useMarketData";
import { resolveStockForeignNetIdr } from "../utils";
import type { IDXStock, ScoreWeights } from "../types";

const mockWeights: ScoreWeights = {
	price: 25,
	volume: 25,
	foreign: 20,
	liquidity: 15,
	volatility: 15,
};

describe("useMarketData Hook", () => {
	it("calculates market-cap weighted IHSG return and dual foreign net flow", () => {
		// Mock 2 stocks with realistic IDX proportions
		const rawStocks: IDXStock[] = [
			{
				No: 1,
				IDStockSummary: 1,
				Date: "2026-10-07",
				StockCode: "BBCA",
				StockName: "Bank Central Asia",
				Remarks: "",
				Previous: 6100,
				OpenPrice: 6100,
				FirstTrade: 6100,
				High: 6150,
				Low: 6025,
				Close: 6050,
				Change: -50, // -0.8197%
				Volume: 162690800,
				Value: 982525082500, // ~6039 VWAP
				Frequency: 24500,
				IndexIndividual: 100,
				Offer: 6050,
				OfferVolume: 1000,
				Bid: 6025,
				BidVolume: 1000,
				ListedShares: 123275000000, // Cap = ~745.8T
				TradebleShares: 123275000000,
				WeightForIndex: 1,
				ForeignBuy: 93011500,
				ForeignSell: 142705300, // NetVol = -49,693,800
				DelistingDate: "",
				NonRegularVolume: 0,
				NonRegularValue: 0,
				NonRegularFrequency: 0,
				persen: null,
				percentage: null,
			},
			{
				No: 2,
				IDStockSummary: 2,
				Date: "2026-10-07",
				StockCode: "BBRI",
				StockName: "Bank Rakyat Indonesia",
				Remarks: "",
				Previous: 3160,
				OpenPrice: 3160,
				FirstTrade: 3160,
				High: 3180,
				Low: 3120,
				Close: 3140,
				Change: -20, // -0.6329%
				Volume: 88629800,
				Value: 277951508000, // ~3136 VWAP
				Frequency: 18200,
				IndexIndividual: 100,
				Offer: 3140,
				OfferVolume: 1000,
				Bid: 3120,
				BidVolume: 1000,
				ListedShares: 151559000000, // Cap = ~475.9T
				TradebleShares: 151559000000,
				WeightForIndex: 1,
				ForeignBuy: 72559000,
				ForeignSell: 31259700, // NetVol = +41,299,300
				DelistingDate: "",
				NonRegularVolume: 0,
				NonRegularValue: 0,
				NonRegularFrequency: 0,
				persen: null,
				percentage: null,
			},
		];

		const { result } = renderHook(() => useMarketData(rawStocks, mockWeights));
		const { marketHealth, processed } = result.current;

		// Cap-weighted return should be negative around -0.75%
		expect(marketHealth.marketReturn).toBeLessThan(0);
		expect(marketHealth.marketReturn.toFixed(2)).toBe("-0.75");

		// Foreign Net Volume in shares
		expect(marketHealth.netForeignVolume).toBe(
			rawStocks[0].ForeignBuy -
				rawStocks[0].ForeignSell +
				(rawStocks[1].ForeignBuy - rawStocks[1].ForeignSell),
		);

		// Foreign Net Value should be computed in IDR using VWAP
		expect(marketHealth.netForeignValue).toBeLessThan(0);
		expect(processed[0].ForeignNet).toBeLessThan(0);
		expect(processed[1].ForeignNet).toBeGreaterThan(0);

		// Microstructure & Bandarmology Telemetry assertions
		expect(processed[0].TurnoverTier).toBe("Mega");
		expect(processed[0].BidOfferPressure).toBe(50); // 1000 bid / (1000 bid + 1000 offer) = 50%
		expect(processed[0].AvgValuePerTx).toBeGreaterThan(0);
		expect(processed[0].AvgValuePerTx).toBe(
			Math.round(rawStocks[0].Value / rawStocks[0].Frequency),
		);
		// BBCA previous 6100 (>5000 -> 20% limit)
		expect(processed[0].ARALimitPrice).toBeGreaterThan(6100);
		expect(processed[0].ARBLimitPrice).toBeLessThan(6100);
		expect(processed[0].ARARisk).toBe("Normal");
		expect(processed[0].Opportunity).toBe("Blue Chip");
	});

	it("correctly identifies ASMI (Previous 33 -> Close 44, +35%) as ARA with zero offers", () => {
		const asmiStock: IDXStock[] = [
			{
				No: 69,
				IDStockSummary: 4108744,
				Date: "2026-10-07",
				StockCode: "ASMI",
				StockName: "Asuransi Maximus Graha Persada Tbk.",
				Remarks: "",
				Previous: 33,
				OpenPrice: 34,
				FirstTrade: 34,
				High: 44,
				Low: 32,
				Close: 44,
				Change: 11,
				Volume: 631168400,
				Value: 25400397800,
				Frequency: 13021,
				IndexIndividual: 81.5,
				Offer: 0,
				OfferVolume: 0,
				Bid: 44,
				BidVolume: 95216900,
				ListedShares: 8958380460,
				TradebleShares: 8958380460,
				WeightForIndex: 4828567068,
				ForeignSell: 40942400,
				ForeignBuy: 31537700,
				DelistingDate: "",
				NonRegularVolume: 0,
				NonRegularValue: 0,
				NonRegularFrequency: 0,
				persen: null,
				percentage: null,
			},
		];

		const { result } = renderHook(() => useMarketData(asmiStock, mockWeights));
		const asmi = result.current.processed[0];

		expect(asmi.ARALimitPrice).toBe(44);
		expect(asmi.ARBLimitPrice).toBe(31);
		expect(asmi.ARARisk).toBe("ARA");
		expect(asmi.BidOfferPressure).toBe(100); // 100% Bids, 0% Offers
		expect(asmi.Sector).toBe("Banking");
		expect(asmi.TradePlan).toBeDefined();
	});

	it("detects -7% regular ARB lock, two-sided ForeignGrossSharePct, null FreeFloatPct, and AvgTicketRatio10D", () => {
		const rawStocks: IDXStock[] = [
			{
				No: 1,
				IDStockSummary: 10,
				Date: "2026-10-16",
				StockCode: "DUMP",
				StockName: "Dump Coal Tbk",
				Remarks: "--MO1SD2F70300A121------------",
				Previous: 1000,
				OpenPrice: 990,
				FirstTrade: 990,
				High: 995,
				Low: 930,
				Close: 930,
				Change: -70,
				Volume: 10_000_000,
				Value: 9_400_000_000,
				Frequency: 2000,
				IndexIndividual: 100,
				Offer: 930,
				OfferVolume: 50000,
				Bid: 0,
				BidVolume: 0,
				ListedShares: 1_000_000_000,
				TradebleShares: 120_000_000,
				WeightForIndex: 1,
				ForeignBuy: 2_000_000,
				ForeignSell: 2_000_000,
				DelistingDate: "",
				NonRegularVolume: 0,
				NonRegularValue: 0,
				NonRegularFrequency: 0,
				persen: null,
				percentage: null,
			},
		];

		const ringBuffer = {
			"2026-10-15": {
				DUMP: {
					c: 1000,
					h: 1010,
					l: 990,
					v: 5_000_000,
					val: 5_000_000_000,
					f: 2500, // baseline ticket = 2M/tx vs today 4.7M/tx
					fn: 0,
				},
			},
		};

		const { result } = renderHook(() =>
			useMarketData(rawStocks, mockWeights, ringBuffer),
		);
		const stock = result.current.processed[0];

		expect(stock.ARBLimitPrice).toBe(930);
		expect(stock.ARARisk).toBe("ARB");
		expect(stock.ForeignGrossSharePct).toBe(20);
		expect(stock.FreeFloatPct).toBeNull();
		expect(stock.AvgTicketRatio10D).toBe(2.35);
	});

	it("enriches stocks with 10-day ring buffer RVOL, ForeignStreakDays, High10D, Low10D, and Return5D", () => {
		const rawStocks: IDXStock[] = [
			{
				No: 1,
				IDStockSummary: 1,
				Date: "2026-10-16",
				StockCode: "ADRO",
				StockName: "Alamtri Resources Indonesia Tbk",
				Remarks: "",
				Previous: 3600,
				OpenPrice: 3610,
				FirstTrade: 3610,
				High: 3720,
				Low: 3600,
				Close: 3700,
				Change: 100,
				Volume: 80000000,
				Value: 292000000000,
				Frequency: 14000,
				IndexIndividual: 100,
				Offer: 3710,
				OfferVolume: 1000,
				Bid: 3700,
				BidVolume: 2000,
				ListedShares: 31985962000,
				TradebleShares: 31985962000,
				WeightForIndex: 1,
				ForeignBuy: 40000000,
				ForeignSell: 20000000,
				DelistingDate: "",
				NonRegularVolume: 0,
				NonRegularValue: 0,
				NonRegularFrequency: 0,
				persen: null,
				percentage: null,
			},
		];

		const ringBuffer = {
			"2026-10-12": {
				ADRO: {
					c: 3400,
					h: 3450,
					l: 3380,
					v: 40000000,
					val: 136000000000,
					f: 7000,
					fn: 15000000000,
				},
			},
			"2026-10-13": {
				ADRO: {
					c: 3480,
					h: 3500,
					l: 3410,
					v: 42000000,
					val: 146000000000,
					f: 7500,
					fn: 22000000000,
				},
			},
			"2026-10-14": {
				ADRO: {
					c: 3550,
					h: 3580,
					l: 3470,
					v: 45000000,
					val: 159000000000,
					f: 8000,
					fn: 18000000000,
				},
			},
			"2026-10-15": {
				ADRO: {
					c: 3600,
					h: 3620,
					l: 3530,
					v: 44000000,
					val: 158000000000,
					f: 8200,
					fn: 25000000000,
				},
			},
		};

		const { result } = renderHook(() =>
			useMarketData(rawStocks, mockWeights, ringBuffer),
		);
		const adro = result.current.processed[0];

		expect(adro.Sector).toBe("Energy");
		expect(adro.ForeignStreakDays).toBe(5);
		expect(adro.RVOL).toBeGreaterThan(1.5);
		expect(adro.High10D).toBe(3720);
		expect(adro.Low10D).toBe(3380);
		expect(adro.Return5D).toBeGreaterThan(8.0);
	});

	it("classifies two-sided foreign share volume exceeding 1.02x Volume as shares rather than IDR", () => {
		const resolved = resolveStockForeignNetIdr({
			No: 1,
			IDStockSummary: 1,
			Date: "2026-10-07",
			StockCode: "BBCA",
			StockName: "Bank Central Asia Tbk",
			Remarks: "--",
			Previous: 9100,
			OpenPrice: 9100,
			FirstTrade: 9100,
			High: 9200,
			Low: 9000,
			Close: 9100,
			Change: 0,
			Volume: 162_700_000,
			Value: 1_480_570_000_000,
			Frequency: 50000,
			IndexIndividual: 100,
			Offer: 9125,
			OfferVolume: 1000,
			Bid: 9100,
			BidVolume: 1000,
			ListedShares: 123_275_000_000,
			TradebleShares: 123_275_000_000,
			WeightForIndex: 1,
			ForeignBuy: 93_000_000,
			ForeignSell: 142_700_000,
			DelistingDate: "",
			NonRegularVolume: 0,
			NonRegularValue: 0,
			NonRegularFrequency: 0,
			persen: null,
			percentage: null,
		});
		expect(resolved.unit).toBe("shares");
		expect(resolved.netIdr).toBeCloseTo((93_000_000 - 142_700_000) * 9100, -5);
	});
});
