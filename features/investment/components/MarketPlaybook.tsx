"use client";

import {
	CheckCircle2,
	XCircle,
	ShieldAlert,
	Target,
	Layers,
	ArrowUpRight,
} from "lucide-react";
import type { MarketPlaybookScript } from "../data/playbooks";
import { getStateBadge, getStateShortLabel } from "../lib/engine/states";

import Link from "next/link";

export default function MarketPlaybook({
	playbooks,
}: {
	playbooks: {
		ihsg: MarketPlaybookScript;
		crypto: MarketPlaybookScript;
	};
}) {
	const renderScriptCard = (script: MarketPlaybookScript) => {
		const isIhsg = script.market === "IHSG";
		const sizingMandate = script.mandate;
		const isCircuitBreakerActive = sizingMandate?.isTradingLocked ?? true;

		return (
			<div
				key={script.market}
				className="@container min-w-0 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-7 flex flex-col justify-between space-y-5"
			>
				<div className="space-y-4">
					{/* Header */}
					<div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
						<div className="min-w-0">
							<h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
								{script.market} plan
							</h3>
							<p className="text-xs text-slate-500 font-medium mt-0.5">
								{isIhsg ? "Indonesian Equities" : "Digital Assets"}
							</p>
						</div>

						<span
							className={`px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 ${getStateBadge(
								script.state,
							)}`}
						>
							{getStateShortLabel(script.state)}
						</span>
					</div>

					{/* Trading stance */}
					<div className="border-y border-slate-100 py-2.5 flex flex-col @[24rem]:flex-row @[24rem]:items-center justify-between gap-1.5">
						<span className="text-xs font-medium text-slate-500 shrink-0">
							Trading stance
						</span>
						<span className="text-xs font-semibold text-slate-900 @[24rem]:text-right">
							{script.posture}
						</span>
					</div>

					{/* Headline description */}
					<p className="text-xs sm:text-sm font-semibold text-slate-700 leading-relaxed">
						{script.headline}
					</p>

					{script.volatilityNotice && (
						<div className="px-3.5 py-2.5 rounded-xl bg-amber-50/45 border border-amber-200/80">
							<p className="text-xs font-semibold text-amber-900 leading-relaxed">
								{script.volatilityNotice}
							</p>
						</div>
					)}

					{script.keyLevels && script.keyLevels.length > 0 && (
						<dl className="grid grid-cols-2 @[28rem]:grid-cols-3 gap-2">
							{script.keyLevels.map((lvl) => {
								const valueTone =
									lvl.tone === "positive"
										? "text-emerald-700"
										: lvl.tone === "caution"
											? "text-amber-800"
											: lvl.tone === "negative"
												? "text-rose-700"
												: "text-slate-900";
								return (
									<div
										key={lvl.label}
										className="min-w-0 rounded-xl bg-slate-50/80 px-3 py-2.5 space-y-0.5"
									>
										<dt className="text-xs font-medium text-slate-500 break-words">
											{lvl.label}
										</dt>
										<dd
											className={`text-sm font-bold tabular-nums break-words ${valueTone}`}
										>
											{lvl.value}
										</dd>
									</div>
								);
							})}
						</dl>
					)}

					{/* Dos & Avoids Grid */}
					<div
						className={`grid ${isCircuitBreakerActive ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"} gap-3 pt-2`}
					>
						{isCircuitBreakerActive ? (
							<div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50/45 border border-rose-200/80 flex items-start gap-2.5 text-left">
								<ShieldAlert
									aria-hidden="true"
									className="w-4 h-4 text-rose-700 shrink-0 mt-0.5"
								/>
								<div className="min-w-0">
									<p className="text-sm font-semibold text-rose-950">
										New swing entries paused
									</p>
									<p className="text-xs font-medium text-rose-800 mt-0.5 leading-relaxed">
										{script.entryReason ??
											"Exits and risk reduction remain available."}
									</p>
								</div>
							</div>
						) : (
							<div className="p-3.5 rounded-2xl bg-emerald-50/35 border border-emerald-200/80 space-y-2">
								<span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
									<CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
									Actions
								</span>
								<ul className="space-y-1.5 text-xs font-medium text-slate-700 leading-relaxed">
									{script.dos.map((item, idx) => (
										<li key={idx} className="leading-snug">
											{item}
										</li>
									))}
								</ul>
							</div>
						)}

						<div className="p-3.5 rounded-2xl bg-rose-50/35 border border-rose-200/80 space-y-2">
							<span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
								<XCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
								Avoid
							</span>
							<ul className="space-y-1.5 text-xs font-medium text-slate-700 leading-relaxed">
								{script.avoids.map((item, idx) => (
									<li key={idx} className="leading-snug">
										{item}
									</li>
								))}
							</ul>
						</div>
					</div>

					{/* Tranche Accumulation Plan (if in defensive or stress) */}
					{script.tranchePlan && (
						<div className="pt-3 border-t border-slate-100 space-y-2">
							<span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
								<Layers
									aria-hidden="true"
									className="w-3.5 h-3.5 text-slate-500"
								/>
								Tranche plan
							</span>
							<ul className="divide-y divide-slate-100 text-xs tabular-nums">
								{script.tranchePlan
									.split(/\s*\|\s*/)
									.map((raw) => raw.trim().replace(/\.$/, ""))
									.filter(Boolean)
									.map((step) => {
										const colonIdx = step.indexOf(":");
										const label =
											colonIdx > -1 ? step.slice(0, colonIdx).trim() : null;
										const detail =
											colonIdx > -1 ? step.slice(colonIdx + 1).trim() : step;
										return (
											<li
												key={step}
												className="py-2 first:pt-0.5 last:pb-0 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
											>
												{label && (
													<span className="font-semibold text-slate-900">
														{label}
													</span>
												)}
												<span className="font-medium text-slate-600">
													{detail}
												</span>
											</li>
										);
									})}
							</ul>
						</div>
					)}

					{/* Unified Sizing & Invalidation */}
					<div className="space-y-3 pt-3 border-t border-slate-100">
						<div className="space-y-2">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
									<Target
										aria-hidden="true"
										className="w-3.5 h-3.5 text-slate-500 shrink-0"
									/>
									Position size
								</span>
								{sizingMandate && (
									<Link
										href="/utils/stock-crypto-calculator"
										className="inline-flex min-h-11 items-center text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 shrink-0 cursor-pointer"
									>
										Position calculator
									</Link>
								)}
							</div>
							{sizingMandate && (
								<dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-xs tabular-nums">
									<div className="flex items-baseline gap-1.5">
										<dt className="font-medium text-slate-500">Risk</dt>
										<dd className="font-semibold text-slate-900">
											{sizingMandate.effectiveRiskPerTradePct ??
												sizingMandate.maxRiskPerTradePct}
											% of trading bucket
										</dd>
									</div>
									<div className="flex items-baseline gap-1.5">
										<dt className="font-medium text-slate-500">Cap</dt>
										<dd className="font-semibold text-slate-900">
											{sizingMandate.postedExposureTargetPct ??
												sizingMandate.maxPortfolioExposurePct}
											%{sizingMandate.eventRiskHaircut ? " (event cap)" : ""}
										</dd>
									</div>
									{sizingMandate.maxConcurrentPositions != null && (
										<div className="flex items-baseline gap-1.5">
											<dt className="font-medium text-slate-500">Max open</dt>
											<dd className="font-semibold text-slate-900">
												{sizingMandate.maxConcurrentPositions}
											</dd>
										</div>
									)}
								</dl>
							)}
							<p className="text-xs font-medium text-slate-600 leading-relaxed">
								{script.sizing}
							</p>
							{script.safeCarryNote && (
								<p className="text-xs font-medium text-emerald-800 leading-relaxed">
									{script.safeCarryNote}
								</p>
							)}
						</div>

						{script.stopEvolution && script.stopEvolution.length > 0 && (
							<div className="pt-2 border-t border-slate-100 space-y-2">
								<span className="text-xs font-semibold text-slate-700 block">
									Stop progression
								</span>
								<dl className="divide-y divide-slate-100 text-xs">
									{script.stopEvolution.map((step) => (
										<div
											key={step.phase}
											className="py-1.5 first:pt-0 last:pb-0 flex flex-col @[24rem]:flex-row @[24rem]:items-baseline gap-x-3 gap-y-0.5"
										>
											<dt className="font-semibold text-slate-900 shrink-0">
												{step.phase}
											</dt>
											<dd className="font-medium text-slate-600 leading-relaxed">
												{step.rule}
											</dd>
										</div>
									))}
								</dl>
							</div>
						)}

						<div className="flex items-start gap-2.5 bg-amber-50/45 p-3.5 rounded-2xl border border-amber-200/80">
							<ShieldAlert className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
							<div>
								<span className="text-xs font-bold text-amber-800 block">
									Reassess when
								</span>
								<span className="text-xs font-semibold text-slate-800 leading-snug">
									{script.invalidation}
								</span>
							</div>
						</div>
					</div>
				</div>

				{/* Focus Sectors & Scanner Deep-Link */}
				<div className="pt-3 border-t border-slate-100 flex flex-col gap-3">
					<div className="space-y-2">
						<div>
							<span className="text-xs font-semibold text-slate-800 block">
								Where to look
							</span>
							<p className="text-xs text-slate-500">
								Assets and leaders that fit this{" "}
								{getStateShortLabel(script.state).toLowerCase()} stance.
							</p>
						</div>
						<ul className="space-y-1.5 text-xs tabular-nums">
							{script.focusSectors.map((sector, idx) => {
								const colonIdx = sector.indexOf(":");
								const hasLabel = colonIdx > -1;
								const label = hasLabel ? sector.slice(0, colonIdx).trim() : "";
								const detail = hasLabel
									? sector.slice(colonIdx + 1).trim()
									: sector;
								return (
									<li key={idx} className="leading-relaxed">
										{hasLabel ? (
											<>
												<span className="font-semibold text-slate-800">
													{label}:
												</span>{" "}
												<span className="font-medium text-slate-600">
													{detail}
												</span>
											</>
										) : (
											<span className="font-medium text-slate-700">
												{detail}
											</span>
										)}
									</li>
								);
							})}
						</ul>
					</div>
					<Link
						href={isIhsg ? "/utils/stock-explorer" : "/utils/crypto-explorer"}
						className="inline-flex min-h-11 self-start items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 !no-underline transition-colors"
					>
						<span>
							{isIhsg ? "Explore IDX setups" : "Explore crypto setups"}
						</span>
						<ArrowUpRight aria-hidden="true" className="size-3.5" />
					</Link>
				</div>
			</div>
		);
	};

	return (
		<div className="space-y-4">
			{/* Playbook Header */}
			<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
				<div>
					<h2 className="text-xl font-bold text-slate-900 tracking-tight">
						Trade plans
					</h2>
					<p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
						Actions, position size and conditions to reassess.
					</p>
				</div>
				<Link
					href="/utils/rebuild-rulebook"
					className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-slate-800 text-xs font-semibold shadow-2xs transition-colors shrink-0 self-start sm:self-auto group !no-underline"
				>
					<span>Open Rulebook</span>
					<ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
				</Link>
			</div>

			{/* IHSG & Crypto Playbook Cards */}
			<div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
				{renderScriptCard(playbooks.ihsg)}
				{renderScriptCard(playbooks.crypto)}
			</div>
		</div>
	);
}
