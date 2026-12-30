"use client";

import { useMemo, useState, type RefObject } from "react";
import { ChevronDown, RefreshCw, X } from "lucide-react";
import { INSTRUMENTS } from "../data/instruments";
import type { InvestmentCompassData, SourceStatus } from "../types";

type SourceHealth = "current" | "partial" | "stale" | "unavailable";

const INSTRUMENT_LABELS: Record<string, string> = Object.fromEntries(
	INSTRUMENTS.flatMap((item) => {
		const entries: Array<[string, string]> = [[item.id, item.label]];
		if (item.yahoo) entries.push([item.yahoo, item.label]);
		return entries;
	}),
);

const EVIDENCE_LABELS: Record<string, string> = {
	...INSTRUMENT_LABELS,
	FEDFUNDS: "Effective Fed Funds Rate",
	CPIAUCSL: "US CPI All Items",
	PCEPILFE: "US Core PCE Price Index",
	M2SL: "US M2 Money Supply",
	UNRATE: "US Unemployment Rate",
	DGS10: "US 10Y Treasury Yield",
	DGS2: "US 2Y Treasury Yield",
	T10Y2Y: "10Y-2Y Treasury Spread",
	T10Y3M: "10Y-3M Treasury Spread",
	T10YIE: "10Y Breakeven Inflation",
	BAMLH0A0HYM2: "US High Yield Credit Spread",
	DFII10: "US 10Y TIPS Real Yield",
	WALCL: "Fed Total Assets",
	WTREGEN: "Treasury General Account",
	RRPONTSYD: "Fed Overnight Reverse Repo",
	NFCI: "Chicago Fed Financial Conditions",
	ICSA: "Initial Jobless Claims",
	BI_POLICY_RATE: "BI-Rate Policy Benchmark",
	ID_CPI_YOY: "Indonesia CPI YoY",
	sentiment: "Crypto Fear & Greed Index",
	global: "Global Crypto Market Cap & Dominance",
	supply: "Stablecoin Total Supply",
	funding: "BTC Funding Rate & Open Interest",
	valuation: "Bitcoin MVRV Valuation",
	session: "IDX Foreign Flow & Breadth",
	fedOdds: "Polymarket FOMC Rate Odds",
};

const ORIGIN_LABELS: Record<string, string> = {
	live: "Live",
	cache: "Cache",
	backup: "Backup",
	static: "Static",
	unknown: "Unknown",
};

const STATUS_META: Record<
	SourceHealth,
	{
		label: string;
		rank: number;
		dotClass: string;
		badgeClass: string;
	}
> = {
	unavailable: {
		label: "Unavailable",
		rank: 0,
		dotClass: "bg-rose-600",
		badgeClass: "bg-rose-50 text-rose-800 border-rose-200/80",
	},
	stale: {
		label: "Stale",
		rank: 1,
		dotClass: "bg-amber-500",
		badgeClass: "bg-amber-50 text-amber-900 border-amber-200/80",
	},
	partial: {
		label: "Partial",
		rank: 2,
		dotClass: "bg-amber-500",
		badgeClass: "bg-amber-50 text-amber-900 border-amber-200/80",
	},
	current: {
		label: "Current",
		rank: 3,
		dotClass: "bg-emerald-600",
		badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
	},
};

const EVIDENCE_STATUS_META: Record<
	string,
	{ label: string; rank: number; badgeClass: string; reasonClass: string }
> = {
	missing: {
		label: "Missing",
		rank: 0,
		badgeClass: "bg-rose-50 text-rose-800 border-rose-200/80",
		reasonClass: "text-rose-800",
	},
	invalid: {
		label: "Invalid",
		rank: 1,
		badgeClass: "bg-rose-50 text-rose-800 border-rose-200/80",
		reasonClass: "text-rose-800",
	},
	stale: {
		label: "Stale",
		rank: 2,
		badgeClass: "bg-amber-50 text-amber-900 border-amber-200/80",
		reasonClass: "text-amber-900",
	},
	current: {
		label: "Current",
		rank: 3,
		badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
		reasonClass: "text-slate-600",
	},
};

export function resolveSourceHealth(source: SourceStatus): SourceHealth {
	if (source.status) return source.status;
	if (!source.ok) return source.stale ? "stale" : "unavailable";
	return source.stale ? "partial" : "current";
}

