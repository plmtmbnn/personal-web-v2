"use client";

import {
	ArrowUpRight,
	ChevronDown,
	Search,
	SlidersHorizontal,
	TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useMemo, useRef, useState } from "react";
import {
	Line,
	LineChart,
	ReferenceLine,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { fmtIDRNet } from "../../utils";
import type {
	SwingCandidate,
	SwingScanResponse,
} from "../../utils/idx-research";

const number = new Intl.NumberFormat("id-ID");
const multiple = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "Asia/Jakarta",
});
const rupiah = (value: number) => `Rp ${number.format(value)}`;

export function swingSessionLabel(session: string) {
	return date.format(new Date(session));
}

const cellClass = "text-sm font-semibold tabular-nums text-slate-900";

function tradeFields(candidate: SwingCandidate) {
	return [
		[
			"Buy range",
			candidate.entryLow === candidate.entryHigh
				? rupiah(candidate.entryLow)
				: `${rupiah(candidate.entryLow)} to ${rupiah(candidate.entryHigh)}`,
		],
		["Stop", rupiah(candidate.stop)],
		["First target", rupiah(candidate.target)],
		["Net R at buy cap", `${multiple.format(candidate.netRAtCap)}R`],
	] as const;
}

function CandidateTags({ candidate }: { candidate: SwingCandidate }) {
	const hasOutflow =
		candidate.foreignNet5d != null && candidate.foreignNet5d < 0;
	const hasInflow =
		candidate.foreignNet5d != null && candidate.foreignNet5d > 0;
	return (
		<div className="mt-1 flex flex-wrap gap-1.5">
			{candidate.qualityScore != null && (
				<span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
					Score {candidate.qualityScore}
				</span>
			)}
			{candidate.sector && (
				<span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
					{candidate.sector}
				</span>
			)}
			{candidate.isBlueSky && (
				<span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">
					Blue-sky
				</span>
			)}
			{candidate.nearAraWarning && (
				<span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
					Near-ARA gap risk
				</span>
			)}
			{hasInflow && (
				<span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
					Foreign 5D {fmtIDRNet(candidate.foreignNet5d!)}
				</span>
			)}
			{hasOutflow && (
				<span className="inline-flex items-center rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
					Foreign 5D {fmtIDRNet(candidate.foreignNet5d!)}
				</span>
			)}
		</div>
	);
}

