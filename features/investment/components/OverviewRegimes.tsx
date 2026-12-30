"use client";

import { useState } from "react";
import {
	type LucideIcon,
	TrendingUp,
	TrendingDown,
	AlertTriangle,
	ChevronDown,
	ChevronRight,
	Info,
	Globe,
	Coins,
	Building,
} from "lucide-react";
import type { CompassBridgeSummary } from "@/features/utils/stock-tools/stock-explorer/types";
import { getStateBadge, getStateShortLabel } from "../lib/engine/states";
import type {
	InvestmentCompassData,
	LeadingPulse,
	MarketRegimeScore,
	RegimeFactor,
} from "../types";

function splitMetricValue(raw: string): {
	main: string;
	detail: string | null;
} {
	const match = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
	if (!match) return { main: raw, detail: null };
	return { main: match[1].trim(), detail: match[2].trim() };
}

function shortGlobalLabel(label: string): string {
	return label
		.replace("US High-Yield OAS Spread", "High-yield spread")
		.replace("US Dollar Index Trend (DXY)", "DXY trend")
		.replace("CBOE Volatility Index (VIX)", "VIX")
		.replace("Growth & Financial Conditions", "Growth & conditions");
}

function FactorDetailCard({
	id,
	factor,
	onClose,
}: {
	id: string;
	factor: RegimeFactor;
	onClose: () => void;
}) {
	const { main, detail } = splitMetricValue(factor.valueStr);
	const detailTone =
		factor.direction === "bullish"
			? "text-emerald-700"
			: factor.direction === "bearish"
				? "text-rose-700"
				: "text-slate-700";
	return (
		<section
			id={`factor-detail-${id}`}
			aria-label="Factor breakdown detail"
			className="mt-3 bg-white text-slate-800 rounded-2xl p-4 shadow-xs border border-slate-200/80 space-y-3"
		>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 space-y-2">
					<h4 className="text-sm font-bold text-slate-900 break-words">
						{factor.label}
					</h4>
					<dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-xs tabular-nums">
						<div className="flex items-baseline gap-1.5">
							<dt className="font-medium text-slate-500">Reading</dt>
							<dd className="font-bold text-slate-900">{main}</dd>
						</div>
						{detail && (
							<div className="flex items-baseline gap-1.5">
								<dt className="font-medium text-slate-500">Change</dt>
								<dd className={`font-semibold ${detailTone}`}>{detail}</dd>
							</div>
						)}
						<div className="flex items-baseline gap-1.5">
							<dt className="font-medium text-slate-500">Score</dt>
							<dd className="font-semibold text-slate-900">
								{factor.score} / 100
							</dd>
						</div>
						<div className="flex items-baseline gap-1.5">
							<dt className="font-medium text-slate-500">Weight</dt>
							<dd className="font-semibold text-slate-900">{factor.weight}%</dd>
						</div>
					</dl>
				</div>
				<button
					type="button"
					onClick={onClose}
					className="min-h-11 text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1 bg-slate-100 hover:bg-slate-200/80 rounded-lg cursor-pointer shrink-0 transition-colors"
				>
					Close
				</button>
			</div>
			<p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed pt-2.5 border-t border-slate-100">
				{factor.note}
			</p>
		</section>
	);
}

function ContextNotes({
	flags,
	className = "",
}: {
	flags: string[];
	className?: string;
}) {
	if (flags.length === 0) return null;
	return (
		<ul
			aria-label="Context notes"
			className={`space-y-1.5 border-t border-slate-100 text-xs font-medium text-slate-600 leading-relaxed tabular-nums ${className}`}
		>
			{flags.map((flag, idx) => (
				<li key={idx}>{flag}</li>
			))}
		</ul>
	);
}

function formatDeltaPts(value: number) {
	if (value === 0) return { text: "0 pts", tone: "text-slate-600" };
	return {
		text: `${value > 0 ? "+" : ""}${value} pts`,
		tone: value > 0 ? "text-emerald-700" : "text-rose-700",
	};
}