export function summarizeSources(
	sources: Record<string, SourceStatus> | undefined,
): {
	label: "Syncing" | "Offline" | "Partial" | "Current";
	health: SourceHealth | "syncing";
	totalCount: number;
	currentCount: number;
	issueCount: number;
} {
	if (!sources) {
		return {
			label: "Syncing",
			health: "syncing",
			totalCount: 0,
			currentCount: 0,
			issueCount: 0,
		};
	}
	const entries = Object.values(sources);
	if (entries.length === 0) {
		return {
			label: "Syncing",
			health: "syncing",
			totalCount: 0,
			currentCount: 0,
			issueCount: 0,
		};
	}
	let currentCount = 0;
	let unavailableOrStale = 0;
	for (const source of entries) {
		const health = resolveSourceHealth(source);
		if (health === "current") currentCount += 1;
		else if (health === "unavailable" || health === "stale")
			unavailableOrStale += 1;
	}
	const issueCount = entries.length - currentCount;
	if (unavailableOrStale === entries.length) {
		return {
			label: "Offline",
			health: "unavailable",
			totalCount: entries.length,
			currentCount,
			issueCount,
		};
	}
	if (issueCount > 0) {
		return {
			label: "Partial",
			health: "partial",
			totalCount: entries.length,
			currentCount,
			issueCount,
		};
	}
	return {
		label: "Current",
		health: "current",
		totalCount: entries.length,
		currentCount,
		issueCount: 0,
	};
}

function formatWibDateTime(iso: string): string {
	const parsed = Date.parse(iso);
	if (!Number.isFinite(parsed)) return "time unavailable";
	return new Date(parsed).toLocaleString("en-GB", {
		timeZone: "Asia/Jakarta",
	});
}

