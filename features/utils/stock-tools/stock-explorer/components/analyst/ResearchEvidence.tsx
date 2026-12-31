"use client";

import type { StockResearch } from "../../utils/idx-research";

export type ResearchEvidenceResponse = {
	session: string | null;
	version: string | null;
	evidence: StockResearch | null;
	outcomes: {
		session: string;
		observedSessions: number;
		forward5: number | null;
		forward20: number | null;
		replayNetR: number | null;
	}[];
};

const gateLabels: Record<string, string> = {
	history: "Continuous daily history",
	liquidity: "Liquidity",
	above150And200: "Close above SMA150 and SMA200",
	sma150Above200: "SMA150 above SMA200",
	sma200Rising: "Rising SMA200",
	sma50Above150And200: "SMA50 above SMA150 and SMA200",
	aboveSma50: "Close above SMA50",
	distanceFromLow: "Distance from 52-week low",
	distanceFromHigh: "Distance from 52-week high",
	relativeStrength: "Relative strength rank",
	contraction: "Tightening contractions",
	volumeDryUp: "Volume dry-up",
	breakoutVolume: "Breakout volume",
	pivotCross: "Close crossed the pivot",
	candleQuality: "Breakout candle close quality",
};

const gateTriggers: Record<string, string> = {
	history: "Trigger: ≥ 260 completed sessions matching IDX close.",
	liquidity: "Trigger: daily turnover ≥ Rp 1B.",
	above150And200: "Trigger: close above both 150D and 200D averages.",
	sma150Above200: "Trigger: 150D average above 200D average.",
	sma200Rising: "Trigger: 200D average slope > 0%.",
	sma50Above150And200:
		"Trigger: 50D average above both 150D and 200D averages.",
	aboveSma50: "Trigger: close above 50D average.",
	distanceFromLow: "Trigger: close ≥ 25% above 52-week low.",
	distanceFromHigh: "Trigger: close within 25% of 52-week high.",
	relativeStrength: "Trigger: RS rank > 70 among liquid stocks.",
	contraction: "Trigger: final pullback ≤ 70% of prior wave and ≤ 15% deep.",
	volumeDryUp:
		"Trigger: 10D median volume ≤ 1.05x 50D average (strong ≤ 0.70x).",
	pivotCross: "Trigger: today's close breaks above the base pivot.",
	breakoutVolume: "Trigger: today's volume ≥ 1.50x 50D average.",
	candleQuality:
		"Trigger: green candle closing in top half (≥ 50% of day range) and ≥ session VWAP.",
};

const gateGroups: Array<{ title: string; keys: string[] }> = [
	{
		title: "Trend and eligibility",
		keys: [
			"history",
			"liquidity",
			"above150And200",
			"sma150Above200",
			"sma200Rising",
			"sma50Above150And200",
			"aboveSma50",
			"distanceFromLow",
			"distanceFromHigh",
			"relativeStrength",
		],
	},
	{
		title: "Base and contraction",
		keys: ["contraction", "volumeDryUp"],
	},
	{
		title: "Breakout trigger",
		keys: ["pivotCross", "breakoutVolume", "candleQuality"],
	},
];

const fmtIdr = (value: number | null | undefined) =>
	value == null
		? "Unavailable"
		: `Rp ${Math.round(value).toLocaleString("id-ID")}`;

const fmtMetric = (value: number | null | undefined, unit = "") =>
	value == null
		? "Unavailable"
		: value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + unit;

const fmtSigned = (value: number | null | undefined, unit = "") =>
	value == null
		? "Unavailable"
		: `${value > 0 ? "+" : ""}${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}${unit}`;

