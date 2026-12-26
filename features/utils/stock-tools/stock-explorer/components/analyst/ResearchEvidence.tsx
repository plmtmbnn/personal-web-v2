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

const fmtIdr = (value: number | null | undefined) =>
	value == null
		? "Unavailable"
		: `Rp ${Math.round(value).toLocaleString("id-ID")}`;

const fmtMetric = (value: number | null | undefined, unit = "") =>
	value == null
		? "Unavailable"
		: value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + unit;

export function ResearchEvidence({
	symbol,
	stockSession,
	response,
	loading,
	error,
	headingLevel = "h3",
	onRetry,
}: {
	symbol: string;
	stockSession: string | null;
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
	const metricRows: Array<[string, string]> = item
		? [
				[
					"SMA 50 / 150 / 200",
					[item.sma50, item.sma150, item.sma200]
						.map((x) =>
							x == null ? "Unavailable" : Math.round(x).toLocaleString("id-ID"),
						)
						.join(" / "),
				],
				["SMA200 slope", fmtMetric(item.slope200Pct, "%")],
				["52-week range position", fmtMetric(item.rangePositionPct, "%")],
				["Multi-horizon RS vs IHSG", fmtMetric(item.relativeStrength, " pp")],
				["Eligible-universe percentile", fmtMetric(item.percentile)],
				["ATR(14)", fmtIdr(item.atr14)],
				["Candle close range", fmtMetric(item.closeRangePct, "%")],
				["Pivot / base stop", `${fmtIdr(item.pivot)} / ${fmtIdr(item.stop)}`],
				[
					"Contraction depths",
					item.contractions.map((x) => fmtMetric(x, "%")).join(", ") ||
						"Unavailable",
				],
				[
					"Dry-up / breakout volume",
					`${fmtMetric(item.volumeDryUp, "x")} / ${fmtMetric(item.breakoutVolume, "x")}`,
				],
			]
		: [];
	const visibleMetricRows = isPartialHistory
		? metricRows.filter(([, value]) => !value.includes("Unavailable"))
		: metricRows;

	return (
		<section
			aria-label="260-session VCP structure and replay"
			aria-busy={loading}
			className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
		>
			<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
				<div>
					<SectionHeading className="text-sm font-bold text-slate-900">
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
					className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 border-l-4 border-l-rose-600 bg-white p-3.5 text-sm text-slate-800"
				>
					<span>260-session research could not load for {symbol}.</span>
					<button
						type="button"
						onClick={onRetry}
						className="min-h-11 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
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
						<div className="rounded-xl border border-amber-200/90 border-l-4 border-l-amber-500 bg-white p-3.5 text-xs text-slate-700 space-y-1">
							<p className="font-semibold text-amber-900">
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
								<div className="flex flex-wrap gap-1.5">
									{failedOrUnavailable.map(([key, state]) => (
										<span
											key={key}
											className={`rounded-md border px-2 py-1 text-xs font-medium ${
												state === "fail"
													? "border-rose-200 bg-rose-50 text-rose-800"
													: "border-amber-200 bg-amber-50 text-amber-900"
											}`}
										>
											{gateLabels[key] ?? key}: {state}
										</span>
									))}
								</div>
							</div>
						)
					)}

					{visibleMetricRows.length > 0 && (
						<dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs tabular-nums sm:grid-cols-2">
							{visibleMetricRows.map(([key, value]) => (
								<div key={key} className="border-b border-slate-100 pb-2">
									<dt className="text-slate-600">{key}</dt>
									<dd className="font-mono font-semibold text-slate-900 mt-0.5">
										{value}
									</dd>
								</div>
							))}
						</dl>
					)}

					<details className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 text-xs text-slate-700">
						<summary className="flex min-h-11 cursor-pointer items-center font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700">
							View all {criteriaEntries.length} VCP gates
						</summary>
						<ul className="divide-y divide-slate-200/70 pb-2">
							{criteriaEntries.map(([key, state]) => (
								<li
									key={key}
									className="flex flex-wrap justify-between gap-x-3 py-1.5"
								>
									<span>{gateLabels[key] ?? key}</span>
									<span
										className={`font-semibold capitalize ${
											state === "pass"
												? "text-emerald-700"
												: state === "fail"
													? "text-rose-700"
													: "text-amber-800"
										}`}
									>
										{state}
									</span>
								</li>
							))}
						</ul>
					</details>

					{response.outcomes.length > 0 && (
						<div className="border-t border-slate-100 pt-3 space-y-1.5">
							<SubHeading className="text-xs font-bold text-slate-900">
								Recent breakout outcomes ({response.outcomes.length})
							</SubHeading>
							<p className="text-xs text-slate-600">
								Forward returns and simulated results depend on available
								prices. History can omit delisted stocks and corporate actions.
							</p>
							<ul className="space-y-1.5 text-xs text-slate-700 tabular-nums">
								{response.outcomes.map((row) => (
									<li key={row.session} className="font-mono">
										{row.session}: 5D {fmtMetric(row.forward5, "%")}, 20D{" "}
										{row.observedSessions < 20
											? "Pending"
											: fmtMetric(row.forward20, "%")}
										, replay {fmtMetric(row.replayNetR, "R")}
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