function ScoreDeltaRow({
	delta1d,
	delta5d,
	className = "",
}: {
	delta1d: number | null;
	delta5d: number | null;
	className?: string;
}) {
	if (delta1d == null && delta5d == null) return null;
	const d1 = delta1d != null ? formatDeltaPts(delta1d) : null;
	const d5 = delta5d != null ? formatDeltaPts(delta5d) : null;
	return (
		<dl
			className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums ${className}`}
		>
			{d1 && (
				<div className="flex items-baseline gap-1.5">
					<dt className="font-medium text-slate-500">1-day</dt>
					<dd className={`font-semibold ${d1.tone}`}>{d1.text}</dd>
				</div>
			)}
			{d5 && (
				<div className="flex items-baseline gap-1.5">
					<dt className="font-medium text-slate-500">5-day</dt>
					<dd className={`font-semibold ${d5.tone}`}>{d5.text}</dd>
				</div>
			)}
		</dl>
	);
}

export default function OverviewRegimes({
	globalRegime,
	ihsgRegime,
	cryptoRegime,
	ihsgPosture,
	permissions,
	previous,
	linkedSnapshot,
	section = "all",
}: {
	globalRegime: MarketRegimeScore;
	ihsgRegime: MarketRegimeScore;
	cryptoRegime: MarketRegimeScore;
	ihsgPosture?: CompassBridgeSummary | null;
	permissions?: {
		ihsg?: { mandate?: { state?: string } };
		crypto?: { mandate?: { state?: string } };
	} | null;
	previous?: InvestmentCompassData["previousSnapshot"];
	linkedSnapshot?: string | null;
	section?: "all" | "global" | "markets";
}) {
	const [activeFactors, setActiveFactors] = useState<
		Partial<Record<MarketRegimeScore["id"], RegimeFactor>>
	>({});
	const toggleFactor = (
		regimeId: MarketRegimeScore["id"],
		factor: RegimeFactor,
	) => {
		setActiveFactors((prev) =>
			prev[regimeId]?.key === factor.key
				? { ...prev, [regimeId]: undefined }
				: { ...prev, [regimeId]: factor },
		);
	};
	const clearFactor = (regimeId: MarketRegimeScore["id"]) => {
		setActiveFactors((prev) => ({ ...prev, [regimeId]: undefined }));
	};

	const getScoreBarColor = (score: number) => {
		if (score >= 65) return "bg-emerald-500";
		if (score >= 45) return "bg-amber-500";
		if (score >= 30) return "bg-rose-500";
		return "bg-rose-600";
	};

	const renderLeadingPulse = (leading?: LeadingPulse | null) => {
		if (!leading || leading.signals.length === 0) return null;
		const isRecovery = leading.bias === "early_recovery";
		const isWarning = leading.bias === "early_warning";

		return (
			<div className="mb-3 space-y-2">
				{(isRecovery || isWarning) && (
					<div
						className={`rounded-2xl border p-3.5 text-slate-900 ${
							isRecovery
								? "bg-emerald-50/45 border-emerald-200/80"
								: "bg-amber-50/45 border-amber-200/80"
						}`}
					>
						<div className="flex flex-wrap items-center justify-between gap-2 mb-1">
							<span
								className={`text-xs font-bold ${
									isRecovery ? "text-emerald-800" : "text-amber-900"
								}`}
							>
								{leading.label}
							</span>
							<span className="text-xs font-bold text-slate-700 tabular-nums">
								{leading.score}/100
							</span>
						</div>
						<p className="text-xs text-slate-600 leading-relaxed">
							{leading.summary}
						</p>
					</div>
				)}

				<details className="group border-t border-slate-100 pt-1">
					<summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
						<span>
							Leading pulse: {leading.label} ({leading.score}/100)
						</span>
						<ChevronDown
							aria-hidden="true"
							className="w-4 h-4 text-slate-500 shrink-0 transition-transform group-open:rotate-180"
						/>
					</summary>
					<div className="divide-y divide-slate-100 pb-2">
						{leading.signals.map((sig) => {
							const { main, detail } = splitMetricValue(sig.valueStr);
							const toneText =
								sig.direction === "bullish"
									? "text-emerald-700"
									: sig.direction === "bearish"
										? "text-rose-700"
										: "text-slate-600";
							return (
								<div
									key={sig.key}
									className="py-3 first:pt-1 last:pb-1 space-y-1"
								>
									<div className="flex items-center justify-between gap-2">
										<span className="text-xs sm:text-sm font-semibold text-slate-900">
											{sig.label}
										</span>
										<span
											className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold capitalize ${
												sig.direction === "bullish"
													? "bg-emerald-50 text-emerald-800"
													: sig.direction === "bearish"
														? "bg-rose-50 text-rose-800"
														: "bg-slate-100 text-slate-700"
											}`}
										>
											{sig.direction}
										</span>
									</div>
									<div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-nums">
										<span className="text-xs sm:text-sm font-bold text-slate-900">
											{main}
										</span>
										{detail && (
											<span className={`text-xs font-medium ${toneText}`}>
												{detail}
											</span>
										)}
									</div>
									<p className="text-xs text-slate-600 leading-relaxed">
										{sig.note}
									</p>
								</div>
							);
						})}
					</div>
				</details>
			</div>
		);
	};

	const renderRegimeCard = (
		regime: MarketRegimeScore,
		Icon: LucideIcon,
		accentBorder: string,
	) => {
		const effectiveState =
			permissions?.[regime.id as "ihsg" | "crypto"]?.mandate?.state ??
			(regime.id === "ihsg" ? ihsgPosture?.effectiveState : undefined) ??
			regime.state;
		const priorScore = previous?.scores?.[regime.id];
		const prior5dScore = previous?.scores5dAgo?.[regime.id];
		const scoreChange =
			priorScore != null
				? regime.score - priorScore
				: regime.id === "ihsg" && previous
					? regime.score - previous.score
					: null;
		const scoreChange5d =
			prior5dScore != null ? regime.score - prior5dScore : null;
		return (
			<div
				key={regime.id}
				className={`h-full bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-7 flex flex-col ${accentBorder}`}
			>
				<div>
					{/* Header */}
					<div className="flex items-start justify-between gap-3 mb-4">
						<div className="flex items-center gap-3">
							<div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
								<Icon className="w-5 h-5 text-slate-700" />
							</div>
							<div>
								<h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
									{regime.id === "ihsg" ? "IHSG" : "Crypto"}
								</h3>
								<p className="text-xs font-bold text-slate-500">
									{regime.marketName}
								</p>
							</div>
						</div>

						<span
							className={`px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 ${getStateBadge(effectiveState)}`}
						>
							{getStateShortLabel(effectiveState)}
						</span>
					</div>

					{/* Score Gauge Bar */}
					<div className="space-y-2.5 mb-4 py-2">
						<div className="flex items-baseline justify-between gap-3">
							<span className="font-semibold text-slate-600 text-xs">
								Regime score
							</span>
							<div className="flex items-baseline gap-1 tabular-nums">
								<span className="text-2xl sm:text-3xl font-bold text-slate-900 leading-none">
									{regime.score}
								</span>
								<span className="text-xs font-medium text-slate-500">
									/ 100
								</span>
							</div>
						</div>
						<div className="h-2.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
							<div
								className={`h-full origin-left ${getScoreBarColor(regime.score)}`}
								style={{
									transform: `scaleX(${Math.min(100, Math.max(0, regime.score)) / 100})`,
								}}
							/>
						</div>
						<div className="grid grid-cols-2 gap-x-3 gap-y-1 min-[400px]:flex min-[400px]:justify-between text-xs font-semibold text-slate-500 pt-0.5">
							<span>Stress (0)</span>
							<span>Defensive (30)</span>
							<span>Selective (45)</span>
							<span>Risk-On (65+)</span>
						</div>
						<ScoreDeltaRow
							delta1d={scoreChange}
							delta5d={scoreChange5d}
							className="pt-1 border-t border-slate-100"
						/>
					</div>

					{/* Dual-Axis Trend vs Valuation Separation */}
					<p className="mb-3 text-xs text-slate-600">
						Evidence coverage: {Math.round(regime.coverage * 100)}%
					</p>
					{!!regime.missingFactors?.length && (
						<details className="mb-4 text-xs text-slate-700">
							<summary className="min-h-11 cursor-pointer py-3 font-medium focus-visible:outline-2">
								Missing evidence ({regime.missingFactors.length})
							</summary>
							<ul className="list-disc space-y-1 pl-4">
								{regime.missingFactors.map((factor) => (
									<li key={factor}>{factor.replaceAll("_", " ")}</li>
								))}
							</ul>
						</details>
					)}
					{regime.dualAxis && (
						<dl className="mb-4 grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 border-y border-slate-100 py-3">
							<div className="space-y-1.5">
								<dt className="text-xs font-medium text-slate-500">
									Trading trend
								</dt>
								<dd className="flex flex-wrap items-center gap-2">
									<span
										className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${getStateBadge(
											regime.dualAxis.trendState,
										)}`}
									>
										{getStateShortLabel(regime.dualAxis.trendState)}
									</span>
									<span className="text-xs font-semibold text-slate-800 tabular-nums">
										{regime.dualAxis.trendScore}{" "}
										<span className="font-medium text-slate-500">/ 100</span>
									</span>
								</dd>
							</div>
							<div className="space-y-1.5">
								<dt className="text-xs font-medium text-slate-500">
									{regime.dualAxis.valuationLabel ?? "Valuation"}
								</dt>
								<dd className="flex flex-wrap items-center gap-2">
									<span
										className={`text-xs font-semibold px-2 py-0.5 rounded-md border capitalize ${
											regime.dualAxis.valuationState === "accumulation"
												? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
												: regime.dualAxis.valuationState === "distribution"
													? "bg-rose-50 text-rose-800 border-rose-200/80"
													: "bg-slate-100 text-slate-800 border-slate-200"
										}`}
									>
										{regime.dualAxis.valuationAvailable === false
											? "Unavailable"
											: regime.dualAxis.valuationState}
									</span>
									{regime.dualAxis.valuationAvailable !== false && (
										<span className="text-xs font-semibold text-slate-800 tabular-nums">
											{regime.dualAxis.valuationScore}{" "}
											<span className="font-medium text-slate-500">/ 100</span>
										</span>
									)}
								</dd>
							</div>
						</dl>
					)}

					{/* Diagnosis Narrative */}
					<div className="space-y-1.5 mb-5">
						<p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
							{regime.headline}
						</p>
						<p className="text-xs font-medium text-slate-500 leading-relaxed">
							{regime.diagnosis}
						</p>
						{regime.causalSummary && (
							<p className="text-xs font-semibold text-indigo-800 leading-relaxed">
								{regime.causalSummary}
							</p>
						)}
					</div>

					{regime.id === "ihsg" && ihsgPosture && (
						<>
							<details className="mb-4 space-y-1 border-b border-slate-200 pb-3 text-sm text-slate-700">
								<summary className="min-h-11 cursor-pointer py-3 font-semibold text-slate-900 focus-visible:outline-2">
									Trading posture:{" "}
									{getStateShortLabel(ihsgPosture.effectiveState)}
								</summary>
								<p>{ihsgPosture.permissions?.swing.reason}</p>
								{ihsgPosture.session && (
									<p className="text-xs text-slate-500">
										IDX session {ihsgPosture.session}
									</p>
								)}
								{previous && scoreChange != null && (
									<p>
										Previous snapshot {previous.asOf.slice(0, 10)}:{" "}
										{getStateShortLabel(previous.regime)}, {previous.score}/100.{" "}
										Score change {scoreChange > 0 ? "+" : ""}
										{scoreChange}.
									</p>
								)}
							</details>
							{linkedSnapshot && linkedSnapshot !== ihsgPosture.snapshotId && (
								<div
									role="status"
									className="mb-4 rounded-2xl bg-amber-50/45 border border-amber-200/80 p-3.5 text-xs font-medium text-amber-900"
								>
									Explorer used a different snapshot. This view was computed{" "}
									{ihsgPosture.computedAt &&
									Number.isFinite(Date.parse(ihsgPosture.computedAt))
										? `${new Date(ihsgPosture.computedAt).toLocaleString("en-GB", { timeZone: "Asia/Jakarta" })} WIB`
										: "earlier"}
									.
								</div>
							)}
						</>
					)}

					{/* Asymmetry Zone Callout Banner */}
					{regime.asymmetryZone && (
						<div
							className={`mb-4 p-3.5 sm:p-4 rounded-2xl border transition-colors ${
								regime.asymmetryZone.type === "accumulation"
									? "bg-emerald-50/45 border-emerald-200/80 text-slate-900"
									: "bg-rose-50/45 border-rose-200/80 text-slate-900"
							}`}
						>
							<div className="flex items-center gap-2 mb-1">
								{regime.asymmetryZone.type === "accumulation" ? (
									<TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
								) : (
									<AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
								)}
								<span
									className={`text-xs font-bold ${
										regime.asymmetryZone.type === "accumulation"
											? "text-emerald-800"
											: "text-rose-800"
									}`}
								>
									{regime.asymmetryZone.type === "accumulation"
										? "Accumulation zone"
										: "Distribution risk"}
								</span>
							</div>
							<p className="text-xs font-medium text-slate-600 leading-relaxed">
								{regime.asymmetryZone.description}
							</p>
						</div>
					)}

					{regime.marketStructure && (
						<p className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
							<span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-800">
								{regime.marketStructure.state === "confirmed_uptrend"
									? "Confirmed uptrend"
									: regime.marketStructure.state === "uptrend_under_pressure"
										? `Under pressure (${regime.marketStructure.effectiveDistCount} dist)`
										: regime.marketStructure.state === "rally_attempt"
											? `Rally attempt (Day ${regime.marketStructure.rallyDay})`
											: "In correction"}
							</span>
							<span className="text-slate-600 tabular-nums">
								{regime.marketStructure.note}
							</span>
						</p>
					)}

					{regime.cryptoTrendStack && (
						<p className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
							<span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-800">
								{regime.cryptoTrendStack.label}
							</span>
							<span className="text-slate-600">
								{regime.cryptoTrendStack.btcdMatrixLabel}
								{regime.cryptoTrendStack.volTertile
									? `, ${regime.cryptoTrendStack.volTertile} 1Y vol`
									: ""}
							</span>
						</p>
					)}

					{regime.transmissionChain && regime.transmissionChain.length > 0 && (
						<ol
							aria-label="Causal transmission chain"
							className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600"
						>
							{regime.transmissionChain.map((node, idx) => (
								<li key={node} className="inline-flex items-center gap-1.5">
									{idx > 0 && (
										<ChevronRight
											aria-hidden="true"
											className="h-3.5 w-3.5 text-slate-400 shrink-0"
										/>
									)}
									<span>{node}</span>
								</li>
							))}
						</ol>
					)}

					{renderLeadingPulse(regime.leading)}

					{/* Contributing Factors Pills */}
					<details className="group space-y-3 pt-1 border-t border-slate-100">
						<summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
							<span>View signals ({regime.factors.length})</span>
							<ChevronDown
								aria-hidden="true"
								className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-180"
							/>
						</summary>

						<div className="divide-y divide-slate-100">
							{regime.factors.map((factor) => {
								const isBull = factor.direction === "bullish";
								const isBear = factor.direction === "bearish";
								const isSelected = activeFactors[regime.id]?.key === factor.key;
								const { main, detail } = splitMetricValue(factor.valueStr);
								const detailTone = isBull
									? "text-emerald-700"
									: isBear
										? "text-rose-700"
										: "text-slate-600";

								return (
									<button
										key={factor.key}
										type="button"
										onClick={() => toggleFactor(regime.id, factor)}
										aria-expanded={isSelected}
										aria-controls={`factor-detail-${regime.id}`}
										className={`w-full min-h-11 px-2.5 py-3 first:rounded-t-xl last:rounded-b-xl text-left transition-colors cursor-pointer touch-manipulation space-y-1 ${
											isSelected
												? "bg-slate-100/90 text-slate-900"
												: "bg-transparent hover:bg-slate-50/90"
										}`}
									>
										<div className="flex items-center justify-between gap-2">
											<span className="text-xs sm:text-sm font-semibold text-slate-900">
												{factor.label}
											</span>
											{isBull ? (
												<TrendingUp
													aria-hidden="true"
													className="w-4 h-4 text-emerald-700 shrink-0"
												/>
											) : isBear ? (
												<TrendingDown
													aria-hidden="true"
													className="w-4 h-4 text-rose-700 shrink-0"
												/>
											) : (
												<Info
													aria-hidden="true"
													className="w-4 h-4 text-slate-500 shrink-0"
												/>
											)}
										</div>
										<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 tabular-nums">
											<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
												<span className="text-xs sm:text-sm font-bold text-slate-900">
													{main}
												</span>
												{detail && (
													<span className={`text-xs font-medium ${detailTone}`}>
														{detail}
													</span>
												)}
											</div>
											<div className="flex items-baseline gap-x-2.5 text-xs text-slate-500">
												<span>
													Score{" "}
													<strong className="font-semibold text-slate-700">
														{factor.score}
													</strong>
												</span>
												<span>
													Weight{" "}
													<strong className="font-semibold text-slate-700">
														{factor.weight}%
													</strong>
												</span>
											</div>
										</div>
									</button>
								);
							})}
						</div>

						{/* Inline Factor Detail Card */}
						{activeFactors[regime.id] &&
							regime.factors.some(
								(f) => f.key === activeFactors[regime.id]?.key,
							) && (
								<FactorDetailCard
									id={regime.id}
									factor={activeFactors[regime.id]!}
									onClose={() => clearFactor(regime.id)}
								/>
							)}
					</details>
				</div>

				<ContextNotes flags={regime.contextFlags} className="pt-3.5 mt-4" />
			</div>
		);
	};

	const renderGlobalAnchor = () => (
		<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6">
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
				<div className="flex items-center gap-3">
					<div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
						<Globe className="w-4 h-4" />
					</div>
					<div>
						<h3 className="text-base font-bold text-slate-900">
							Global liquidity
						</h3>
						<p className="text-xs font-semibold text-slate-500">
							US Net Liquidity, credit spreads, dollar trend and real yields
						</p>
					</div>
				</div>

				<div className="flex flex-col items-start sm:items-end gap-1.5">
					<div className="flex items-center gap-2">
						<span
							className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${getStateBadge(globalRegime.state)}`}
						>
							{getStateShortLabel(globalRegime.state)}
						</span>
						<div className="flex items-baseline gap-1 text-xs font-bold text-slate-800 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-lg tabular-nums">
							<span>{globalRegime.score}</span>
							<span className="text-xs text-slate-500 font-medium">/ 100</span>
						</div>
					</div>
					<ScoreDeltaRow
						delta1d={
							previous?.scores?.global != null
								? globalRegime.score - previous.scores.global
								: null
						}
						delta5d={
							previous?.scores5dAgo?.global != null
								? globalRegime.score - previous.scores5dAgo.global
								: null
						}
					/>
				</div>
			</div>

			<div className="space-y-1 pt-3">
				<p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
					{globalRegime.headline}
				</p>
				<p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
					{globalRegime.diagnosis}
				</p>
			</div>
			<p className="mt-2 text-xs text-slate-600 tabular-nums">
				Evidence coverage: {Math.round(globalRegime.coverage * 100)}%
			</p>
			{!!globalRegime.missingFactors?.length && (
				<details className="mt-2 text-xs text-slate-700">
					<summary className="cursor-pointer py-3 font-medium focus-visible:outline-2">
						Missing evidence ({globalRegime.missingFactors.length})
					</summary>
					<ul className="list-disc space-y-1 pl-4">
						{globalRegime.missingFactors.map((factor) => (
							<li key={factor}>{factor.replaceAll("_", " ")}</li>
						))}
					</ul>
				</details>
			)}

			{renderLeadingPulse(globalRegime.leading)}

			<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100">
				{globalRegime.factors.map((f) => {
					const isSelected = activeFactors.global?.key === f.key;
					const { main, detail } = splitMetricValue(f.valueStr);
					const detailTone = isSelected
						? "text-slate-300"
						: f.direction === "bullish"
							? "text-emerald-700"
							: f.direction === "bearish"
								? "text-rose-700"
								: "text-slate-600";
					return (
						<button
							key={f.key}
							type="button"
							onClick={() => toggleFactor("global", f)}
							aria-expanded={isSelected}
							aria-controls={`factor-detail-${globalRegime.id}`}
							className={`min-h-11 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer active:scale-[0.99] touch-manipulation flex flex-col justify-between gap-0.5 ${
								isSelected
									? "bg-slate-900 text-white shadow-2xs"
									: "bg-slate-50/80 border border-slate-200/70 text-slate-900 hover:bg-slate-100/80"
							}`}
						>
							<span
								className={`text-xs font-medium ${
									isSelected ? "text-slate-300" : "text-slate-500"
								}`}
							>
								{shortGlobalLabel(f.label)}
							</span>
							<span className="text-sm sm:text-base font-bold tabular-nums leading-snug">
								{main}
							</span>
							{detail && (
								<span
									className={`text-xs font-medium tabular-nums ${detailTone}`}
								>
									{detail}
								</span>
							)}
						</button>
					);
				})}
			</div>

			{activeFactors.global &&
				globalRegime.factors.some(
					(f) => f.key === activeFactors.global?.key,
				) && (
					<FactorDetailCard
						id={globalRegime.id}
						factor={activeFactors.global}
						onClose={() => clearFactor("global")}
					/>
				)}

			<ContextNotes flags={globalRegime.contextFlags} className="pt-3 mt-3" />
		</div>
	);

	if (section === "global") {
		return (
			<div className="space-y-4">
				<div>
					<h2 className="text-xl font-bold tracking-tight text-slate-900">
						Macro &amp; economy
					</h2>
					<p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
						Upstream dollar liquidity sets the risk ceiling for Indonesian
						equities and crypto.
					</p>
				</div>
				{renderGlobalAnchor()}
			</div>
		);
	}

	if (section === "markets") {
		return (
			<div className="space-y-4">
				<div>
					<h2 className="text-xl font-bold tracking-tight text-slate-900">
						Market regimes
					</h2>
					<p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
						Local trend, breadth, and flow scored against global liquidity carry
						(0 to 100 regime gauge, not a return forecast).
					</p>
				</div>
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
					<div className="lg:col-span-6">
						{renderRegimeCard(
							ihsgRegime,
							Building,
							"hover:border-slate-300 transition-colors",
						)}
					</div>
					<div className="lg:col-span-6">
						{renderRegimeCard(
							cryptoRegime,
							Coins,
							"hover:border-slate-300 transition-colors",
						)}
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-4">
			<div>
				<h2 className="text-xl font-bold tracking-tight text-slate-900">
					Market conditions
				</h2>
				<p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
					Score from 0 to 100 indicating current market regime, not a return
					forecast.
				</p>
			</div>
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
				<div className="lg:col-span-12">{renderGlobalAnchor()}</div>
				<div className="lg:col-span-6">
					{renderRegimeCard(
						ihsgRegime,
						Building,
						"hover:border-slate-300 transition-colors",
					)}
				</div>
				<div className="lg:col-span-6">
					{renderRegimeCard(
						cryptoRegime,
						Coins,
						"hover:border-slate-300 transition-colors",
					)}
				</div>
			</div>
		</div>
	);
}
