"use client";

import { useState } from "react";
import {
	type LucideIcon,
	TrendingUp,
	TrendingDown,
	AlertTriangle,
	ChevronDown,
	Info,
	Globe,
	Coins,
	Building,
} from "lucide-react";
import type { CompassBridgeSummary } from "@/features/utils/stock-tools/stock-explorer/types";
import type {
	InvestmentCompassData,
	LeadingPulse,
	MarketRegimeScore,
	RegimeFactor,
} from "../types";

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

	const getStateBadge = (state: string) => {
		switch (state) {
			case "risk_on":
				return "bg-emerald-50 text-emerald-800 border-emerald-200/80";
			case "selective":
				return "bg-amber-50 text-amber-800 border-amber-200/80";
			case "defensive":
				return "bg-rose-50 text-rose-800 border-rose-200/80";
			case "stress":
				return "bg-rose-100 text-rose-900 border-rose-300";
			default:
				return "bg-slate-100 text-slate-800 border-slate-200";
		}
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
						className={`rounded-2xl bg-white border p-3.5 text-slate-900 ${
							isRecovery
								? "border-emerald-200/90 border-l-4 border-l-emerald-600"
								: "border-amber-200/90 border-l-4 border-l-amber-600"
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
							<span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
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
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-2">
						{leading.signals.map((sig) => (
							<div
								key={sig.key}
								className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-1"
							>
								<div className="flex items-start justify-between gap-2">
									<span className="text-xs font-bold text-slate-800">
										{sig.label}
									</span>
									<span
										className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold capitalize ${
											sig.direction === "bullish"
												? "bg-emerald-50 text-emerald-800"
												: sig.direction === "bearish"
													? "bg-rose-50 text-rose-800"
													: "bg-slate-200/70 text-slate-700"
										}`}
									>
										{sig.direction}
									</span>
								</div>
								<p className="text-xs font-mono font-bold text-slate-900 tabular-nums">
									{sig.valueStr}
								</p>
								<p className="text-xs text-slate-600 leading-relaxed">
									{sig.note}
								</p>
							</div>
						))}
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
							{effectiveState.replace("_", " ")}
						</span>
					</div>

					{/* Score Gauge Bar */}
					<div className="space-y-3 mb-4 py-2">
						<div className="flex items-center justify-between text-xs">
							<span className="font-bold text-slate-600 text-xs">
								Regime score
							</span>
							<div className="flex items-baseline gap-1.5">
								<span className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
									{regime.score}
								</span>
								<span className="text-xs font-bold text-slate-500">/ 100</span>
								{scoreChange != null && scoreChange !== 0 && (
									<span
										className={`text-xs font-bold tabular-nums ${
											scoreChange > 0 ? "text-emerald-700" : "text-rose-700"
										}`}
									>
										({scoreChange > 0 ? "+" : ""}
										{scoreChange} 1D
										{scoreChange5d != null
											? ` / ${scoreChange5d > 0 ? "+" : ""}${scoreChange5d} 5D`
											: ""}
										)
									</span>
								)}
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
						<div className="mb-4 grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 border-y border-slate-100 py-3">
							<div className="space-y-0.5">
								<span className="text-xs font-bold text-slate-500 block">
									Trading trend
								</span>
								<div className="flex items-center gap-1.5">
									<span
										className={`text-xs font-bold px-1.5 py-0.5 rounded border ${getStateBadge(
											regime.dualAxis.trendState,
										)}`}
									>
										{regime.dualAxis.trendState.replace("_", " ")}
									</span>
									<span className="text-xs font-bold text-slate-500 tabular-nums">
										{regime.dualAxis.trendScore}
									</span>
								</div>
							</div>
							<div className="space-y-0.5">
								<span className="text-xs font-bold text-slate-500 block">
									{regime.dualAxis.valuationLabel ?? "Valuation"}
								</span>
								<div className="flex items-center gap-1.5">
									<span
										className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
											regime.dualAxis.valuationState === "accumulation"
												? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
												: regime.dualAxis.valuationState === "distribution"
													? "bg-rose-50 text-rose-800 border-rose-200/80"
													: "bg-slate-100 text-slate-800 border-slate-200"
										}`}
									>
										{regime.dualAxis.valuationAvailable === false
											? "unavailable"
											: regime.dualAxis.valuationState}
									</span>
									<span className="text-xs font-bold text-slate-500 tabular-nums">
										{regime.dualAxis.valuationAvailable === false
											? ""
											: regime.dualAxis.valuationScore}
									</span>
								</div>
							</div>
						</div>
					)}

					{/* Diagnosis Narrative */}
					<div className="space-y-1.5 mb-5">
						<h4 className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
							{regime.headline}
						</h4>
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
									{ihsgPosture.effectiveState.replace("_", " ")}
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
										{previous.regime.replace("_", " ")}, {previous.score}/100.{" "}
										Score change {scoreChange > 0 ? "+" : ""}
										{scoreChange}.
									</p>
								)}
							</details>
							{linkedSnapshot && linkedSnapshot !== ihsgPosture.snapshotId && (
								<p className="text-amber-800">
									Explorer used a different snapshot. This view was computed{" "}
									{new Date(ihsgPosture.computedAt ?? "").toLocaleString(
										"en-GB",
										{ timeZone: "Asia/Jakarta" },
									)}{" "}
									WIB.
								</p>
							)}
						</>
					)}

					{/* Asymmetry Zone Callout Banner */}
					{regime.asymmetryZone && (
						<div
							className={`mb-4 p-3.5 sm:p-4 rounded-2xl bg-white border transition-colors ${
								regime.asymmetryZone.type === "accumulation"
									? "border-emerald-200/90 border-l-4 border-l-emerald-600 text-slate-900"
									: "border-rose-200/90 border-l-4 border-l-rose-600 text-slate-900"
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

						<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
							{regime.factors.map((factor) => {
								const isBull = factor.direction === "bullish";
								const isBear = factor.direction === "bearish";
								const isSelected = activeFactors[regime.id]?.key === factor.key;

								return (
									<button
										key={factor.key}
										type="button"
										onClick={() => toggleFactor(regime.id, factor)}
										aria-expanded={isSelected}
										aria-controls={`factor-detail-${regime.id}`}
										className={`p-2.5 sm:p-3 rounded-xl border text-left transition-colors cursor-pointer active:scale-95 touch-manipulation ${
											isSelected
												? "ring-2 ring-slate-900 border-transparent shadow-xs"
												: ""
										} ${
											isBull
												? "bg-emerald-50/40 border-emerald-100/80 hover:bg-emerald-50"
												: isBear
													? "bg-rose-50/40 border-rose-100/80 hover:bg-rose-50"
													: "bg-slate-50 border-slate-100 hover:bg-slate-100/60"
										}`}
									>
										<div className="flex items-center justify-between gap-1 mb-0.5">
											<span className="text-xs font-bold text-slate-800 truncate">
												{factor.label}
											</span>
											{isBull ? (
												<TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
											) : isBear ? (
												<TrendingDown className="w-3.5 h-3.5 text-rose-700 shrink-0" />
											) : (
												<Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
											)}
										</div>
										<div className="flex items-baseline justify-between gap-1">
											<span className="text-xs font-bold text-slate-900 truncate">
												{factor.valueStr}
											</span>
											<span className="text-xs font-bold text-slate-500 shrink-0">
												Score {factor.score} ({factor.weight}%)
											</span>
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
								<section
									id={`factor-detail-${regime.id}`}
									aria-label="Factor breakdown detail"
									className="mt-3 bg-white text-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-xs border border-slate-200/90 space-y-1.5 motion-safe:animate-in fade-in slide-in-from-top-2 duration-200"
								>
									<div className="flex items-center justify-between gap-2">
										<div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center">
											<span className="text-xs font-bold text-indigo-700 break-words">
												{activeFactors[regime.id]!.label}
											</span>
											<span className="text-xs font-bold text-slate-500 break-words">
												{activeFactors[regime.id]!.valueStr} (Score:{" "}
												{activeFactors[regime.id]!.score}
												/100 | Weight: {activeFactors[regime.id]!.weight}%)
											</span>
										</div>
										<button
											type="button"
											onClick={() => clearFactor(regime.id)}
											className="text-xs font-bold text-slate-600 hover:text-slate-900 px-2 py-0.5 bg-slate-100 hover:bg-slate-200/80 rounded-md cursor-pointer shrink-0"
										>
											Close
										</button>
									</div>
									<p className="text-xs text-slate-600 font-medium leading-relaxed">
										{activeFactors[regime.id]!.note}
									</p>
								</section>
							)}
					</details>
				</div>

				{/* Context Flags */}
				{regime.contextFlags.length > 0 && (
					<div className="flex flex-wrap gap-1.5 pt-4 mt-4 border-t border-slate-100">
						{regime.contextFlags.map((flag, idx) => (
							<span
								key={idx}
								className="px-2.5 py-0.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 text-xs font-medium"
							>
								{flag}
							</span>
						))}
					</div>
				)}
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

				<div className="flex items-center gap-2">
					<span
						className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${getStateBadge(globalRegime.state)}`}
					>
						{globalRegime.state.replace("_", " ")}
					</span>
					<div className="flex items-baseline gap-1 text-xs font-bold text-slate-800 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-lg tabular-nums">
						<span>{globalRegime.score}</span>
						<span className="text-xs text-slate-500 font-bold">/100</span>
						{previous?.scores?.global != null &&
							globalRegime.score - previous.scores.global !== 0 && (
								<span
									className={
										globalRegime.score - previous.scores.global > 0
											? "text-emerald-700"
											: "text-rose-700"
									}
								>
									({globalRegime.score - previous.scores.global > 0 ? "+" : ""}
									{globalRegime.score - previous.scores.global} 1D
									{previous.scores5dAgo?.global != null
										? ` / ${globalRegime.score - previous.scores5dAgo.global > 0 ? "+" : ""}${globalRegime.score - previous.scores5dAgo.global} 5D`
										: ""}
									)
								</span>
							)}
					</div>
				</div>
			</div>

			<div className="space-y-1 pt-3">
				<h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
					{globalRegime.headline}
				</h4>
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

			<div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100 text-xs font-semibold text-slate-500">
				{globalRegime.factors.map((f) => {
					const isSelected = activeFactors.global?.key === f.key;
					return (
						<button
							key={f.key}
							type="button"
							onClick={() => toggleFactor("global", f)}
							aria-expanded={isSelected}
							aria-controls={`factor-detail-${globalRegime.id}`}
							className={`min-h-11 px-3 py-1.5 rounded-lg text-left transition-colors cursor-pointer active:scale-95 touch-manipulation ${
								isSelected
									? "bg-slate-900 text-white shadow-2xs"
									: "bg-slate-50 border border-slate-200/60 text-slate-700 hover:bg-slate-100"
							}`}
						>
							{f.label
								.replace("US High-Yield OAS Spread", "High-yield spread")
								.replace("US Dollar Index Trend (DXY)", "DXY trend")}
							:{" "}
							<strong
								className={isSelected ? "text-amber-300" : "text-slate-900"}
							>
								{f.valueStr}
							</strong>
						</button>
					);
				})}
			</div>

			{activeFactors.global &&
				globalRegime.factors.some(
					(f) => f.key === activeFactors.global?.key,
				) && (
					<section
						id={`factor-detail-${globalRegime.id}`}
						aria-label="Factor breakdown detail"
						className="mt-3 bg-white text-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-xs border border-slate-200/90 space-y-1.5"
					>
						<div className="flex items-center justify-between gap-2">
							<div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center">
								<span className="text-xs font-bold text-indigo-700 break-words">
									{activeFactors.global.label}
								</span>
								<span className="text-xs font-bold text-slate-500 break-words">
									{activeFactors.global.valueStr} (Score:{" "}
									{activeFactors.global.score}
									/100 | Weight: {activeFactors.global.weight}%)
								</span>
							</div>
							<button
								type="button"
								onClick={() => clearFactor("global")}
								className="min-h-11 text-xs font-bold text-slate-600 hover:text-slate-900 px-3 py-1 bg-slate-100 hover:bg-slate-200/80 rounded-md cursor-pointer shrink-0"
							>
								Close
							</button>
						</div>
						<p className="text-xs text-slate-600 font-medium leading-relaxed">
							{activeFactors.global.note}
						</p>
					</section>
				)}

			{globalRegime.contextFlags.length > 0 && (
				<div className="flex flex-wrap gap-1.5 pt-3 mt-3 border-t border-slate-100">
					{globalRegime.contextFlags.map((flag, idx) => (
						<span
							key={idx}
							className="px-2.5 py-0.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 text-xs font-medium"
						>
							{flag}
						</span>
					))}
				</div>
			)}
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
