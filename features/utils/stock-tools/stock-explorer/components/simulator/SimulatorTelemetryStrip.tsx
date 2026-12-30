"use client";

import { Wallet, TrendingUp, Target, Activity } from "lucide-react";
import type { SimulatorPortfolioSummary } from "../../types";
import type { IdxPortfolioGuardrailResult } from "../../utils/paper-risk";
import { fmtIDRPrice, fmtSignedPct } from "../../stockpicks";

interface SimulatorTelemetryStripProps {
	summary: SimulatorPortfolioSummary;
	guardrails?: IdxPortfolioGuardrailResult | null;
}

export default function SimulatorTelemetryStrip({
	summary,
	guardrails,
}: SimulatorTelemetryStripProps) {
	const isProfit = summary.totalUnrealizedPlNominal >= 0;
	const hasNet =
		summary.activePicks > 0 && summary.totalNetUnrealizedPlNominal != null;

	return (
		<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
			{/* 1. Total Simulated Capital */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
				{/* Tier 1: Icon Left + Badge Right */}
				<div className="flex items-center justify-between mb-2">
					<div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100/80 text-indigo-600 flex items-center justify-center shrink-0">
						<Wallet className="w-4 h-4" />
					</div>
					<span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200/70 text-slate-700 tabular-nums">
						{summary.activePicks} Active
					</span>
				</div>
				{/* Tier 2: Category Label */}
				<span className="text-xs font-bold text-slate-600 block truncate">
					Simulated Outlay
				</span>
				{/* Tier 3: Primary Metric */}
				<div className="text-sm sm:text-xl lg:text-2xl font-bold text-slate-900 tracking-tight tabular-nums truncate mt-1">
					{fmtIDRPrice(summary.totalSimulatedCapital)}
				</div>
				{/* Tier 4: Context Sublabel */}
				<span className="text-xs text-slate-600 font-medium truncate mt-1 tabular-nums">
					Core {summary.coreAllocationPct ?? 0}% (max 45%) | Swing{" "}
					{summary.swingAllocationPct ?? 0}% (max 15%)
				</span>
			</div>

			{/* 2. Net Unrealized P/L */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
				{/* Tier 1: Icon Left + Badge Right */}
				<div className="flex items-center justify-between mb-2">
					<div
						className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
							isProfit
								? "bg-emerald-50 border-emerald-200/80 text-emerald-700"
								: "bg-rose-50 border-rose-200/80 text-rose-700"
						}`}
					>
						<TrendingUp className="w-4 h-4" />
					</div>
					<span
						className={`text-xs font-bold px-2 py-0.5 rounded-lg border tabular-nums ${
							isProfit
								? "bg-emerald-50 text-emerald-800 border-emerald-200"
								: "bg-rose-50 text-rose-800 border-rose-200"
						}`}
					>
						{fmtSignedPct(summary.totalUnrealizedPlPct)}
					</span>
				</div>
				{/* Tier 2: Category Label */}
				<span className="text-xs font-bold text-slate-600 block truncate">
					Gross Paper P/L
				</span>
				{/* Tier 3: Primary Metric */}
				<div
					className={`text-sm sm:text-xl lg:text-2xl font-bold tracking-tight tabular-nums truncate mt-1 ${
						isProfit ? "text-emerald-700" : "text-rose-700"
					}`}
				>
					{isProfit ? "+" : ""}
					{fmtIDRPrice(summary.totalUnrealizedPlNominal)}
				</div>
				{/* Tier 4: Context Sublabel */}
				<span className="text-xs text-slate-600 font-medium truncate mt-1 tabular-nums">
					{hasNet
						? `Net BEI: ${(summary.totalNetUnrealizedPlNominal ?? 0) >= 0 ? "+" : ""}${fmtIDRPrice(summary.totalNetUnrealizedPlNominal ?? 0)} (${fmtSignedPct(summary.totalNetUnrealizedPlPct ?? 0)})`
						: `${summary.winningPicks} up, ${summary.losingPicks} down`}
				</span>
			</div>

			{/* 3. Win Rate & Accuracy */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
				{/* Tier 1: Icon Left + Badge Right */}
				<div className="flex items-center justify-between mb-2">
					<div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-700 flex items-center justify-center shrink-0">
						<Target className="w-4 h-4" />
					</div>
					<span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200/70 text-slate-700">
						Accuracy
					</span>
				</div>
				{/* Tier 2: Category Label */}
				<span className="text-xs font-bold text-slate-600 block truncate">
					Stockpick Win Rate
				</span>
				{/* Tier 3: Primary Metric */}
				<div className="text-sm sm:text-xl lg:text-2xl font-bold text-slate-900 tracking-tight tabular-nums truncate mt-1">
					{summary.winRatePct}%
				</div>
				{/* Tier 4: Context Sublabel */}
				<span className="text-xs text-slate-600 font-medium truncate mt-1 tabular-nums">
					{summary.winningPicks} of {summary.activePicks} picks in profit
				</span>
			</div>

			{/* 4. Best Performer vs Portfolio Heat */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
				{/* Tier 1: Icon Left + Badge Right */}
				<div className="flex items-center justify-between mb-2">
					<div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-700 flex items-center justify-center shrink-0">
						<Activity className="w-4 h-4" />
					</div>
					<span
						className={`text-xs font-bold px-2 py-0.5 rounded-lg border tabular-nums ${
							guardrails?.heatExceeded ||
							guardrails?.sectorExceeded ||
							guardrails?.drawdown.tier !== "normal"
								? "bg-amber-50 border-amber-200 text-amber-800"
								: "bg-indigo-50 border-indigo-200 text-indigo-800"
						}`}
					>
						{guardrails
							? `Heat ${guardrails.openHeatPct}%/${guardrails.maxHeatPct}%`
							: "Telemetry"}
					</span>
				</div>
				{/* Tier 2: Category Label */}
				<span className="text-xs font-bold text-slate-600 block truncate">
					Best vs Risk Guardrails
				</span>
				{/* Tier 3: Primary Metric */}
				<div className="text-sm sm:text-base lg:text-lg font-bold text-slate-900 tracking-tight tabular-nums truncate mt-1 flex items-center gap-2">
					{summary.bestPerformer ? (
						<span className="text-emerald-700">
							{summary.bestPerformer.stockCode} (
							{fmtSignedPct(summary.bestPerformer.plPct)})
						</span>
					) : (
						<span className="text-slate-500">---</span>
					)}
				</div>
				{/* Tier 4: Context Sublabel */}
				<span className="text-xs text-slate-600 font-medium truncate mt-1 tabular-nums">
					{guardrails?.peakSectorName
						? `${guardrails.peakSectorName}: ${guardrails.sectorExposurePct}% (max ${guardrails.maxSectorPct}%)`
						: summary.worstPerformer && summary.worstPerformer.plPct < 0
							? `Lowest: ${summary.worstPerformer.stockCode} (${fmtSignedPct(summary.worstPerformer.plPct)})`
							: "All active positions profitable"}
				</span>
			</div>
		</div>
	);
}