function SwingEvidence({
	candidate,
	onPlanTrade,
	onInspectTicker,
}: {
	candidate: SwingCandidate;
	onPlanTrade?: (candidate: SwingCandidate) => void;
	onInspectTicker?: (symbol: string) => void;
}) {
	const closes = candidate.chart.map(({ close }) => close);
	const hasSma50 = candidate.chart.some((pt) => pt.sma50 != null);
	return (
		<div className="grid min-w-0 gap-4 border-t border-slate-100 bg-slate-50/70 p-4 lg:grid-cols-[minmax(0,1fr)_16rem] sm:p-5">
			<div className="min-w-0 space-y-3">
				<figure className="min-w-0">
					<figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900">
						<span>Recent daily closes ({candidate.chart.length}D)</span>
						{hasSma50 && (
							<span className="text-xs font-normal text-slate-500">
								Dashed gray: 50D SMA
							</span>
						)}
					</figcaption>
					<div className="h-44 w-full min-w-0">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart
								data={candidate.chart}
								margin={{ top: 6, right: 8, bottom: 0, left: 0 }}
							>
								<XAxis
									dataKey="session"
									tickFormatter={(value: string) => value.slice(5)}
									minTickGap={28}
									tick={{ fontSize: 11 }}
								/>
								<YAxis
									width={57}
									dataKey="close"
									domain={[
										Math.floor(Math.min(candidate.stop, ...closes) * 0.995),
										Math.ceil(Math.max(candidate.target, ...closes) * 1.005),
									]}
									tickFormatter={(value: number) => number.format(value)}
									tick={{ fontSize: 11 }}
								/>
								<Tooltip
									formatter={(value, name) => [
										rupiah(Number(value)),
										name === "sma50" ? "50D SMA" : "Close",
									]}
								/>
								<ReferenceLine
									y={candidate.pivot}
									stroke="#64748b"
									strokeDasharray="4 4"
								/>
								<ReferenceLine
									y={candidate.stop}
									stroke="#be123c"
									strokeDasharray="4 4"
								/>
								<ReferenceLine
									y={candidate.target}
									stroke="#047857"
									strokeDasharray="4 4"
								/>
								{hasSma50 && (
									<Line
										dataKey="sma50"
										type="linear"
										stroke="#94a3b8"
										strokeWidth={1.5}
										strokeDasharray="3 3"
										dot={false}
										isAnimationActive={false}
									/>
								)}
								<Line
									dataKey="close"
									type="linear"
									stroke="#1e40af"
									strokeWidth={2}
									dot={false}
									isAnimationActive={false}
								/>
							</LineChart>
						</ResponsiveContainer>
					</div>
				</figure>
				<div className="flex flex-wrap gap-2">
					{onPlanTrade && (
						<button
							type="button"
							onClick={() => onPlanTrade(candidate)}
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
						>
							<SlidersHorizontal aria-hidden="true" className="size-3.5" />
							Plan in simulator
						</button>
					)}
					{onInspectTicker && (
						<button
							type="button"
							onClick={() => onInspectTicker(candidate.symbol)}
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700"
						>
							<TrendingUp aria-hidden="true" className="size-3.5" />
							Inspect ticker
						</button>
					)}
					<Link
						href={`/admin/swing-trade?ticker=${candidate.symbol}`}
						className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
					>
						Broker flow
						<ArrowUpRight aria-hidden="true" className="size-3.5" />
					</Link>
				</div>
				<details className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600">
					<summary className="cursor-pointer font-semibold text-slate-800">
						Pre-entry external checks
					</summary>
					<ul className="mt-2 space-y-1.5 pl-4 list-disc">
						<li>
							Verify top-3 broker accumulation and VWAP delta in{" "}
							<Link
								href={`/admin/swing-trade?ticker=${candidate.symbol}`}
								className="font-semibold text-blue-700 underline"
							>
								Swing Trade Hub
							</Link>{" "}
							or Stockbit.
						</li>
						<li>
							Confirm no ex-dividend, RUPS, or UMA notice on{" "}
							<a
								href="https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi"
								target="_blank"
								rel="noreferrer"
								className="font-semibold text-blue-700 underline"
							>
								IDX Disclosures
							</a>
							, and keep opening spread within 2 ticks.
						</li>
					</ul>
				</details>
			</div>
			<dl className="grid content-start gap-2.5 text-sm">
				<div>
					<dt className="text-slate-600">Breakout pivot</dt>
					<dd className={cellClass}>{rupiah(candidate.pivot)}</dd>
				</div>
				<div>
					<dt className="text-slate-600">
						{candidate.isBlueSky ? "Blue-sky target" : "Prior resistance"}
					</dt>
					<dd className={cellClass}>{rupiah(candidate.resistance)}</dd>
					{candidate.isBlueSky && (
						<dd className="text-xs text-slate-600">
							No 52W overhead supply (4R / 4x ATR)
						</dd>
					)}
					{!candidate.isBlueSky && (
						<dd className="text-xs text-slate-600">
							{swingSessionLabel(candidate.resistanceSession)}
						</dd>
					)}
				</div>
				{(candidate.tp1Target != null ||
					candidate.timeStopSessions != null) && (
					<div>
						<dt className="text-slate-600">Exit protocol</dt>
						<dd className="text-xs font-medium text-slate-800 tabular-nums">
							TP1{" "}
							{candidate.tp1Target != null
								? rupiah(candidate.tp1Target)
								: "---"}{" "}
							(50% trim, BE stop), trail {candidate.stopTrailAtr ?? 2.2}x ATR,{" "}
							{candidate.timeStopSessions ?? 10}D time stop
						</dd>
					</div>
				)}
				<div>
					<dt className="text-slate-600">20-session median turnover</dt>
					<dd className={cellClass}>{rupiah(candidate.medianTurnover)}</dd>
				</div>
				<div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/80">
					<div>
						<dt className="text-xs text-slate-600">RS Rank</dt>
						<dd className={cellClass}>
							{candidate.percentile != null
								? `${Math.round(candidate.percentile)}th`
								: "---"}
						</dd>
					</div>
					<div>
						<dt className="text-xs text-slate-600">Dry-up / Close</dt>
						<dd className={cellClass}>
							{candidate.volumeDryUp != null
								? `${multiple.format(candidate.volumeDryUp)}x`
								: "---"}{" "}
							/{" "}
							{candidate.closeRangePct != null
								? `${Math.round(candidate.closeRangePct)}%`
								: "---"}
						</dd>
					</div>
				</div>
				{candidate.negoRatio != null && candidate.negoRatio >= 20 && (
					<p className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-medium text-amber-900">
						Elevated Nego crossing ({candidate.negoRatio}%): check block
						transfer context.
					</p>
				)}
			</dl>
		</div>
	);
}