export default function DataSourcesDialog({
	sources,
	fetchedAt,
	modelVersion,
	evaluatedAt,
	isRefreshing,
	onRefresh,
	onClose,
	panelRef,
}: {
	sources: InvestmentCompassData["sources"];
	fetchedAt: string;
	modelVersion?: string;
	evaluatedAt?: string;
	isRefreshing: boolean;
	onRefresh: () => void;
	onClose: () => void;
	panelRef: RefObject<HTMLDivElement | null>;
}) {
	const [filter, setFilter] = useState<"all" | "issues">("all");

	const sortedEntries = useMemo(() => {
		return Object.entries(sources)
			.map(([key, source], index) => {
				const health = resolveSourceHealth(source);
				const evidenceItems = Object.entries(source.evidence ?? {}).sort(
					([idA, a], [idB, b]) => {
						const rankA = EVIDENCE_STATUS_META[a.status]?.rank ?? 9;
						const rankB = EVIDENCE_STATUS_META[b.status]?.rank ?? 9;
						if (rankA !== rankB) return rankA - rankB;
						return idA.localeCompare(idB);
					},
				);
				const totalObs = evidenceItems.length;
				const currentObs = evidenceItems.filter(
					([, item]) => item.status === "current",
				).length;
				return {
					key,
					source,
					health,
					index,
					evidenceItems,
					totalObs,
					currentObs,
				};
			})
			.sort((a, b) => {
				const diff = STATUS_META[a.health].rank - STATUS_META[b.health].rank;
				return diff !== 0 ? diff : a.index - b.index;
			});
	}, [sources]);

	const summary = useMemo(() => summarizeSources(sources), [sources]);
	const issueEntries = useMemo(
		() => sortedEntries.filter((entry) => entry.health !== "current"),
		[sortedEntries],
	);
	const visibleEntries =
		filter === "issues" && issueEntries.length > 0
			? issueEntries
			: sortedEntries;

	return (
		<>
			<div
				role="presentation"
				aria-hidden="true"
				className="fixed inset-0 z-40 bg-slate-900/15 sm:bg-transparent cursor-default"
				onClick={onClose}
			/>
			<div
				id="investment-sources"
				ref={panelRef}
				role="dialog"
				aria-label="Data sources"
				className="fixed inset-x-3 top-20 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-[32rem] max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-7rem)] sm:max-h-[min(78dvh,42rem)] flex flex-col mx-auto sm:mx-0 bg-white rounded-2xl border border-slate-200/90 shadow-xl z-50 overflow-hidden"
			>
				<div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 shrink-0">
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-sm! font-bold! text-slate-900 tracking-tight">
								Data sources
							</h2>
							<span className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
								Model {modelVersion ?? "legacy"}
							</span>
						</div>
						<p className="mt-0.5 text-xs text-slate-600 tabular-nums">
							{summary.totalCount === 0
								? "No source telemetry reported."
								: summary.issueCount === 0
									? `All ${summary.totalCount} feed groups are current.`
									: `${summary.currentCount} of ${summary.totalCount} feed groups current, ${summary.issueCount} needing attention.`}
						</p>
					</div>
					<button
						type="button"
						aria-label="Close data sources"
						onClick={onClose}
						className="min-h-11 min-w-11 shrink-0 flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
					>
						<X className="w-4 h-4" aria-hidden="true" />
					</button>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 shrink-0">
					{issueEntries.length > 0 ? (
						<fieldset
							aria-label="Filter data sources"
							className="flex items-center gap-1.5"
						>
							<button
								type="button"
								aria-pressed={filter === "all"}
								onClick={() => setFilter("all")}
								className={`min-h-11 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
									filter === "all"
										? "bg-slate-900 text-white"
										: "bg-white border border-slate-200/80 text-slate-700 hover:text-slate-950"
								}`}
							>
								All ({sortedEntries.length})
							</button>
							<button
								type="button"
								aria-pressed={filter === "issues"}
								onClick={() => setFilter("issues")}
								className={`min-h-11 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
									filter === "issues"
										? "bg-amber-900 text-white"
										: "bg-white border border-amber-200/80 text-amber-900 hover:bg-amber-50/70"
								}`}
							>
								Issues ({issueEntries.length})
							</button>
						</fieldset>
					) : (
						<span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800">
							<span
								aria-hidden="true"
								className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"
							/>
							All feeds verified
						</span>
					)}
					<button
						type="button"
						onClick={onRefresh}
						disabled={isRefreshing}
						className="min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-slate-950 hover:border-slate-300 transition-colors disabled:opacity-50 cursor-pointer"
					>
						<RefreshCw
							aria-hidden="true"
							className={`w-3.5 h-3.5 ${isRefreshing ? "motion-safe:animate-spin text-indigo-600" : ""}`}
						/>
						<span>{isRefreshing ? "Refreshing" : "Refresh"}</span>
					</button>
				</div>

				<div className="flex-1 min-h-0 overflow-y-auto">
					{visibleEntries.length === 0 ? (
						<p className="px-4 py-6 text-xs text-slate-600">
							No data source records available yet.
						</p>
					) : (
						<ul className="divide-y divide-slate-100 text-xs">
							{visibleEntries.map(
								({
									key,
									source,
									health,
									evidenceItems,
									totalObs,
									currentObs,
								}) => {
									const meta = STATUS_META[health];
									const shouldAutoOpen =
										filter === "issues" && health !== "current";
									const displayedEvidence =
										filter === "issues"
											? evidenceItems.filter(
													([, item]) => item.status !== "current",
												)
											: evidenceItems;
									return (
										<li key={key} className="text-slate-700">
											<details className="group" open={shouldAutoOpen}>
												<summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50/70 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 list-none">
													<div className="flex items-center gap-2.5 min-w-0">
														<span
															aria-hidden="true"
															className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
														/>
														<div className="min-w-0">
															<span className="font-semibold text-slate-900 break-words">
																{source.label}
															</span>
															{totalObs > 0 && (
																<span className="ml-2 text-[11px] font-medium text-slate-500 tabular-nums">
																	{currentObs}/{totalObs} current
																</span>
															)}
														</div>
													</div>
													<div className="flex items-center gap-2 shrink-0">
														<span
															className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
														>
															{meta.label}
														</span>
														<ChevronDown
															aria-hidden="true"
															className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-180"
														/>
													</div>
												</summary>
												<div className="border-t border-slate-100 bg-slate-50/60 px-4">
													{displayedEvidence.length === 0 ? (
														<p className="py-3 text-[11px] text-slate-600">
															No individual observation details recorded for
															this source.
														</p>
													) : (
														<ul className="divide-y divide-slate-200/70">
															{displayedEvidence.map(([id, item]) => {
																const itemMeta =
																	EVIDENCE_STATUS_META[item.status] ??
																	EVIDENCE_STATUS_META.current;
																const label = EVIDENCE_LABELS[id] ?? id;
																return (
																	<li key={id} className="py-2.5">
																		<div className="flex items-start justify-between gap-2">
																			<div className="min-w-0">
																				<span className="font-semibold text-slate-900 break-words">
																					{label}
																				</span>
																				{label !== id && (
																					<span className="ml-1.5 text-[11px] font-semibold text-slate-500">
																						{id}
																					</span>
																				)}
																			</div>
																			<span
																				className={`shrink-0 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${itemMeta.badgeClass}`}
																			>
																				{itemMeta.label}
																			</span>
																		</div>
																		{item.reason && (
																			<p
																				className={`mt-1 text-[11px] font-medium ${itemMeta.reasonClass}`}
																			>
																				{item.reason}
																			</p>
																		)}
																		{item.periodEnd && (
																			<p className="mt-1 text-[11px] text-slate-600 tabular-nums">
																				Monthly period ends {item.periodEnd}{" "}
																				(used for freshness).
																			</p>
																		)}
																		<div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
																			<span>Provider: {item.provider}</span>
																			<span>
																				Origin:{" "}
																				{ORIGIN_LABELS[item.origin] ??
																					item.origin}
																			</span>
																			<span>
																				{item.asOf
																					? `Observed ${item.asOf.slice(0, 10)}`
																					: "Observation date unknown"}
																			</span>
																			{item.retrievedAt && (
																				<span>
																					Retrieved{" "}
																					{formatWibDateTime(item.retrievedAt)}{" "}
																					WIB
																				</span>
																			)}
																		</div>
																	</li>
																);
															})}
														</ul>
													)}
												</div>
											</details>
										</li>
									);
								},
							)}
						</ul>
					)}
				</div>

				<div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] text-slate-600 font-medium tabular-nums flex flex-wrap items-center justify-between gap-2 shrink-0">
					<span>
						Evaluated{" "}
						{evaluatedAt ? `${formatWibDateTime(evaluatedAt)} WIB` : "unknown"}
					</span>
					<span>Computed {formatWibDateTime(fetchedAt)} WIB</span>
				</div>
			</div>
		</>
	);
}
