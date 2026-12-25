"use client";
import { currentMarketInputs } from "../lib/provenance";

import { useState } from "react";
import Link from "next/link";
import {
	LineChart,
	Building2,
	Coins,
	TrendingUp,
	TrendingDown,
	ShieldAlert,
	Flame,
	Globe,
	ArrowUpRight,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import type { InvestmentCompassData } from "@/features/investment/types";
import {
	sma,
	weeklySma,
	distancePct,
	drawdownFromHigh,
	getHalvingCyclePhase,
} from "../lib/indicators";

import MacroLens from "@/features/investment/components/MacroLens";
import { DEFAULT_THRESHOLDS } from "../config/thresholds";
import {
	EXTERNAL_CHECKS,
	type ExternalCheckGroup,
} from "../data/external-checks";
import { ChevronDown } from "lucide-react";

type TabId = "macro" | "indonesia" | "crypto";

function ExternalChecksDisclosure({ group }: { group: ExternalCheckGroup }) {
	const items = EXTERNAL_CHECKS[group];
	if (!items.length) return null;
	return (
		<details className="group pt-4 border-t border-slate-100">
			<summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 [&::-webkit-details-marker]:hidden">
				<span>External checks ({items.length})</span>
				<ChevronDown
					aria-hidden="true"
					className="w-3.5 h-3.5 text-slate-500 transition-transform group-open:rotate-180"
				/>
			</summary>
			<div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3">
				{items.map((item) => (
					<a
						key={item.id}
						href={item.url}
						target="_blank"
						rel="noopener noreferrer"
						className="min-h-11 p-3.5 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-slate-300 transition-colors flex flex-col justify-between gap-1.5 !no-underline group/link"
					>
						<div className="flex items-start justify-between gap-2">
							<div className="min-w-0">
								<span className="text-xs font-bold text-slate-900 block">
									{item.label}
								</span>
								<span className="text-xs font-medium text-slate-500">
									{item.provider}
								</span>
							</div>
							<ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover/link:text-slate-900 shrink-0 mt-0.5" />
						</div>
						<p className="text-xs text-slate-600 leading-relaxed">
							{item.readingRule}
						</p>
					</a>
				))}
			</div>
		</details>
	);
}

/**
 * Formats monetary amounts in compact units (T, B, M).
 * Numbers >= 1 Trillion (1e12) are formatted in Trillions with 2 decimals (e.g. 7418.7B -> 7.42T).
 * Numbers >= 1 Billion (1e9) are formatted in Billions with 1 decimal (e.g. 450.5B).
 * Numbers >= 1 Million (1e6) are formatted in Millions with 1 decimal (e.g. 150.0M).
 */
export function formatFlowAmount(val: number): string {
	const abs = Math.abs(val);
	if (abs >= 1e12) {
		return `${(abs / 1e12).toFixed(2)}T`;
	}
	if (abs >= 1e9) {
		return `${(abs / 1e9).toFixed(1)}B`;
	}
	if (abs >= 1e6) {
		return `${(abs / 1e6).toFixed(1)}M`;
	}
	return Math.round(abs).toLocaleString("en-US");
}

export default function MarketDataHub({
	data,
	redactNfci = false,
}: {
	data: InvestmentCompassData;
	redactNfci?: boolean;
}) {
	data = currentMarketInputs(data);
	const [activeTab, setActiveTab] = useState<TabId>("macro");
	const reduceMotion = useReducedMotion();

	const TABS = [
		{ id: "macro", label: "Global", icon: LineChart },
		{ id: "indonesia", label: "Indonesia", icon: Building2 },
		{ id: "crypto", label: "Crypto", icon: Coins },
	] as const;

	// Calculate live Indonesia metrics
	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	const ihsgPrice = ihsgQuote?.last ?? null;
	const ihsgHistory =
		data.markets.history?.["^JKSE"]?.points ??
		data.markets.history?.JKSE?.points ??
		[];
	const ihsgMa50 = sma(ihsgHistory, 50);
	const ihsgMa200 = sma(ihsgHistory, 200);
	const ihsgDd = drawdownFromHigh(ihsgPrice, ihsgQuote?.high52w ?? null);

	const usdIdrHistory = data.markets.history?.["IDR=X"]?.points ?? [];
	const idrMa50 = sma(usdIdrHistory, 50);

	const biRateSeries = data.markets.macro?.BI_POLICY_RATE?.data;
	const latestBiRate =
		biRateSeries && biRateSeries.length > 0
			? biRateSeries[biRateSeries.length - 1].value
			: null;

	const us10yVal =
		data.markets.quotes.US10Y?.last ??
		data.markets.macro?.DGS10?.data?.slice(-1)[0]?.value ??
		null;
	const idCpiSeries = data.markets.macro?.ID_CPI_YOY?.data;
	const latestIdCpi =
		idCpiSeries && idCpiSeries.length > 0
			? idCpiSeries[idCpiSeries.length - 1].value
			: null;
	const realBiRate =
		latestBiRate != null && latestIdCpi != null
			? latestBiRate - latestIdCpi
			: null;

	const ihsgFlows = data.markets.ihsgFlows;
	const eidoQuote = data.markets.quotes.EIDO;
	const eidoHistory = data.markets.history?.EIDO?.points ?? [];
	const eidoMa50 = sma(eidoHistory, 50);
	const fedFundsLatest =
		data.markets.macro?.FEDFUNDS?.data?.slice(-1)[0]?.value ?? null;
	const biFedSpreadBps =
		latestBiRate != null && fedFundsLatest != null
			? Math.round((latestBiRate - fedFundsLatest) * 100)
			: null;

	const big4Banks = [
		{ symbol: "BBCA.JK", ticker: "BBCA" },
		{ symbol: "BBRI.JK", ticker: "BBRI" },
		{ symbol: "BMRI.JK", ticker: "BMRI" },
		{ symbol: "BBNI.JK", ticker: "BBNI" },
	].map((bank) => {
		const pts = data.markets.history?.[bank.symbol]?.points ?? [];
		const liveQuote = data.markets.quotes[bank.symbol]?.last;
		const price =
			liveQuote != null && Number.isFinite(liveQuote) && liveQuote > 0
				? liveQuote
				: pts.length > 0
					? pts[pts.length - 1].c
					: null;
		const ma50 = sma(pts, 50);
		const dist50 =
			price != null && ma50 != null ? distancePct(price, ma50) : null;
		return { ...bank, price, dist50 };
	});
	const banksAbove50Count = big4Banks.filter(
		(b) => b.dist50 != null && b.dist50 >= 0,
	).length;

	const sectorBellwethers = [
		{
			symbol: "BBCA.JK",
			ticker: "BBCA",
			sector: "Financials",
			label: "Bank Central Asia",
		},
		{
			symbol: "PTBA.JK",
			ticker: "PTBA",
			sector: "Energy",
			label: "Bukit Asam",
		},
		{
			symbol: "ICBP.JK",
			ticker: "ICBP",
			sector: "Consumer",
			label: "Indofood CBP",
		},
		{
			symbol: "ANTM.JK",
			ticker: "ANTM",
			sector: "Basic Materials",
			label: "Aneka Tambang",
		},
		{
			symbol: "TLKM.JK",
			ticker: "TLKM",
			sector: "Telco/Infra",
			label: "Telkom Indonesia",
		},
		{
			symbol: "ASII.JK",
			ticker: "ASII",
			sector: "Industrial/Auto",
			label: "Astra International",
		},
	].map((item) => {
		const points = data.markets.history?.[item.symbol]?.points ?? [];
		const liveQuote = data.markets.quotes[item.symbol];
		if (points.length === 0 && liveQuote?.last == null)
			return {
				...item,
				price: null,
				ma50: null,
				dist50: null,
				changePct: null,
			};
		const price =
			liveQuote?.last != null &&
			Number.isFinite(liveQuote.last) &&
			liveQuote.last > 0
				? liveQuote.last
				: points[points.length - 1].c;
		const prev = points.length > 1 ? points[points.length - 2].c : price;
		const changePct =
			liveQuote?.changePct != null && Number.isFinite(liveQuote.changePct)
				? liveQuote.changePct
				: prev > 0
					? ((price - prev) / prev) * 100
					: 0;
		const ma50 = sma(points, 50);
		const dist50 = ma50 ? distancePct(price, ma50) : null;
		return { ...item, price, ma50, dist50, changePct };
	});

	const expandingSectorsCount = sectorBellwethers.filter(
		(s) => s.dist50 != null && s.dist50 >= 0,
	).length;
	const totalSectorsCount = sectorBellwethers.length;

	// Calculate live Crypto metrics
	const btcQuote = data.markets.quotes.BTC;
	const ethQuote = data.markets.quotes.ETH;
	const btcHistory = data.markets.history?.["BTC-USD"]?.points ?? [];
	const ethHistory = data.markets.history?.["ETH-USD"]?.points ?? [];
	const btcMa200 = sma(btcHistory, 200);
	const btcMa200w = weeklySma(btcHistory, 200);
	const flows = data.markets.cryptoFlows;
	const mvrvRatio =
		data.markets.cryptoOnChain?.mvrvRatio ??
		data.markets.cryptoOnChain?.mvrvZScore ??
		null;
	const impliedRealizedPrice =
		btcQuote?.last != null && mvrvRatio != null && mvrvRatio > 0
			? btcQuote.last / mvrvRatio
			: null;
	const ethBtcRatio =
		btcQuote?.last != null && btcQuote.last > 0 && ethQuote?.last != null
			? ethQuote.last / btcQuote.last
			: null;
	let ethBtcMa50: number | null = null;
	if (ethHistory.length >= 50 && btcHistory.length >= 50) {
		const btcByDay = new Map(
			btcHistory.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
		);
		const ratioSeries = ethHistory
			.map((p) => {
				const b = btcByDay.get(Math.floor((p.t ?? 0) / 86400));
				return b && b > 0 ? { c: p.c / b, t: p.t } : null;
			})
			.filter(Boolean) as Array<{ c: number; t?: number }>;
		ethBtcMa50 = sma(ratioSeries, 50);
	}
	const ethRelChange =
		ethQuote?.changePct != null && btcQuote?.changePct != null
			? ethQuote.changePct - btcQuote.changePct
			: null;
	const rawBtcDom = data.markets.cryptoGlobal?.btcDominance ?? null;
	const totalMcap = data.markets.cryptoGlobal?.totalMarketCapUsd ?? null;
	const stableSupply = flows?.totalStablecoinSupplyUsd ?? null;
	const adjBtcDom =
		rawBtcDom != null &&
		totalMcap != null &&
		stableSupply != null &&
		totalMcap > stableSupply
			? (rawBtcDom * totalMcap) / (totalMcap - stableSupply)
			: null;
	const cryptoFng = data.sentiment.crypto?.data?.[0] ?? null;
	const halving = getHalvingCyclePhase(new Date(data.fetchedAt));

	// Regional Transmission Anchors for Tab 3
	const regionalAnchors = [
		{
			id: "SPX",
			name: "S&P 500",
			region: "US Equities",
			quote: data.markets.quotes.SPX,
			inverse: false,
		},
		{
			id: "IXIC",
			name: "Nasdaq Composite",
			region: "US Tech & Beta",
			quote: data.markets.quotes.IXIC,
			inverse: false,
		},
		{
			id: "HSI",
			name: "Hang Seng",
			region: "Hong Kong / China",
			quote: data.markets.quotes.HSI,
			inverse: false,
		},
		{
			id: "N225",
			name: "Nikkei 225",
			region: "Japan / Asia-Pacific",
			quote: data.markets.quotes.N225,
			inverse: false,
		},
		{
			id: "USDJPY",
			name: "USD / JPY",
			region: "Yen Carry Monitor",
			quote: data.markets.quotes.USDJPY,
			inverse: false,
		},
		{
			id: "USDCNY",
			name: "USD / CNY",
			region: "China FX Pressure",
			quote: data.markets.quotes.USDCNY,
			inverse: true,
		},
		{
			id: "DXY",
			name: "US Dollar Index",
			region: "Global Liquidity",
			quote: data.markets.quotes.DXY,
			inverse: true,
		},
		{
			id: "US10Y",
			name: "US 10Y Yield",
			region: "Discount Rate",
			quote: data.markets.quotes.US10Y,
			inverse: true,
		},
		{
			id: "VIX",
			name: "CBOE VIX",
			region: "Equity Fear Index",
			quote: data.markets.quotes.VIX,
			inverse: true,
		},
		{
			id: "MOVE",
			name: "ICE BofA MOVE",
			region: "Bond Volatility",
			quote: data.markets.quotes.MOVE,
			inverse: true,
		},
	];

	const id10yQuote = data.markets.quotes.ID10Y;
	const id10ySpreadBps =
		id10yQuote?.last != null && us10yVal != null
			? Math.round((id10yQuote.last - us10yVal) * 100)
			: null;

	// Global Commodities Barometer
	const commodityTrend = (symbol: string, last: number | null | undefined) => {
		if (last == null) return null;
		const ma50 = sma(data.markets.history?.[symbol]?.points ?? [], 50);
		return ma50 != null ? distancePct(last, ma50) : null;
	};
	const commodityAnchors = [
		{
			id: "OIL_BRENT",
			name: "Brent Crude",
			detail: "Energy & Fuel Subsidy",
			quote: data.markets.quotes.OIL_BRENT,
			dist50: commodityTrend("BZ=F", data.markets.quotes.OIL_BRENT?.last),
		},
		{
			id: "GOLD",
			name: "Gold Spot",
			detail: "Reserve Debasement Hedge",
			quote: data.markets.quotes.GOLD,
			dist50: commodityTrend("GC=F", data.markets.quotes.GOLD?.last),
		},
		{
			id: "COPPER",
			name: "Copper Futures",
			detail: "Industrial Demand Barometer",
			quote: data.markets.quotes.COPPER,
			dist50: commodityTrend("HG=F", data.markets.quotes.COPPER?.last),
		},
	];
	const copperGoldRatio =
		data.markets.quotes.COPPER?.last && data.markets.quotes.GOLD?.last
			? (data.markets.quotes.COPPER.last / data.markets.quotes.GOLD.last) * 1000
			: null;
	const copperGoldDist50 = (() => {
		if (copperGoldRatio == null) return null;
		const cPts = data.markets.history?.["HG=F"]?.points ?? [];
		const gPts = data.markets.history?.["GC=F"]?.points ?? [];
		if (cPts.length < 50 || gPts.length < 50) return null;
		const gMap = new Map(
			gPts.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
		);
		const series = cPts
			.map((p) => {
				const g = gMap.get(Math.floor((p.t ?? 0) / 86400));
				return g && g > 0 ? { c: (p.c / g) * 1000, t: p.t } : null;
			})
			.filter(Boolean) as Array<{ c: number; t?: number }>;
		const ma50 = sma(series, 50);
		return ma50 != null ? distancePct(copperGoldRatio, ma50) : null;
	})();

	return (
		<div className="space-y-4">
			<div>
				<h2 className="text-xl font-bold text-slate-900 tracking-tight">
					Market data
				</h2>
				<p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
					Underlying prices, liquidity plumbing, flows, and external
					verification checks.
				</p>
			</div>

			{/* Unified Tabbed Card */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs">
				<div className="px-5 sm:px-7 pt-3 border-b border-slate-100">
					<div
						role="tablist"
						aria-label="Market data views"
						className="flex items-center gap-1 sm:gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x -mx-2 px-2 sm:mx-0 sm:px-0 relative"
					>
						{TABS.map((tab) => {
							const isActive = activeTab === tab.id;
							const Icon = tab.icon;
							return (
								<button
									type="button"
									key={tab.id}
									id={`tab-${tab.id}`}
									role="tab"
									aria-selected={isActive}
									tabIndex={isActive ? 0 : -1}
									aria-controls={`tabpanel-${tab.id}`}
									onClick={() => setActiveTab(tab.id)}
									onKeyDown={(event) => {
										const index = TABS.findIndex((item) => item.id === tab.id);
										let next = index;
										if (event.key === "ArrowRight")
											next = (index + 1) % TABS.length;
										else if (event.key === "ArrowLeft")
											next = (index + TABS.length - 1) % TABS.length;
										else if (event.key === "Home") next = 0;
										else if (event.key === "End") next = TABS.length - 1;
										else return;
										event.preventDefault();
										setActiveTab(TABS[next].id);
										document.getElementById(`tab-${TABS[next].id}`)?.focus();
									}}
									className={`group relative min-h-11 pb-2.5 px-3 sm:px-4 flex items-center gap-1.5 sm:gap-2 text-xs font-bold transition-colors whitespace-nowrap touch-manipulation cursor-pointer z-10 ${
										isActive
											? "text-slate-900"
											: "text-slate-500 hover:text-slate-800"
									}`}
								>
									{isActive && (
										<div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-900 rounded-full z-20" />
									)}
									<Icon
										className={`w-3.5 h-3.5 shrink-0 ${
											isActive
												? "text-slate-900"
												: "text-slate-500 group-hover:text-slate-700"
										}`}
									/>
									<span>{tab.label}</span>
								</button>
							);
						})}
					</div>
				</div>

				{/* Tab Content Area */}
				<div className="p-5 sm:p-7 relative">
					<AnimatePresence mode="wait">
						<motion.div
							key={activeTab}
							id={`tabpanel-${activeTab}`}
							role="tabpanel"
							tabIndex={0}
							aria-labelledby={`tab-${activeTab}`}
							initial={reduceMotion ? false : { opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
							transition={{ duration: reduceMotion ? 0 : 0.15 }}
							className="w-full"
						>
							{activeTab === "indonesia" && (
								<div className="space-y-6">
									<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
										<div>
											<h3 className="text-base sm:text-lg font-bold text-slate-900">
												Indonesia
											</h3>
											<p className="text-xs text-slate-500 font-medium">
												IHSG, rupiah and interest rates
											</p>
										</div>
										<span className="text-xs font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80 self-start sm:self-auto">
											IDX Composite (^JKSE)
										</span>
									</div>

									{/* Domestic Market Synthesis & Action Takeaway */}
									<div className="p-4 rounded-2xl bg-indigo-50/40 border border-indigo-100/80 space-y-1">
										<span className="text-xs font-bold text-indigo-800 block">
											Indonesia outlook
										</span>
										<p className="text-xs font-semibold text-slate-700 leading-relaxed">
											{ihsgPrice != null && ihsgMa200 != null
												? `IHSG trades ${ihsgPrice >= ihsgMa200 ? "above" : "below"} its 200D MA (${distancePct(ihsgPrice, ihsgMa200)! >= 0 ? "+" : ""}${distancePct(ihsgPrice, ihsgMa200)?.toFixed(1)}%) with ${expandingSectorsCount}/${totalSectorsCount} sector bellwethers above 50D MA.`
												: `Sector breadth stands at ${expandingSectorsCount}/${totalSectorsCount} bellwethers above 50D MA.`}{" "}
											{realBiRate != null &&
												`Real BI policy rate is ${realBiRate >= 0 ? "+" : ""}${realBiRate.toFixed(2)}%. `}
											{ihsgPrice != null &&
											ihsgMa200 != null &&
											ihsgPrice >= ihsgMa200 &&
											expandingSectorsCount >= 3
												? "Suggestion: Constructive domestic participation favors liquid Tier-1 banks and foreign inflow leaders above 50D MA."
												: idrMa50 != null &&
														data.markets.quotes.USDIDR?.last != null &&
														(distancePct(
															data.markets.quotes.USDIDR.last,
															idrMa50,
														) ?? 0) >= DEFAULT_THRESHOLDS.usdIdr.ma50StressPct
													? "Suggestion: USD/IDR trading well above its 50D MA warrants avoiding heavy importers and preserving SBN/cash buffers."
													: "Suggestion: Selective environment; focus on dividend blue-chips near 200D MA support and wait for foreign inflow confirmation."}
										</p>
									</div>

									{/* Foreign Institutional Flow Snapshot (if available) */}
									{ihsgFlows?.streakDays != null && (
										<div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
											<div className="flex items-center gap-3">
												<div
													className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border shadow-2xs ${
														ihsgFlows.streakDays >= 0
															? "bg-emerald-50 text-emerald-700 border-emerald-200"
															: "bg-rose-50 text-rose-700 border-rose-200"
													}`}
												>
													{ihsgFlows.streakDays >= 0 ? (
														<Flame className="w-5 h-5 text-emerald-700" />
													) : (
														<ShieldAlert className="w-5 h-5 text-rose-700" />
													)}
												</div>
												<div>
													<span className="text-xs font-bold text-slate-500 block">
														Net Foreign Institutional Flow
													</span>
													<span className="text-sm font-bold text-slate-900">
														{ihsgFlows.streakDays >= 0
															? `+${ihsgFlows.streakDays}-Day Net Inflow Streak`
															: `${Math.abs(ihsgFlows.streakDays)}-Day Net Outflow Streak`}
													</span>
												</div>
											</div>

											<div className="flex items-center gap-3 flex-wrap self-start sm:self-auto text-xs">
												{ihsgFlows.netBuySell1dIdr != null && (
													<div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs">
														<span className="text-xs font-bold text-slate-500 block">
															1-Day Net
														</span>
														<span
															className={`font-bold ${
																ihsgFlows.netBuySell1dIdr > 0
																	? "text-emerald-700"
																	: ihsgFlows.netBuySell1dIdr < 0
																		? "text-rose-700"
																		: "text-slate-600"
															}`}
														>
															{ihsgFlows.netBuySell1dIdr > 0
																? "+"
																: ihsgFlows.netBuySell1dIdr < 0
																	? "-"
																	: ""}
															Rp {formatFlowAmount(ihsgFlows.netBuySell1dIdr)}
														</span>
													</div>
												)}
												{ihsgFlows.netBuySell5dIdr != null && (
													<div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs">
														<span className="text-xs font-bold text-slate-500 block">
															5-Day Cumulative
														</span>
														<span
															className={`font-bold ${
																ihsgFlows.netBuySell5dIdr > 0
																	? "text-emerald-700"
																	: ihsgFlows.netBuySell5dIdr < 0
																		? "text-rose-700"
																		: "text-slate-600"
															}`}
														>
															{ihsgFlows.netBuySell5dIdr > 0
																? "+"
																: ihsgFlows.netBuySell5dIdr < 0
																	? "-"
																	: ""}
															Rp {formatFlowAmount(ihsgFlows.netBuySell5dIdr)}
														</span>
													</div>
												)}
												{ihsgFlows.netBuySell10dIdr != null && (
													<div className="bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs">
														<span className="text-xs font-bold text-slate-500 block">
															10-Day Cumulative
														</span>
														<span
															className={`font-bold ${
																ihsgFlows.netBuySell10dIdr > 0
																	? "text-emerald-700"
																	: ihsgFlows.netBuySell10dIdr < 0
																		? "text-rose-700"
																		: "text-slate-600"
															}`}
														>
															{ihsgFlows.netBuySell10dIdr > 0
																? "+"
																: ihsgFlows.netBuySell10dIdr < 0
																	? "-"
																	: ""}
															Rp {formatFlowAmount(ihsgFlows.netBuySell10dIdr)}
														</span>
													</div>
												)}
											</div>
											{ihsgFlows.crossingDistortionNote && (
												<p className="mt-2 rounded-xl border border-amber-200/90 border-l-4 border-l-amber-500 bg-white px-3 py-2 text-xs font-semibold text-amber-900">
													{ihsgFlows.crossingDistortionNote}
												</p>
											)}
										</div>
									)}

									<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
										{/* 200-Day MA Structural Baseline */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												200-Day Moving Average
											</span>
											<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
												<span className="text-xl sm:text-2xl font-bold text-slate-900">
													{ihsgMa200
														? ihsgMa200.toLocaleString("en-US", {
																minimumFractionDigits: 2,
																maximumFractionDigits: 2,
															})
														: "---"}
												</span>
												{ihsgPrice && ihsgMa200 && (
													<span
														className={`text-xs font-bold ${
															ihsgPrice >= ihsgMa200
																? "text-emerald-700"
																: "text-rose-700"
														}`}
													>
														{distancePct(ihsgPrice, ihsgMa200)! >= 0 ? "+" : ""}
														{distancePct(ihsgPrice, ihsgMa200)?.toFixed(1)}%
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												50-day average:{" "}
												<strong>
													{ihsgMa50
														? ihsgMa50.toLocaleString("en-US", {
																minimumFractionDigits: 2,
																maximumFractionDigits: 2,
															})
														: "---"}
												</strong>{" "}
												| 52-week drawdown:{" "}
												<strong>
													{ihsgDd != null ? `${ihsgDd.toFixed(1)}%` : "---"}
												</strong>
											</p>
										</div>

										{/* ID 10Y Yield */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												BI Policy Rate
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900">
													{latestBiRate != null
														? `${latestBiRate.toFixed(2)}%`
														: "---"}
												</span>
											</div>
											<p className="text-xs text-slate-500">
												Policy observation:{" "}
												<strong>
													{biRateSeries?.at(-1)?.date ?? "Unavailable"}
												</strong>{" "}
												| IDR 50D:{" "}
												<strong>
													{idrMa50
														? `Rp ${Math.round(idrMa50).toLocaleString("id-ID")}`
														: "---"}
												</strong>
											</p>
										</div>

										{/* Real BI Policy Rate & BI-Fed Spread */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												Real BI Rate &amp; Policy Spread
											</span>
											<div className="flex flex-wrap items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900">
													{realBiRate != null
														? `${realBiRate >= 0 ? "+" : ""}${realBiRate.toFixed(2)}%`
														: "---"}
												</span>
												{biFedSpreadBps != null && (
													<span
														className={`text-xs font-bold ${
															biFedSpreadBps >= 175
																? "text-emerald-700"
																: biFedSpreadBps < 100
																	? "text-rose-700"
																	: "text-slate-600"
														}`}
													>
														{biFedSpreadBps >= 0 ? "+" : ""}
														{biFedSpreadBps} bps vs Fed
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												BI rate minus CPI YoY and Fed Funds differential.
												{id10yQuote?.last != null
													? ` INDOGB 10Y: ${id10yQuote.last.toFixed(2)}%${id10ySpreadBps != null ? ` (${id10ySpreadBps >= 0 ? "+" : ""}${id10ySpreadBps} bps vs US10Y)` : ""}.`
													: " INDOGB 10Y live feed: --- (see External checks)."}
											</p>
										</div>

										{/* EIDO MSCI Indonesia Proxy */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												EIDO (MSCI Indonesia ETF)
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{eidoQuote?.last != null
														? `$${eidoQuote.last.toFixed(2)}`
														: "---"}
												</span>
												{eidoQuote?.last != null && eidoMa50 != null && (
													<span
														className={`text-xs font-bold ${
															eidoQuote.last >= eidoMa50
																? "text-emerald-700"
																: "text-rose-700"
														}`}
													>
														{distancePct(eidoQuote.last, eidoMa50)! >= 0
															? "+"
															: ""}
														{distancePct(eidoQuote.last, eidoMa50)?.toFixed(1)}%
														vs 50D
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												CPI YoY:{" "}
												<strong>
													{latestIdCpi != null
														? `${latestIdCpi.toFixed(2)}%`
														: "---"}
												</strong>{" "}
												(BI corridor 1.5% - 3.5%)
											</p>
										</div>
									</div>

									{/* Big-4 Banks Breadth Strip */}
									<div className="space-y-3 pt-3 border-t border-slate-100">
										<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
											<span className="text-xs font-bold text-slate-900">
												Big-4 banks breadth
											</span>
											<span
												className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border self-start sm:self-auto ${
													banksAbove50Count >= 3
														? "bg-emerald-50 text-emerald-700 border-emerald-200"
														: banksAbove50Count <= 1
															? "bg-rose-50 text-rose-700 border-rose-200"
															: "bg-slate-50 text-slate-700 border-slate-200"
												}`}
											>
												{banksAbove50Count}/4 Banks &gt; 50D MA
											</span>
										</div>
										<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
											{big4Banks.map((b) => {
												const isAbove = b.dist50 != null && b.dist50 >= 0;
												return (
													<div
														key={b.symbol}
														className="p-3 rounded-2xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-2"
													>
														<div>
															<span className="text-xs font-bold text-slate-900 block">
																{b.ticker}
															</span>
															<span className="text-xs font-semibold text-slate-600 tabular-nums">
																{b.price != null
																	? `Rp ${b.price.toLocaleString("id-ID")}`
																	: "---"}
															</span>
														</div>
														<span
															className={`text-xs font-bold tabular-nums ${
																b.dist50 == null
																	? "text-slate-500"
																	: isAbove
																		? "text-emerald-700"
																		: "text-rose-700"
															}`}
														>
															{b.dist50 != null
																? `${isAbove ? "+" : ""}${b.dist50.toFixed(1)}%`
																: "---"}
														</span>
													</div>
												);
											})}
										</div>
									</div>

									{/* Sector Leadership Strip */}
									<div className="space-y-3 pt-3 border-t border-slate-100">
										<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
											<div className="flex items-center gap-2">
												<TrendingUp className="w-4 h-4 text-slate-600" />
												<span className="text-xs font-bold text-slate-900 tracking-tight">
													Sector bellwethers
												</span>
											</div>
											<div className="flex items-center gap-2">
												<span
													className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${
														expandingSectorsCount >= 4
															? "bg-emerald-50 text-emerald-700 border-emerald-200"
															: expandingSectorsCount <= 2
																? "bg-rose-50 text-rose-700 border-rose-200"
																: "bg-slate-50 text-slate-700 border-slate-200"
													}`}
												>
													{expandingSectorsCount}/{totalSectorsCount} Sectors
													&gt; 50D MA
												</span>
												<span className="text-xs font-bold text-slate-500 hidden sm:inline">
													50D MA Momentum
												</span>
											</div>
										</div>

										<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
											{sectorBellwethers.map((s) => {
												const isAbove = s.dist50 != null && s.dist50 >= 0;
												return (
													<div
														key={s.symbol}
														className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-1.5"
													>
														<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
															<span className="text-xs font-bold text-slate-900 tabular-nums">
																{s.ticker}
															</span>
															<span className="text-xs font-bold text-slate-500">
																{s.sector}
															</span>
														</div>
														<div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
															<span className="text-sm font-bold text-slate-800">
																{s.price != null
																	? `Rp ${s.price.toLocaleString("id-ID")}`
																	: "---"}
															</span>
															{s.changePct != null && (
																<span
																	className={`text-xs font-bold ${
																		s.changePct >= 0
																			? "text-emerald-700"
																			: "text-rose-700"
																	}`}
																>
																	{s.changePct >= 0 ? "+" : ""}
																	{s.changePct.toFixed(1)}%
																</span>
															)}
														</div>
														<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1 border-t border-slate-200/60 text-xs">
															<span className="text-slate-500 font-medium">
																vs 50D MA:
															</span>
															{s.dist50 != null ? (
																<span
																	className={`font-bold ${
																		isAbove
																			? "text-emerald-700"
																			: "text-rose-700"
																	}`}
																>
																	{isAbove ? "+" : ""}
																	{s.dist50.toFixed(1)}%
																</span>
															) : (
																<span className="text-slate-500 font-medium">
																	---
																</span>
															)}
														</div>
													</div>
												);
											})}
										</div>
									</div>

									{/* Verified VCP Scanner Setups or Live IDX Setups */}
									{data.markets.idxSwingPicks &&
									data.markets.idxSwingPicks.length > 0 ? (
										<div className="space-y-3 pt-4 border-t border-slate-100">
											<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
												<div>
													<span className="text-xs font-bold text-slate-900 tracking-tight block">
														IDX Swing Scanner VCP setups
													</span>
													<span className="text-xs text-slate-500 font-medium">
														Confirmed Stage-2 breakouts synced from Stock
														Explorer
													</span>
												</div>
												<Link
													href="/utils/stock-explorer"
													className="text-xs font-bold text-indigo-700 hover:underline !no-underline"
												>
													Open Swing Scanner
												</Link>
											</div>
											<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
												{data.markets.idxSwingPicks.slice(0, 4).map((pick) => (
													<Link
														key={pick.symbol}
														href={`/utils/stock-explorer?q=${pick.symbol}`}
														className="p-4 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-indigo-200 hover:shadow-xs transition-colors flex flex-col justify-between gap-2.5 !no-underline group"
													>
														<div>
															<div className="flex items-center justify-between gap-2">
																<span className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors tabular-nums">
																	{pick.symbol}
																</span>
																{pick.qualityScore != null && (
																	<span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 tabular-nums">
																		Score {pick.qualityScore}
																	</span>
																)}
															</div>
															{pick.sector && (
																<div className="flex flex-wrap items-center gap-1.5 mt-0.5">
																	<span className="text-xs text-slate-500 truncate">
																		{pick.sector}
																	</span>
																	<span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
																		{/bank|financial|consumer|staple|telco/i.test(
																			pick.sector,
																		)
																			? "Core moat"
																			: "Tactical cyclical"}
																	</span>
																</div>
															)}
														</div>
														<div className="space-y-1 text-xs tabular-nums text-slate-600">
															<div className="flex justify-between">
																<span>Buy cap</span>
																<strong className="text-slate-900">
																	Rp {pick.entryHigh.toLocaleString("id-ID")}
																</strong>
															</div>
															<div className="flex justify-between">
																<span>Net R</span>
																<strong className="text-emerald-700">
																	{pick.netRAtCap.toFixed(2)}R
																</strong>
															</div>
														</div>
													</Link>
												))}
											</div>
										</div>
									) : (
										ihsgFlows?.topAlphaPicks &&
										ihsgFlows.topAlphaPicks.length > 0 && (
											<div className="space-y-3 pt-4 border-t border-slate-100">
												<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
													<div>
														<span className="text-xs font-bold text-slate-900 tracking-tight block">
															IDX setups to review
														</span>
														<span className="text-xs text-slate-500 font-medium">
															Liquid institutional setups filtered by VWAP
															absorption, foreign participation, and tick-valid
															R:R
														</span>
													</div>
													<Link
														href="/utils/stock-explorer"
														className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 !text-white text-xs font-bold transition-colors self-start sm:self-auto !no-underline"
													>
														<span>Open screener</span>
														<ArrowUpRight className="w-3.5 h-3.5 !text-slate-300" />
													</Link>
												</div>

												<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
													{ihsgFlows.topAlphaPicks.slice(0, 4).map((pick) => (
														<Link
															key={pick.code}
															href={`/utils/stock-explorer?q=${pick.code}`}
															className="p-4 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-indigo-200 hover:shadow-xs transition-colors flex flex-col justify-between gap-2.5 !no-underline group"
														>
															<div>
																<div className="flex items-center justify-between gap-2">
																	<span className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors tabular-nums">
																		{pick.code}
																	</span>
																	<span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 truncate">
																		{pick.opportunity}
																	</span>
																</div>
																<p className="text-xs font-medium text-slate-500 truncate mt-0.5">
																	{pick.name}
																</p>
															</div>

															<div className="flex items-baseline justify-between pt-1">
																<span className="text-sm font-bold text-slate-900">
																	Rp {pick.close.toLocaleString("id-ID")}
																</span>
																<span
																	className={`text-xs font-bold ${
																		pick.changePct >= 0
																			? "text-emerald-700"
																			: "text-rose-700"
																	}`}
																>
																	{pick.changePct >= 0 ? "+" : ""}
																	{pick.changePct.toFixed(2)}%
																</span>
															</div>

															<div className="pt-2 border-t border-slate-200/60 space-y-1 text-xs">
																<div className="flex justify-between text-slate-500">
																	<span>Entry / Stop:</span>
																	<span className="tabular-nums font-bold text-slate-700">
																		Rp {pick.close.toLocaleString("id-ID")} /{" "}
																		{pick.stopLoss.toLocaleString("id-ID")}
																	</span>
																</div>
																<div className="flex justify-between text-slate-500">
																	<span>
																		Target 1 ({pick.rrr.toFixed(2)} net R
																		{pick.rrr < 2 ? ", below minimum" : ""}):
																	</span>
																	<span className="tabular-nums font-bold text-emerald-700">
																		Rp {pick.target1.toLocaleString("id-ID")}
																	</span>
																</div>
															</div>
														</Link>
													))}
												</div>
											</div>
										)
									)}

									{data.markets.idxReplayStats && (
										<div className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
											<span className="font-bold text-slate-800">
												20-session replay stats (
												{data.markets.idxReplayStats.sampleSize} signals)
											</span>
											<div className="flex flex-wrap items-center gap-3 tabular-nums text-slate-700">
												<span>
													Win rate:{" "}
													<strong>
														{data.markets.idxReplayStats.winRatePct}%
													</strong>
												</span>
												<span>
													Expectancy:{" "}
													<strong
														className={
															data.markets.idxReplayStats.expectancyR >= 0
																? "text-emerald-700"
																: "text-rose-700"
														}
													>
														{data.markets.idxReplayStats.expectancyR >= 0
															? "+"
															: ""}
														{data.markets.idxReplayStats.expectancyR}R
													</strong>
												</span>
											</div>
										</div>
									)}

									<ExternalChecksDisclosure group="indonesia" />
								</div>
							)}

							{activeTab === "crypto" && (
								<div className="space-y-6">
									<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
										<div>
											<h3 className="text-base sm:text-lg font-bold text-slate-900">
												Crypto
											</h3>
											<p className="text-xs text-slate-500 font-medium">
												Bitcoin Valuation, Stablecoin Flows, and Halving Cycle
											</p>
										</div>
										<div className="flex flex-wrap items-center gap-2">
											<span className="text-xs font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
												BTC / ETH Spot &amp; Derivatives
											</span>
											<Link
												href="/utils/crypto-explorer"
												className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 !no-underline"
											>
												<span>Explore crypto setups</span>
												<ArrowUpRight aria-hidden="true" className="size-3.5" />
											</Link>
										</div>
									</div>

									{/* Crypto Market Synthesis & Action Takeaway */}
									<div className="p-4 rounded-2xl bg-indigo-50/40 border border-indigo-100/80 space-y-1">
										<span className="text-xs font-bold text-indigo-800 block">
											Crypto outlook
										</span>
										<p className="text-xs font-semibold text-slate-700 leading-relaxed">
											{btcQuote?.last != null && btcMa200 != null
												? `BTC ($${Math.round(btcQuote.last).toLocaleString("en-US")}) trades ${btcQuote.last >= btcMa200 ? "above" : "below"} its 200D MA ($${Math.round(btcMa200).toLocaleString("en-US")}).`
												: "Monitoring Bitcoin structural 200D MA baseline."}{" "}
											{impliedRealizedPrice != null &&
												`Implied MVRV 1.0x Realized Floor sits near $${Math.round(impliedRealizedPrice * DEFAULT_THRESHOLDS.crypto.mvrv.accumulation).toLocaleString("en-US")} with ${DEFAULT_THRESHOLDS.crypto.mvrv.overheat.toFixed(1)}x Cycle Overheat at $${Math.round(impliedRealizedPrice * DEFAULT_THRESHOLDS.crypto.mvrv.overheat).toLocaleString("en-US")}. `}
											{btcQuote?.last != null &&
											btcMa200 != null &&
											btcQuote.last >= btcMa200 &&
											(flows?.stablecoin30dChangePct ?? 0) >= 0
												? "Suggestion: Spot trend and stablecoin liquidity are constructive; favor BTC/ETH spot and respect altcoin dominance gates."
												: mvrvRatio != null &&
														mvrvRatio <=
															DEFAULT_THRESHOLDS.crypto.mvrv.accumulation
													? "Suggestion: On-chain valuation is in deep value floor; deploy spot BTC cold-storage tranches while avoiding leverage."
													: "Suggestion: Defensive or range-bound conditions; keep dry powder in USDC/USDT and restrict entries to major support."}
										</p>
									</div>

									<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
										{/* On-Chain MVRV Z-Score / Ratio */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												Bitcoin MVRV Valuation
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{mvrvRatio != null ? mvrvRatio.toFixed(2) : "---"}
												</span>
												{mvrvRatio != null && (
													<span
														className={`text-xs font-bold px-2 py-0.5 rounded ${
															mvrvRatio <=
															DEFAULT_THRESHOLDS.crypto.mvrv.accumulation
																? "bg-emerald-100 text-emerald-800"
																: mvrvRatio >=
																		DEFAULT_THRESHOLDS.crypto.mvrv.overheat
																	? "bg-rose-100 text-rose-800"
																	: "bg-slate-200 text-slate-700"
														}`}
													>
														{mvrvRatio <=
														DEFAULT_THRESHOLDS.crypto.mvrv.accumulation
															? "Deep Value"
															: mvrvRatio >=
																	DEFAULT_THRESHOLDS.crypto.mvrv.overheat
																? "Cycle Overheat"
																: "Neutral Zone"}
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												{impliedRealizedPrice != null
													? `1.0x Floor: $${Math.round(impliedRealizedPrice * DEFAULT_THRESHOLDS.crypto.mvrv.accumulation).toLocaleString("en-US")} | ${DEFAULT_THRESHOLDS.crypto.mvrv.overheat.toFixed(1)}x Top: $${Math.round(impliedRealizedPrice * DEFAULT_THRESHOLDS.crypto.mvrv.overheat).toLocaleString("en-US")}`
													: `Accumulation: < ${DEFAULT_THRESHOLDS.crypto.mvrv.accumulation.toFixed(2)} | Overheat: > ${DEFAULT_THRESHOLDS.crypto.mvrv.overheat.toFixed(2)}`}
											</p>
										</div>

										{/* Stablecoin Net Flow */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												Stablecoin 30D Net Issuance
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{flows?.stablecoin30dChangePct != null
														? `${flows.stablecoin30dChangePct >= 0 ? "+" : ""}${flows.stablecoin30dChangePct.toFixed(2)}%`
														: "---"}
												</span>
											</div>
											<p className="text-xs text-slate-500">
												Total:{" "}
												<strong>
													{flows?.totalStablecoinSupplyUsd
														? flows.totalStablecoinSupplyUsd >= 1e12
															? `$${(flows.totalStablecoinSupplyUsd / 1e12).toFixed(2)}T`
															: `$${(flows.totalStablecoinSupplyUsd / 1e9).toFixed(1)}B`
														: "---"}
												</strong>{" "}
												(DefiLlama)
											</p>
										</div>

										{/* BTC Funding Rate & Open Interest */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												BTC 7D Avg Funding &amp; OI
											</span>
											<div className="flex flex-wrap items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{(flows?.btcFundingRate7dAvg8hPct ??
														flows?.btcFundingRate8hPct) != null
														? `${(flows?.btcFundingRate7dAvg8hPct ?? flows?.btcFundingRate8hPct)! >= 0 ? "+" : ""}${(flows?.btcFundingRate7dAvg8hPct ?? flows?.btcFundingRate8hPct)!.toFixed(3)}%`
														: "---"}
												</span>
												{flows?.btcOpenInterestUsd != null &&
													flows.btcOpenInterestUsd > 0 && (
														<span className="text-xs font-bold text-slate-600 tabular-nums">
															OI: ${(flows.btcOpenInterestUsd / 1e9).toFixed(2)}
															B
															{flows.btcOi14dChangePct != null
																? ` (${flows.btcOi14dChangePct >= 0 ? "+" : ""}${flows.btcOi14dChangePct.toFixed(1)}% 14D)`
																: ""}
														</span>
													)}
											</div>
											<p className="text-xs text-slate-500">
												Overheated threshold: &gt; +
												{DEFAULT_THRESHOLDS.crypto.fundingOverheated.toFixed(3)}
												% ({flows?.fundingProvider ?? "OKX"}
												{flows?.btcFundingRate7dAvg8hPct == null &&
												flows?.btcFundingRate8hPct != null
													? ", single-print fallback"
													: " Perps"}
												)
											</p>
										</div>

										{/* Stablecoin-Adjusted BTC Dominance */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												{adjBtcDom != null
													? "Adjusted BTC Dominance"
													: "Bitcoin Dominance"}
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{(adjBtcDom ?? rawBtcDom) != null
														? `${(adjBtcDom ?? rawBtcDom)!.toFixed(1)}%`
														: "---"}
												</span>
												{adjBtcDom != null && rawBtcDom != null && (
													<span className="text-xs font-medium text-slate-500 tabular-nums">
														(Raw {rawBtcDom.toFixed(1)}%)
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												Altcoin gate ceiling: &lt;={" "}
												{(adjBtcDom != null
													? DEFAULT_THRESHOLDS.crypto
															.altcoinAdjustedBtcDominanceMax
													: DEFAULT_THRESHOLDS.crypto.altcoinBtcDominanceMax
												).toFixed(1)}
												%
											</p>
										</div>

										{/* Ethereum & ETH/BTC Ratio */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												Ethereum &amp; ETH/BTC Rotation
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{ethQuote?.last
														? `$${Math.round(ethQuote.last).toLocaleString("en-US")}`
														: "---"}
												</span>
												{ethQuote?.changePct != null && (
													<span
														className={`text-xs font-bold ${
															ethQuote.changePct >= 0
																? "text-emerald-700"
																: "text-rose-700"
														}`}
													>
														{ethQuote.changePct >= 0 ? "+" : ""}
														{ethQuote.changePct.toFixed(2)}%
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												{ethBtcRatio != null
													? `ETH/BTC: ${ethBtcRatio.toFixed(4)}${ethBtcMa50 != null ? (ethBtcRatio >= ethBtcMa50 ? " (> 50D MA)" : " (< 50D MA)") : ethRelChange != null ? ` (${ethRelChange >= 0 ? "+" : ""}${ethRelChange.toFixed(2)}% vs BTC)` : ""}`
													: "Smart-contract platform leader"}
											</p>
										</div>

										{/* Bitcoin 200D & 200W MA */}
										<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-2">
											<span className="text-xs font-bold text-slate-500 block">
												Bitcoin 200D &amp; 200W Baselines
											</span>
											<div className="flex items-baseline gap-2">
												<span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
													{btcMa200
														? `$${Math.round(btcMa200).toLocaleString("en-US")}`
														: "---"}
												</span>
												{btcQuote?.last && btcMa200 && (
													<span
														className={`text-xs font-bold ${
															btcQuote.last >= btcMa200
																? "text-emerald-700"
																: "text-rose-700"
														}`}
													>
														{distancePct(btcQuote.last, btcMa200)! >= 0
															? "+"
															: ""}
														{distancePct(btcQuote.last, btcMa200)?.toFixed(1)}%
													</span>
												)}
											</div>
											<p className="text-xs text-slate-500">
												200-week MA:{" "}
												<strong>
													{btcMa200w
														? `$${Math.round(btcMa200w).toLocaleString("en-US")}`
														: "---"}
												</strong>
											</p>
										</div>
									</div>

									{/* Context-Only Strip (0% Score Weight) */}
									<div className="p-4 rounded-2xl bg-slate-50/60 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
										<div className="space-y-0.5">
											<span className="text-xs font-bold text-slate-700 block">
												Sentiment &amp; cycle context (0% score weight)
											</span>
											<p className="text-xs text-slate-500">
												Halving Month +{halving.monthsElapsed}: {halving.phase}
											</p>
										</div>
										<div className="flex flex-wrap items-center gap-2 text-xs">
											<span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200/80 font-bold text-slate-700 tabular-nums">
												Fear &amp; Greed:{" "}
												{cryptoFng?.value ? `${cryptoFng.value}/100` : "---"}{" "}
												{cryptoFng?.value_classification
													? `(${cryptoFng.value_classification})`
													: ""}
											</span>
										</div>
									</div>

									<ExternalChecksDisclosure group="crypto" />
								</div>
							)}

							{activeTab === "macro" && (
								<div className="space-y-6">
									{/* Regional Contagion & Shockwave Monitor */}
									<div className="space-y-4">
										<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
											<div className="flex items-center gap-2.5">
												<Globe className="w-5 h-5 text-indigo-600" />
												<div>
													<h3 className="text-base sm:text-lg font-bold text-slate-900">
														Global markets
													</h3>
													<p className="text-xs text-slate-500 font-medium">
														Overnight US and Asian session anchors affecting
														IHSG &amp; Crypto liquidity
													</p>
												</div>
											</div>
											<span className="text-xs font-bold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80 self-start sm:self-auto">
												Contagion Monitor
											</span>
										</div>

										<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
											{regionalAnchors.map((item) => {
												const changePct = item.quote?.changePct ?? null;
												const isDownSevere =
													!item.inverse &&
													changePct != null &&
													changePct <= -1.5;
												const isVixSpike =
													item.id === "VIX" &&
													((item.quote?.last ?? 0) >= 20 ||
														(changePct != null && changePct >= 10));

												const isWarning = isDownSevere || isVixSpike;
												const isPositive =
													item.inverse && changePct != null
														? changePct <= 0
														: changePct != null && changePct >= 0;

												return (
													<div
														key={item.id}
														className={`p-3 sm:p-3.5 rounded-2xl border transition-colors ${
															isWarning
																? "bg-rose-50/50 border-rose-200/90 shadow-2xs"
																: "bg-slate-50/60 border-slate-200/70"
														}`}
													>
														<div className="flex flex-wrap items-center justify-between gap-1 mb-1">
															<span className="min-w-0 break-words text-xs font-bold text-slate-900">
																{item.name}
															</span>
															{isWarning && (
																<span className="text-xs font-bold text-rose-700 bg-rose-100/90 px-1.5 py-0.5 rounded">
																	Alert
																</span>
															)}
														</div>
														<div className="flex flex-wrap items-baseline justify-between gap-1">
															<span className="text-sm font-bold tabular-nums text-slate-900">
																{item.quote?.last != null
																	? item.id === "US10Y" || item.id === "VIX"
																		? item.quote.last.toFixed(2)
																		: item.quote.last.toLocaleString("en-US", {
																				minimumFractionDigits: 1,
																				maximumFractionDigits: 2,
																			})
																	: "---"}
															</span>
															{changePct != null && (
																<span
																	className={`text-xs font-bold flex items-center gap-0.5 ${
																		isPositive
																			? "text-emerald-700"
																			: "text-rose-700"
																	}`}
																>
																	{changePct >= 0 ? (
																		<TrendingUp className="w-3 h-3" />
																	) : (
																		<TrendingDown className="w-3 h-3" />
																	)}
																	{changePct >= 0 ? "+" : ""}
																	{changePct.toFixed(2)}%
																</span>
															)}
														</div>
														<span className="text-xs font-semibold text-slate-500 block mt-1 truncate">
															{item.region}
														</span>
													</div>
												);
											})}
										</div>
									</div>

									{/* Global Commodities Barometer */}
									<div className="pt-4 border-t border-slate-100 space-y-3">
										<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
											<div className="flex items-center gap-2">
												<TrendingUp className="w-4 h-4 text-slate-600" />
												<h4 className="text-xs font-bold text-slate-700">
													Commodities
												</h4>
											</div>
											<span className="text-xs font-bold text-slate-500">
												Indonesian Trade Balance &amp; Inflation Drivers
											</span>
										</div>

										<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
											{commodityAnchors.map((c) => {
												const changePct = c.quote?.changePct ?? null;
												const isPositive = changePct != null && changePct >= 0;
												return (
													<div
														key={c.id}
														className="p-3.5 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-1.5"
													>
														<div className="flex items-center justify-between">
															<span className="text-xs font-bold text-slate-900">
																{c.name}
															</span>
															<span className="text-xs font-bold text-slate-500">
																USD
															</span>
														</div>
														<div className="flex items-baseline justify-between">
															<span className="text-base sm:text-lg font-bold tabular-nums text-slate-900">
																{c.quote?.last != null
																	? `$${c.quote.last.toLocaleString("en-US", {
																			minimumFractionDigits: 2,
																			maximumFractionDigits: 2,
																		})}`
																	: "---"}
															</span>
															{changePct != null && (
																<span
																	className={`text-xs font-bold flex items-center gap-0.5 ${
																		isPositive
																			? "text-emerald-700"
																			: "text-rose-700"
																	}`}
																>
																	{isPositive ? "+" : ""}
																	{changePct.toFixed(2)}%
																</span>
															)}
														</div>
														<p className="text-xs font-semibold text-slate-500">
															{c.detail}
															{c.dist50 != null
																? ` (${c.dist50 >= 0 ? "+" : ""}${c.dist50.toFixed(1)}% vs 50D)`
																: ""}
														</p>
													</div>
												);
											})}
											{/* Copper / Gold Growth-vs-Safety Ratio */}
											<div className="p-3.5 rounded-2xl bg-slate-50/60 border border-slate-200/70 space-y-1.5">
												<div className="flex items-center justify-between">
													<span className="text-xs font-bold text-slate-900">
														Copper / Gold Ratio
													</span>
													<span className="text-xs font-bold text-slate-500">
														x1000
													</span>
												</div>
												<div className="flex flex-wrap items-baseline justify-between gap-1">
													<span className="text-base sm:text-lg font-bold tabular-nums text-slate-900">
														{copperGoldRatio != null
															? copperGoldRatio.toFixed(2)
															: "---"}
													</span>
													{copperGoldDist50 != null && (
														<span
															className={`text-xs font-bold tabular-nums ${
																copperGoldDist50 >= 0
																	? "text-emerald-700"
																	: "text-rose-700"
															}`}
														>
															{copperGoldDist50 >= 0 ? "+" : ""}
															{copperGoldDist50.toFixed(1)}% vs 50D
														</span>
													)}
												</div>
												<p className="text-xs font-semibold text-slate-500">
													Global industrial risk appetite vs safe haven
												</p>
											</div>
										</div>
									</div>

									{/* Macro Liquidity Indicators */}
									<div className="pt-4 border-t border-slate-100 space-y-3">
										<div className="flex items-center justify-between">
											<h4 className="text-xs font-bold text-slate-500">
												Rates and liquidity
											</h4>
											<span className="text-xs font-bold text-slate-500">
												FRED Macro Series
											</span>
										</div>
										<MacroLens data={data} redactNfci={redactNfci} />
									</div>

									<ExternalChecksDisclosure group="macro" />
								</div>
							)}
						</motion.div>
					</AnimatePresence>
				</div>
			</div>
		</div>
	);
}