function TickerButton({
	candidate,
	open,
	onClick,
}: {
	candidate: SwingCandidate;
	open: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			aria-expanded={open}
			onClick={onClick}
			className="inline-flex min-h-11 items-center gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-blue-700"
		>
			<span>
				<span className="block font-semibold text-slate-900">
					{candidate.symbol}
				</span>
				<span className="block text-xs text-slate-600">
					Above {rupiah(candidate.pivot)} on{" "}
					{multiple.format(candidate.breakoutVolume)}× volume
				</span>
			</span>
			<ChevronDown
				aria-hidden="true"
				className={`size-4 shrink-0 text-slate-500 ${open ? "rotate-180" : ""}`}
			/>
		</button>
	);
}

export function SwingShortlistSkeleton() {
	return (
		<section
			aria-label="Loading opening shortlist"
			aria-busy="true"
			className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
		>
			<div className="h-5 w-44 rounded bg-slate-200 motion-safe:animate-pulse" />
			<div className="mt-3 h-4 w-80 max-w-full rounded bg-slate-100 motion-safe:animate-pulse" />
			<div className="mt-5 h-24 rounded-xl border border-slate-100 bg-slate-50 motion-safe:animate-pulse" />
		</section>
	);
}

export interface TickerOption {
	symbol: string;
	name?: string;
	close?: number;
	changePct?: number;
}