const fmtDistancePct = (
	close: number | null | undefined,
	ma: number | null | undefined,
) => {
	if (close == null || close <= 0 || ma == null || ma <= 0) return null;
	const pct = ((close - ma) / ma) * 100;
	return {
		text: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% vs MA`,
		isAbove: pct >= 0,
	};
};

type MetricItem = {
	label: string;
	value: string;
	hint?: string;
	tone?: string;
	wide?: boolean;
};

type MetricGroup = {
	title: string;
	items: MetricItem[];
};

export function ResearchEvidence({
	symbol,
	stockSession,
	close,
	response,
	loading,
	error,
	headingLevel = "h3",
	onRetry,
}: {
	symbol: string;
	stockSession: string | null;
	close?: number | null;
	response: ResearchEvidenceResponse | null;
	loading: boolean;
	error: boolean;
	headingLevel?: "h2" | "h3";
	onRetry: () => void;
}) {
	const SectionHeading = headingLevel;
	const SubHeading = headingLevel === "h2" ? "h3" : "h4";
	const item = response?.evidence ?? null;
	const criteriaEntries = item ? Object.entries(item.criteria) : [];
	const passedCount = criteriaEntries.filter(
		([, state]) => state === "pass",
	).length;
	const failedOrUnavailable = criteriaEntries.filter(
		([, state]) => state !== "pass",
	);
	const isPartialHistory = item?.criteria.history === "unavailable";
	const smaRows = item
		? (
				[
					{ label: "SMA(50)", value: item.sma50 },
					{ label: "SMA(150)", value: item.sma150 },
					{ label: "SMA(200)", value: item.sma200 },
				] as const
			).filter((ma) => !isPartialHistory || ma.value != null)
		: [];
	const metricGroups: MetricGroup[] = item
		? [
				{
					title: "Trend and relative strength",
					items: [
						{
							label: "200-day slope",
							value: fmtSigned(item.slope200Pct, "%"),
							hint: "Target > 0%",
							tone:
								item.slope200Pct == null
									? undefined
									: item.slope200Pct > 0
										? "text-emerald-700"
										: item.slope200Pct < 0
											? "text-rose-700"
											: undefined,
						},
						{
							label: "52-week range position",
							value: fmtMetric(item.rangePositionPct, "%"),
							hint: "0% low to 100% high",
						},
						{
							label: "RS vs IHSG",
							value: fmtSigned(item.relativeStrength, " pp"),
							hint:
								item.relativeStrength == null
									? undefined
									: item.relativeStrength > 0
										? "Outperforms IHSG"
										: item.relativeStrength < 0
											? "Lags IHSG"
											: "Inline with IHSG",
							tone:
								item.relativeStrength == null
									? undefined
									: item.relativeStrength > 0
										? "text-emerald-700"
										: item.relativeStrength < 0
											? "text-rose-700"
											: undefined,
						},
						{
							label: "RS rank",
							value:
								item.percentile == null
									? "Unavailable"
									: `${Math.round(item.percentile)} / 100`,
							hint: "Target > 70",
							tone:
								item.percentile == null
									? undefined
									: item.percentile > 70
										? "text-emerald-700"
										: "text-slate-900",
						},
					],
				},
				{
					title: "Base and trigger levels",
					items: [
						{
							label: "Pivot price",
							value: fmtIdr(item.pivot),
							hint: "Breakout level above base",
						},
						{
							label: "Base stop",
							value: fmtIdr(item.stop),
							hint: "Floor below last pullback",
						},
						{
							label: "ATR(14)",
							value: fmtIdr(item.atr14),
							hint: "Avg daily range",
						},
						{
							label: "Close in day range",
							value: fmtMetric(item.closeRangePct, "%"),
							hint: "Target ≥ 50% (green bar)",
							tone:
								item.closeRangePct == null
									? undefined
									: item.closeRangePct >= 50
										? "text-emerald-700"
										: "text-slate-900",
						},
						{
							label: "Volume dry-up",
							value: fmtMetric(item.volumeDryUp, "x"),
							hint: "Target ≤ 1.05x (strong ≤ 0.70x)",
							tone:
								item.volumeDryUp == null
									? undefined
									: item.volumeDryUp <= 1.05
										? "text-emerald-700"
										: "text-slate-900",
						},
						{
							label: "Breakout volume",
							value: fmtMetric(item.breakoutVolume, "x"),
							hint: "Target ≥ 1.5x (today / 50D avg)",
							tone:
								item.breakoutVolume == null
									? undefined
									: item.breakoutVolume >= 1.5
										? "text-emerald-700"
										: "text-slate-900",
						},
						{
							label: "Contraction depths",
							value:
								item.contractions.map((x) => fmtMetric(x, "%")).join(" → ") ||
								"Unavailable",
							hint: "Oldest to newest; final pullback must be ≤ 70% of prior and ≤ 15% deep.",
							wide: true,
						},
					],
				},
			]
				.map((group) => ({
					...group,
					items: isPartialHistory
						? group.items.filter((m) => !m.value.includes("Unavailable"))
						: group.items,
				}))
				.filter((group) => group.items.length > 0)
		: [];
	const groupedGateKeys = new Set(gateGroups.flatMap((g) => g.keys));
	const orderedGateGroups = item
		? [
				...gateGroups.map((group) => ({
					title: group.title,
					entries: group.keys
						.filter((key) => key in item.criteria)
						.map((key) => [key, item.criteria[key]] as const),
				})),
				{
					title: "Other checks",
					entries: criteriaEntries.filter(([key]) => !groupedGateKeys.has(key)),
				},
			].filter((group) => group.entries.length > 0)
		: [];

	return (
		<section
			aria-label="260-session VCP structure and replay"
			aria-busy={loading}
			className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
		>
			<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
				<div>
					<SectionHeading className="text-sm! font-bold text-slate-900 leading-snug">
						260-session VCP structure and replay
					</SectionHeading>
					<p className="text-xs text-slate-600">
						Stage-2 trend template, contraction geometry, and historical
						outcomes
					</p>
				</div>
				{item && criteriaEntries.length > 0 && (
					<span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
						{passedCount}/{criteriaEntries.length} gates passed
					</span>
				)}
			</div>

			{loading && (
				<div
					role="status"
					aria-label="Loading VCP research"
					className="space-y-3"
				>
					<div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
						{Array.from({ length: 6 }, (_, index) => (
							<div
								key={index}
								className="h-10 rounded-xl bg-slate-100 animate-pulse"
							/>
						))}
					</div>
				</div>
			)}

			{!loading && error && (
				<div
					role="alert"
					className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/45 p-3.5 text-sm text-rose-950"
				>
					<span>260-session research could not load for {symbol}.</span>
					<button
						type="button"
						onClick={onRetry}
						className="min-h-11 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
					>
						Retry
					</button>
				</div>
			)}

			{!loading && !error && response && !item && (
				<p className="text-sm text-slate-600">
					No completed 260-session research snapshot for {symbol}.
				</p>
			)}

			{!loading && !error && response && item && (
				<>
					<p className="text-xs text-slate-600 leading-relaxed">
						Session {response.session ?? "Unavailable"}
						{response.session &&
						stockSession &&
						response.session !== stockSession
							? " (historical snapshot)"
							: ""}
						{response.version ? `, ${response.version}` : ""}, {item.sessions}{" "}
						usable sessions,{" "}
						{item.provider === "yahoo"
							? "Yahoo Finance"
							: item.provider
								? "IDX daily summary"
								: "Source unavailable"}
						{item.verifiedOverlap ? " with verified Yahoo and IDX overlap" : ""}
						.
					</p>

					{isPartialHistory ? (
						<div className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3.5 text-xs text-slate-700 space-y-1">
							<p className="font-semibold text-amber-950">
								Partial history ({item.sessions} / 260 usable sessions)
							</p>
							<p className="leading-relaxed">
								{item.reason} Trend template gates (SMA 150/200, 52-week range,
								and relative strength rank) unlock automatically after the next
								Yahoo Finance backfill sync.
							</p>
						</div>
					) : (
						failedOrUnavailable.length > 0 && (
							<div className="space-y-1.5">
								<p className="text-xs font-semibold text-slate-700">
									Blocking or missing gates
								</p>
								<ul className="divide-y divide-slate-100 text-xs">
									{failedOrUnavailable.map(([key, state]) => (
										<li
											key={key}
											className="flex items-center justify-between gap-3 py-1.5"
										>
											<span className="sr-only">
												{gateLabels[key] ?? key}: {state}
											</span>
											<span aria-hidden="true" className="text-slate-700">
												{gateLabels[key] ?? key}
											</span>
											<span
												aria-hidden="true"
												className={`shrink-0 rounded-md px-2 py-0.5 font-semibold capitalize ${
													state === "fail"
														? "bg-rose-50 text-rose-800"
														: "bg-amber-50 text-amber-900"
												}`}
											>
												{state}
											</span>
										</li>
									))}
								</ul>
							</div>
						)
					)}

					{(metricGroups.length > 0 || smaRows.length > 0) && (
						<div className="space-y-4">
							{metricGroups.map((group) => (
								<div key={group.title} className="space-y-2">
									<p className="text-xs font-semibold text-slate-500">
										{group.title}
									</p>
									{group.title === "Trend and relative strength" &&
										smaRows.length > 0 && (
											<dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-xs tabular-nums sm:grid-cols-3">
												{smaRows.map((ma) => {
													const dist = fmtDistancePct(close, ma.value);
													return (
														<div
															key={ma.label}
															className="border-b border-slate-100 pb-2"
														>
															<dt className="text-slate-500">{ma.label}</dt>
															<dd className="mt-0.5 space-y-0.5">
																<span className="font-semibold text-slate-900 block">
																	{fmtIdr(ma.value)}
																</span>
																{dist && (
																	<span
																		className={`block ${
																			dist.isAbove
																				? "text-emerald-700"
																				: "text-rose-700"
																		}`}
																	>
																		{dist.text}
																	</span>
																)}
															</dd>
														</div>
													);
												})}
											</dl>
										)}
									<dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-xs tabular-nums sm:grid-cols-2">
										{group.items.map((metric) => (
											<div
												key={metric.label}
												className={`border-b border-slate-100 pb-2 ${
													metric.wide ? "sm:col-span-2" : ""
												}`}
											>
												<dt className="text-slate-500">{metric.label}</dt>
												<dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
													<span
														className={`font-semibold ${
															metric.tone ?? "text-slate-900"
														}`}
													>
														{metric.value}
													</span>
													{metric.hint && (
														<span className="text-slate-500 font-normal">
															{metric.hint}
														</span>
													)}
												</dd>
											</div>
										))}
									</dl>
								</div>
							))}
						</div>
					)}

					<details className="border-t border-slate-100 pt-1 text-xs text-slate-700">
						<summary className="flex min-h-11 cursor-pointer items-center font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700">
							View all {criteriaEntries.length} VCP gates
						</summary>
						<div className="space-y-3 pb-2">
							{orderedGateGroups.map((group) => {
								const groupPassed = group.entries.filter(
									([, state]) => state === "pass",
								).length;
								return (
									<div key={group.title} className="space-y-1">
										<div className="flex items-center justify-between text-xs">
											<span className="font-semibold text-slate-500">
												{group.title}
											</span>
											<span className="text-slate-500 tabular-nums">
												{groupPassed}/{group.entries.length}
											</span>
										</div>
										<ul className="divide-y divide-slate-100">
											{group.entries.map(([key, state]) => (
												<li
													key={key}
													className="flex items-start justify-between gap-3 py-2"
												>
													<div className="min-w-0 space-y-0.5">
														<p className="font-semibold text-slate-800 leading-snug">
															{gateLabels[key] ?? key}
														</p>
														{gateTriggers[key] && (
															<p className="text-slate-500 leading-snug">
																{gateTriggers[key]}
															</p>
														)}
													</div>
													<span
														className={`shrink-0 rounded-md px-2 py-0.5 font-semibold capitalize mt-0.5 ${
															state === "pass"
																? "bg-emerald-50 text-emerald-800"
																: state === "fail"
																	? "bg-rose-50 text-rose-800"
																	: "bg-amber-50 text-amber-900"
														}`}
													>
														{state}
													</span>
												</li>
											))}
										</ul>
									</div>
								);
							})}
						</div>
					</details>

					{response.outcomes.length > 0 && (
						<div className="border-t border-slate-100 pt-3 space-y-2">
							<SubHeading className="text-xs font-bold text-slate-900">
								Recent breakout outcomes ({response.outcomes.length})
							</SubHeading>
							<p className="text-xs text-slate-600">
								Forward returns and simulated results depend on available
								prices. History can omit delisted stocks and corporate actions.
							</p>
							<ul className="divide-y divide-slate-100 text-xs text-slate-700 tabular-nums">
								{response.outcomes.map((row) => (
									<li
										key={row.session}
										className="py-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
									>
										<span className="font-semibold text-slate-900">
											{row.session}
										</span>
										<div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-600">
											<span>5D {fmtMetric(row.forward5, "%")}</span>
											<span>
												20D{" "}
												{row.observedSessions < 20
													? "Pending"
													: fmtMetric(row.forward20, "%")}
											</span>
											<span className="font-semibold text-slate-900">
												Replay {fmtMetric(row.replayNetR, "R")}
											</span>
										</div>
									</li>
								))}
							</ul>
						</div>
					)}
				</>
			)}
		</section>
	);
}