export default function SwingShortlist({
	scan,
	availableTickers = [],
	onPlanTrade,
	onInspectTicker,
	onLookupFocus,
	lookupNotice,
}: {
	scan: SwingScanResponse;
	availableTickers?: TickerOption[];
	onPlanTrade?: (candidate: SwingCandidate) => void;
	onInspectTicker?: (symbol: string) => void;
	onLookupFocus?: () => void;
	lookupNotice?: string | null;
}) {
	const [expanded, setExpanded] = useState<{
		symbol: string;
		layout: "table" | "cards";
	} | null>(null);
	const [tickerQuery, setTickerQuery] = useState("");
	const [dropdownOpen, setDropdownOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(-1);
	const lookupRef = useRef<HTMLDivElement>(null);
	const toggle = (symbol: string, layout: "table" | "cards") =>
		setExpanded((current) =>
			current?.symbol === symbol && current.layout === layout
				? null
				: { symbol, layout },
		);
	const tableSymbol = expanded?.layout === "table" ? expanded.symbol : null;
	const cardSymbol = expanded?.layout === "cards" ? expanded.symbol : null;
	const sectorCounts = scan.candidates.reduce<Record<string, number>>(
		(acc, item) => {
			if (item.sector) acc[item.sector] = (acc[item.sector] ?? 0) + 1;
			return acc;
		},
		{},
	);
	const crowdedSector = Object.entries(sectorCounts).find(
		([, count]) => count >= 3,
	);
	const compass = scan.compassCondition;
	const breadthPct =
		scan.breadth && scan.breadth.covered50 > 0
			? Math.round((scan.breadth.above50 / scan.breadth.covered50) * 100)
			: null;
	const suggestions = useMemo(() => {
		const q = tickerQuery.trim().toUpperCase();
		if (!q || !availableTickers.length) return [];
		const prefix: TickerOption[] = [];
		const partial: TickerOption[] = [];
		for (const item of availableTickers) {
			const sym = item.symbol.toUpperCase();
			const name = (item.name ?? "").toUpperCase();
			if (sym.startsWith(q)) prefix.push(item);
			else if (sym.includes(q) || name.includes(q)) partial.push(item);
		}
		return [...prefix, ...partial].slice(0, 8);
	}, [tickerQuery, availableTickers]);
	const showSuggestions = dropdownOpen && suggestions.length > 0;
	const selectTicker = (symbol: string) => {
		setTickerQuery(symbol);
		setDropdownOpen(false);
		setActiveIndex(-1);
		onInspectTicker?.(symbol);
	};
	const handleLookup = (event: React.FormEvent) => {
		event.preventDefault();
		if (showSuggestions && activeIndex >= 0 && suggestions[activeIndex]) {
			selectTicker(suggestions[activeIndex].symbol);
			return;
		}
		const cleaned = tickerQuery.trim().toUpperCase();
		if (!cleaned || !onInspectTicker) return;
		setDropdownOpen(false);
		onInspectTicker(cleaned);
	};

	return (
		<div className="space-y-4">
			{(compass || onInspectTicker) && (
				<section
					aria-label="Market posture and edge"
					className={`rounded-3xl border p-4 shadow-xs sm:px-6 ${
						compass?.isTradingLocked
							? "border-amber-200/80 bg-amber-50/45"
							: compass?.state === "risk_on"
								? "border-emerald-200/80 bg-white"
								: "border-slate-200/80 bg-white"
					}`}
				>
					{compass && (
						<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<h2 className="text-xs font-semibold text-slate-600">
										Market posture and edge
									</h2>
									<Link
										href="/investment"
										className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
									>
										Open Compass
										<ArrowUpRight aria-hidden="true" className="size-3" />
									</Link>
								</div>
								<p className="mt-1 text-sm font-medium text-slate-800">
									{compass.message}
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2 shrink-0 text-xs text-slate-600 tabular-nums">
								{breadthPct != null && (
									<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
										Breadth {breadthPct}% &gt; 50D MA
									</span>
								)}
								{scan.breadth?.fastBreadth8Pct != null &&
									scan.breadth?.slowBreadth200Pct != null && (
										<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
											EMA 8/200 {Math.round(scan.breadth.fastBreadth8Pct)}% /{" "}
											{Math.round(scan.breadth.slowBreadth200Pct)}%
										</span>
									)}
								{scan.breadth?.inPinkZone && (
									<span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-800">
										Pink Zone
									</span>
								)}
								{scan.breadth?.cyclicalVsDefensivePp != null && (
									<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
										Cyc vs Def{" "}
										{scan.breadth.cyclicalVsDefensivePp > 0 ? "+" : ""}
										{scan.breadth.cyclicalVsDefensivePp}pp
									</span>
								)}
								{compass.maxConcurrentPositions != null && (
									<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
										Max open {compass.maxConcurrentPositions}
									</span>
								)}
								{scan.replaySummary && scan.replaySummary.evaluated > 0 && (
									<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
										10D Replay:{" "}
										{scan.replaySummary.winRate != null
											? `${Math.round(scan.replaySummary.winRate * 100)}% win`
											: scan.replaySummary.fillRate != null
												? `${Math.round(scan.replaySummary.fillRate * 100)}% fill`
												: "---"}
										{scan.replaySummary.meanNetR != null
											? `, ${multiple.format(scan.replaySummary.meanNetR)}R avg`
											: ""}
										{scan.replaySummary.profitFactor != null
											? `, PF ${multiple.format(scan.replaySummary.profitFactor)}x`
											: ""}
										{scan.replaySummary.benchmarkReturnPct != null
											? ` vs ^JKSE ${scan.replaySummary.benchmarkReturnPct > 0 ? "+" : ""}${scan.replaySummary.benchmarkReturnPct}%`
											: ""}
									</span>
								)}
								{scan.replaySummary?.throttleApplied && (
									<span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
										0.5x risk throttle
									</span>
								)}
							</div>
						</div>
					)}
					{onInspectTicker && (
						<form
							onSubmit={handleLookup}
							className={`${compass ? "mt-3 border-t border-slate-100 pt-3" : ""} flex flex-col gap-2 sm:flex-row sm:items-center`}
						>
							<div
								ref={lookupRef}
								className="relative flex-1"
								onBlur={(event) => {
									if (
										!lookupRef.current?.contains(event.relatedTarget as Node)
									) {
										setDropdownOpen(false);
										setActiveIndex(-1);
									}
								}}
							>
								<Search
									aria-hidden="true"
									className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-slate-400"
								/>
								<input
									type="text"
									role="combobox"
									aria-autocomplete="list"
									aria-expanded={showSuggestions}
									aria-controls="idx-ticker-suggestions"
									aria-activedescendant={
										showSuggestions && activeIndex >= 0
											? `idx-ticker-opt-${suggestions[activeIndex]?.symbol}`
											: undefined
									}
									autoComplete="off"
									value={tickerQuery}
									onFocus={() => {
										onLookupFocus?.();
										setDropdownOpen(true);
									}}
									onChange={(event) => {
										onLookupFocus?.();
										setTickerQuery(event.target.value);
										setDropdownOpen(true);
										setActiveIndex(-1);
									}}
									onKeyDown={(event) => {
										if (event.key === "Escape") {
											setDropdownOpen(false);
											setActiveIndex(-1);
											return;
										}
										if (!showSuggestions) return;
										if (event.key === "ArrowDown") {
											event.preventDefault();
											setActiveIndex((prev) =>
												prev < suggestions.length - 1 ? prev + 1 : 0,
											);
										} else if (event.key === "ArrowUp") {
											event.preventDefault();
											setActiveIndex((prev) =>
												prev > 0 ? prev - 1 : suggestions.length - 1,
											);
										}
									}}
									aria-label="Inspect any IDX ticker"
									placeholder="Check any IDX ticker VCP evidence (e.g. BBCA, BMRI, PTBA)"
									className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
								/>
								{showSuggestions && (
									<div
										id="idx-ticker-suggestions"
										role="listbox"
										aria-label="IDX ticker suggestions"
										className="absolute right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-lg"
									>
										{suggestions.map((item, idx) => (
											<button
												key={item.symbol}
												id={`idx-ticker-opt-${item.symbol}`}
												type="button"
												role="option"
												aria-selected={idx === activeIndex}
												onMouseDown={(event) => {
													event.preventDefault();
													selectTicker(item.symbol);
												}}
												className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
													idx === activeIndex
														? "bg-slate-100 text-slate-950"
														: "text-slate-800 hover:bg-slate-50"
												}`}
											>
												<span className="min-w-0">
													<span className="block font-semibold text-slate-900">
														{item.symbol}
													</span>
													{item.name && (
														<span className="block truncate text-xs text-slate-500">
															{item.name}
														</span>
													)}
												</span>
												{item.close != null && (
													<span className="shrink-0 text-right text-xs tabular-nums">
														<span className="block font-semibold text-slate-900">
															{rupiah(item.close)}
														</span>
														{item.changePct != null && (
															<span
																className={
																	item.changePct >= 0
																		? "text-emerald-700"
																		: "text-rose-700"
																}
															>
																{item.changePct > 0 ? "+" : ""}
																{item.changePct.toFixed(2)}%
															</span>
														)}
													</span>
												)}
											</button>
										))}
									</div>
								)}
							</div>
							<button
								type="submit"
								className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700"
							>
								Inspect ticker
							</button>
						</form>
					)}
					{lookupNotice && (
						<p
							role="status"
							className="mt-2 text-xs font-medium text-amber-800"
						>
							{lookupNotice}
						</p>
					)}
				</section>
			)}

			<section
				aria-labelledby="swing-shortlist-title"
				className="rounded-3xl border border-slate-200/80 bg-white shadow-xs"
			>
				<div className="p-5 sm:px-6">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div>
							<h2
								id="swing-shortlist-title"
								className="text-lg font-semibold text-slate-900"
							>
								Opening shortlist
							</h2>
						</div>
						{crowdedSector && (
							<span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
								Sector concentration: {crowdedSector[1]} picks in{" "}
								{crowdedSector[0]}
							</span>
						)}
					</div>
					{scan.candidates.length > 0 && (
						<p className="mt-1 text-sm text-slate-600">
							Check your broker’s first tradable ask. Pass for the day if it
							falls outside the buy range.
						</p>
					)}
				</div>
				{scan.candidates.length === 0 ? (
					<p
						role="status"
						className="border-t border-slate-100 px-5 py-5 text-sm text-slate-700 sm:px-6"
					>
						{scan.reason ?? "No qualifying breakouts"}
					</p>
				) : (
					<>
						<table className="hidden w-full table-fixed border-collapse text-left lg:table">
							<thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
								<tr>
									<th scope="col" className="w-[30%] px-6 py-3">
										Ticker
									</th>
									<th scope="col" className="w-[26%] px-3 py-3">
										Buy range
									</th>
									<th scope="col" className="w-[12%] px-3 py-3">
										Stop
									</th>
									<th scope="col" className="w-[16%] px-3 py-3">
										First target
									</th>
									<th scope="col" className="px-3 py-3">
										Net R at buy cap
									</th>
								</tr>
							</thead>
							<tbody>
								{scan.candidates.map((candidate) => (
									<Fragment key={candidate.symbol}>
										<tr className="border-b border-slate-100 last:border-b-0">
											<th scope="row" className="px-6 py-2.5">
												<TickerButton
													candidate={candidate}
													open={tableSymbol === candidate.symbol}
													onClick={() => toggle(candidate.symbol, "table")}
												/>
												<CandidateTags candidate={candidate} />
											</th>
											{tradeFields(candidate).map(([label, value]) => (
												<td key={label} className={`${cellClass} px-3 py-2.5`}>
													{value}
												</td>
											))}
										</tr>
										{tableSymbol === candidate.symbol && (
											<tr>
												<td colSpan={5}>
													<SwingEvidence
														candidate={candidate}
														onPlanTrade={onPlanTrade}
														onInspectTicker={onInspectTicker}
													/>
												</td>
											</tr>
										)}
									</Fragment>
								))}
							</tbody>
						</table>
						<ul className="divide-y divide-slate-100 border-t border-slate-100 lg:hidden">
							{scan.candidates.map((candidate) => (
								<li key={candidate.symbol}>
									<div className="px-5 py-3 sm:px-6">
										<TickerButton
											candidate={candidate}
											open={cardSymbol === candidate.symbol}
											onClick={() => toggle(candidate.symbol, "cards")}
										/>
										<CandidateTags candidate={candidate} />
										<dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 min-[600px]:grid-cols-[1.5fr_1fr_1fr_1fr]">
											{tradeFields(candidate).map(([label, value]) => (
												<div
													key={label}
													className={
														label === "Buy range"
															? "col-span-2 min-[600px]:col-span-1"
															: ""
													}
												>
													<dt className="text-xs text-slate-600">{label}</dt>
													<dd className={cellClass}>{value}</dd>
												</div>
											))}
										</dl>
									</div>
									{cardSymbol === candidate.symbol && (
										<SwingEvidence
											candidate={candidate}
											onPlanTrade={onPlanTrade}
											onInspectTicker={onInspectTicker}
										/>
									)}
								</li>
							))}
						</ul>
					</>
				)}
			</section>

			{scan.pullbacks && scan.pullbacks.length > 0 && (
				<section
					aria-labelledby="pullback-watchlist-title"
					className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:px-6"
				>
					<h2
						id="pullback-watchlist-title"
						className="text-base font-semibold text-slate-900"
					>
						Pullback watchlist (EMA21 / Base AVWAP)
					</h2>
					<p className="mt-0.5 text-xs text-slate-600">
						Stage-2 leaders holding rising moving average support on dry-up
						volume with green reversal bars.
					</p>
					<div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
						{scan.pullbacks.map((item) => (
							<div
								key={item.symbol}
								className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="font-semibold text-slate-900 text-sm">
										{item.symbol}
									</span>
									<span className="font-semibold text-indigo-700 tabular-nums">
										{item.pullbackMaLabel}
									</span>
								</div>
								<p className="text-slate-600 truncate">{item.sector}</p>
								<dl className="mt-2 space-y-1 tabular-nums text-slate-700">
									<div className="flex justify-between">
										<dt className="font-sans text-slate-500">Buy cap</dt>
										<dd>{rupiah(item.entryHigh)}</dd>
									</div>
									<div className="flex justify-between">
										<dt className="font-sans text-slate-500">Stop</dt>
										<dd>{rupiah(item.stop)}</dd>
									</div>
									<div className="flex justify-between">
										<dt className="font-sans text-slate-500">Net R</dt>
										<dd>{multiple.format(item.netRAtCap)}R</dd>
									</div>
									{item.foreignNet5d != null && (
										<div className="flex justify-between">
											<dt className="font-sans text-slate-500">Foreign 5D</dt>
											<dd
												className={
													item.foreignNet5d >= 0
														? "text-emerald-700"
														: "text-rose-700"
												}
											>
												{fmtIDRNet(item.foreignNet5d)}
											</dd>
										</div>
									)}
								</dl>
								{onInspectTicker && (
									<button
										type="button"
										onClick={() => onInspectTicker(item.symbol)}
										className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
									>
										Inspect
									</button>
								)}
							</div>
						))}
					</div>
				</section>
			)}

			{scan.developing && scan.developing.length > 0 && (
				<section
					aria-labelledby="developing-watchlist-title"
					className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:px-6"
				>
					<h2
						id="developing-watchlist-title"
						className="text-base font-semibold text-slate-900"
					>
						Developing watchlist (near pivot)
					</h2>
					<p className="mt-0.5 text-xs text-slate-600">
						Stage-2 bases tightening below pivot. Monitor for live breakout
						volume above 1.5x average.
					</p>
					<div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
						{scan.developing.map((item) => (
							<div
								key={item.symbol}
								className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="font-semibold text-slate-900 text-sm">
										{item.symbol}
									</span>
									<span className="font-semibold text-blue-700 tabular-nums">
										{item.distanceToPivotPct >= 0 ? "+" : ""}
										{item.distanceToPivotPct}% to pivot
									</span>
								</div>
								<p className="text-slate-500 truncate">{item.sector}</p>
								<dl className="mt-2 space-y-1 tabular-nums text-slate-700">
									<div className="flex justify-between">
										<dt className="font-sans text-slate-500">Pivot</dt>
										<dd>{rupiah(item.pivot)}</dd>
									</div>
									<div className="flex justify-between">
										<dt className="font-sans text-slate-500">Stop</dt>
										<dd>{rupiah(item.stop)}</dd>
									</div>
									{item.foreignNet5d != null && (
										<div className="flex justify-between">
											<dt className="font-sans text-slate-500">Foreign 5D</dt>
											<dd
												className={
													item.foreignNet5d >= 0
														? "text-emerald-700"
														: "text-rose-700"
												}
											>
												{fmtIDRNet(item.foreignNet5d)}
											</dd>
										</div>
									)}
								</dl>
								{onInspectTicker && (
									<button
										type="button"
										onClick={() => onInspectTicker(item.symbol)}
										className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
									>
										Inspect
									</button>
								)}
							</div>
						))}
					</div>
				</section>
			)}
		</div>
	);
}
