"use client";

import Link from "next/link";
import {
	AlertTriangle,
	BarChart3,
	BookmarkPlus,
	Calculator,
	CheckCircle2,
	Compass,
	ExternalLink,
	Layers,
	ShieldAlert,
	Target,
	XCircle,
} from "lucide-react";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoDevelopingCandidate,
	CryptoReplayOutcome,
	CryptoResearch,
	CryptoSwingCandidate,
	CryptoTradePlan,
} from "../../types";
import { resolveCryptoAnalystVerdict } from "../../utils/crypto-verdict";
import {
	fmtCompactUsd,
	fmtSignedPct,
	fmtUsdPrice,
} from "../../utils/formatters";
import CryptoSwitcher from "./CryptoSwitcher";

const GATE_LABELS: Record<string, string> = {
	stage2Trend: "Stage-2 trend (Close > EMA21 > SMA50 > SMA200)",
	nearCycleHigh: "Within 28% of 180D high and >= 30% above 180D low",
	altBtcRelativeStrength: "ALT/BTC relative strength leader (30D >= BTC)",
	volatilityContraction: "Volatility contraction (ATR14/ATR50 <= 0.90)",
	volumeDryUp: "Base volume dry-up (10D median <= 0.98x 50D avg)",
	candleCloseStrength: "Upper-range daily close (>= 60% & >= 24H VWAP)",
	spotTakerAbsorption: "Positive spot taker buy absorption (>= 51%)",
	perpFundingHealth: "Non-crowded 8h perp funding (<= +0.045%)",
	tokenomicsFloat: "Circulating supply float health (MCap/FDV >= 35%)",
	spotLiquidityFloor: "30D median spot volume >= $10M USD",
};

interface CryptoAnalystViewProps {
	asset: CryptoAsset;
	research: CryptoResearch | null;
	replayOutcomes?: CryptoReplayOutcome[];
	candidate?: CryptoSwingCandidate | CryptoDevelopingCandidate | null;
	compassCondition?: CryptoCompassCondition | null;
	availableAssets?: CryptoAsset[];
	onSelectSymbol?: (symbol: string) => void;
	onSimulateTrade?: (asset: CryptoAsset, plan: CryptoTradePlan) => void;
}

export default function CryptoAnalystView({
	asset,
	research,
	replayOutcomes = [],
	candidate = null,
	compassCondition = null,
	availableAssets = [],
	onSelectSymbol,
	onSimulateTrade,
}: CryptoAnalystViewProps) {
	const verdict = resolveCryptoAnalystVerdict({
		asset,
		candidate,
		research,
		compassCondition,
	});

	const postureBadgeTone =
		verdict.posture === "confirmed"
			? "border-emerald-200 bg-emerald-50 text-emerald-800"
			: verdict.posture === "developing"
				? "border-blue-200 bg-blue-50 text-blue-800"
				: "border-slate-200 bg-slate-100 text-slate-700";

	const history = asset.history10d ?? [];
	const maxVol =
		history.length > 0 ? Math.max(...history.map((h) => h.volUsd), 1) : 1;
	const maxAbsDelta =
		history.length > 0
			? Math.max(...history.map((h) => Math.abs(h.netDeltaUsd)), 1)
			: 1;

	const criteriaEntries = Object.entries(research?.criteria ?? {});
	const passedGates = criteriaEntries.filter(([, v]) => v === "pass").length;

	return (
		<div className="space-y-5">
			{/* Header Card */}
			<div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-3">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0 space-y-1">
						<div className="flex items-center gap-2 flex-wrap">
							<h1 className="text-2xl font-bold text-slate-900 tracking-tight">
								{asset.symbol}
							</h1>
							<span className="text-base font-mono font-bold text-slate-800 tabular-nums">
								{fmtUsdPrice(asset.price)}
							</span>
							<span
								className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums border ${
									asset.change24hPct > 0
										? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
										: asset.change24hPct < 0
											? "bg-rose-50 text-rose-800 border-rose-200/80"
											: "bg-slate-100 text-slate-800 border-slate-200"
								}`}
							>
								{fmtSignedPct(asset.change24hPct)}
							</span>
							<span
								className={`px-2 py-0.5 rounded-lg text-xs font-semibold border ${postureBadgeTone}`}
							>
								{verdict.badgeLabel}
							</span>
							{asset.hasLeverageTrap && (
								<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border border-rose-300 bg-rose-50 text-rose-900">
									<AlertTriangle aria-hidden="true" className="size-3" />
									Perp Leverage Trap
								</span>
							)}
							{asset.hasDilutionOverhang && (
								<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900">
									<AlertTriangle aria-hidden="true" className="size-3" />
									Low Float / High FDV
								</span>
							)}
						</div>
						<p className="text-sm font-semibold text-slate-800 break-words">
							{asset.name}{" "}
							<span className="text-xs font-normal text-slate-600">
								({asset.pair} 1x Spot)
							</span>
						</p>
						<p className="text-xs text-slate-600 tabular-nums">
							{asset.category}
							{asset.marketCapUsd != null
								? `, MCap ${fmtCompactUsd(asset.marketCapUsd)}`
								: ""}
							{asset.mcapToFdvRatio != null
								? `, Float ${Math.round(asset.mcapToFdvRatio * 100)}% of FDV`
								: ""}
							, Quality {verdict.qualityScore}/100
						</p>
					</div>

					{onSimulateTrade && (
						<div className="flex flex-wrap items-center gap-2 shrink-0">
							<button
								type="button"
								onClick={() => onSimulateTrade(asset, verdict.simulatorPlan)}
								className={
									verdict.posture === "no_entry"
										? "inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
										: "inline-flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
								}
							>
								<BookmarkPlus aria-hidden="true" className="size-4" />
								<span>
									{verdict.posture === "no_entry"
										? "Simulate custom spot trade"
										: "Plan in simulator"}
								</span>
							</button>
						</div>
					)}
				</div>

				{onSelectSymbol && (
					<CryptoSwitcher
						currentSymbol={asset.symbol}
						assets={availableAssets}
						onSelectSymbol={onSelectSymbol}
					/>
				)}
			</div>

			{/* 12-Column Desktop / 1-Column Mobile Grid */}
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
				{/* Left 7 Columns: Verdict & 365D Structure */}
				<div className="lg:col-span-7 space-y-5">
					{/* Chapter 1: Swing Verdict & Action Plan */}
					<section
						aria-label="Crypto swing verdict and action plan"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
									<Compass aria-hidden="true" className="size-4" />
								</div>
								<div>
									<h2 className="text-sm font-bold text-slate-900">
										1x Spot swing verdict and action plan
									</h2>
									<p className="text-xs text-slate-600">{verdict.headline}</p>
								</div>
							</div>
							{verdict.netRr != null && (
								<span className="text-xs font-mono font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg tabular-nums">
									Net {verdict.netRr.toFixed(2)}R
								</span>
							)}
						</div>

						{compassCondition && (
							<div
								className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
									compassCondition.isTradingLocked
										? "border-rose-200 bg-rose-50 text-rose-800"
										: compassCondition.state === "risk_on"
											? "border-emerald-200 bg-emerald-50 text-emerald-800"
											: "border-amber-200 bg-amber-50 text-amber-900"
								}`}
							>
								<span className="font-semibold">
									Compass Crypto {compassCondition.stateLabel} (
									{compassCondition.score}/100)
								</span>
								<span className="font-medium tabular-nums">
									{compassCondition.isTradingLocked
										? "0% new swing risk (capital preservation)"
										: `${compassCondition.riskPerTradePct.toFixed(2)}% max risk per trade`}
									{compassCondition.btcDominancePct != null
										? ` | BTC.D ${compassCondition.btcDominancePct.toFixed(1)}%`
										: ""}
								</span>
							</div>
						)}

						{verdict.posture === "no_entry" ? (
							<div className="space-y-3">
								<div className="rounded-xl border border-slate-200 border-l-4 border-l-amber-600 bg-white p-3.5 text-sm text-slate-800 space-y-1">
									<p className="font-semibold text-slate-900">
										{verdict.badgeLabel}
									</p>
									<p className="text-xs text-slate-700 leading-relaxed">
										{verdict.reason}
									</p>
								</div>
								<dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
									<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
										<dt className="text-slate-600">20D pivot</dt>
										<dd className="font-mono font-semibold text-slate-900 mt-0.5">
											{fmtUsdPrice(verdict.referenceLevels.pivot)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
										<dt className="text-slate-600">HTF support</dt>
										<dd className="font-mono font-semibold text-slate-900 mt-0.5">
											{fmtUsdPrice(verdict.referenceLevels.supportFloor)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
										<dt className="text-slate-600">24H VWAP</dt>
										<dd className="font-mono font-semibold text-slate-900 mt-0.5">
											{fmtUsdPrice(verdict.referenceLevels.vwap24h)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
										<dt className="text-slate-600">Daily ATR(14)</dt>
										<dd className="font-mono font-semibold text-slate-900 mt-0.5">
											{fmtUsdPrice(verdict.referenceLevels.atr14)}
										</dd>
									</div>
								</dl>
							</div>
						) : (
							<div className="space-y-3">
								<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
									<div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
										<span className="text-xs font-semibold text-slate-600 block">
											{verdict.entryLabel}
										</span>
										<span className="text-sm font-bold font-mono text-slate-900 mt-1 block tabular-nums">
											{verdict.entryLow === verdict.entryHigh
												? fmtUsdPrice(verdict.entryHigh)
												: `${fmtUsdPrice(verdict.entryLow)} - ${fmtUsdPrice(verdict.entryHigh)}`}
										</span>
										<span className="text-xs text-slate-600 mt-0.5 block tabular-nums">
											Spot {fmtUsdPrice(asset.price)}
										</span>
									</div>

									<div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200/70">
										<div className="flex items-center gap-1 text-xs font-semibold text-rose-800">
											<ShieldAlert aria-hidden="true" className="size-3.5" />
											<span>ATR invalidation stop</span>
										</div>
										<span className="text-sm font-bold font-mono text-rose-900 mt-1 block tabular-nums">
											{fmtUsdPrice(verdict.stopPrice)}
										</span>
										<span className="text-xs font-semibold text-rose-700 mt-0.5 block tabular-nums">
											{verdict.stopPct != null
												? `-${verdict.stopPct.toFixed(2)}% spot risk`
												: ""}
										</span>
									</div>

									<div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
										<div className="flex items-center gap-1 text-xs font-semibold text-emerald-800">
											<Target aria-hidden="true" className="size-3.5" />
											<span>
												{verdict.isBlueSky
													? "Target (3.5x ATR Blue-sky)"
													: "Structural target"}
											</span>
										</div>
										<span className="text-sm font-bold font-mono text-emerald-900 mt-1 block tabular-nums">
											{fmtUsdPrice(verdict.targetPrice)}
										</span>
										<span className="text-xs font-semibold text-emerald-700 mt-0.5 block tabular-nums">
											{verdict.targetPct != null
												? `+${verdict.targetPct.toFixed(1)}% (0.30% fee deducted)`
												: ""}
										</span>
									</div>
								</div>

								<p className="text-xs text-slate-700 leading-relaxed">
									{verdict.reason}
								</p>
							</div>
						)}

						{/* 5-Pillar Score Breakdown */}
						<div className="pt-3 border-t border-slate-100 space-y-2">
							<div className="flex items-center justify-between text-xs font-semibold text-slate-800">
								<span>5-Pillar composite score</span>
								<span className="font-mono tabular-nums">
									{verdict.pillars.total} / 100
								</span>
							</div>
							<div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
									<span className="text-slate-600 block">Trend &amp; RS</span>
									<span className="font-mono font-bold text-slate-900">
										{verdict.pillars.trendAndRs}/30
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
									<span className="text-slate-600 block">Structure</span>
									<span className="font-mono font-bold text-slate-900">
										{verdict.pillars.structureAndClose}/25
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
									<span className="text-slate-600 block">Spot CVD</span>
									<span className="font-mono font-bold text-slate-900">
										{verdict.pillars.spotFlowAndRvol}/20
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
									<span className="text-slate-600 block">Perp Filter</span>
									<span className="font-mono font-bold text-slate-900">
										{verdict.pillars.perpPositioning}/15
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2 col-span-2 sm:col-span-1">
									<span className="text-slate-600 block">Float &amp; Liq</span>
									<span className="font-mono font-bold text-slate-900">
										{verdict.pillars.tokenomicsAndLiquidity}/10
									</span>
								</div>
							</div>
						</div>

						{verdict.warnings.length > 0 && (
							<div className="flex flex-wrap gap-1.5 pt-1">
								{verdict.warnings.map((w) => (
									<span
										key={w}
										className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900"
									>
										{w}
									</span>
								))}
							</div>
						)}
					</section>

					{/* Chapter 2: 365D Structure, ALT/BTC RS & 10-Gate Checklist */}
					<section
						aria-label="365-day structure and institutional checklist"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
									<Layers aria-hidden="true" className="size-4" />
								</div>
								<div>
									<h2 className="text-sm font-bold text-slate-900">
										365-session structure, ALT/BTC RS, and replay
									</h2>
									<p className="text-xs text-slate-600">
										{research
											? `${research.sessions} UTC daily bars analyzed`
											: "Daily moving averages and contraction gates"}
									</p>
								</div>
							</div>
							{criteriaEntries.length > 0 && (
								<span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
									{passedGates}/{criteriaEntries.length} gates passed
								</span>
							)}
						</div>

						{research && (
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
									<span className="text-slate-600 block">EMA(21)</span>
									<span className="font-mono font-bold text-slate-900 mt-0.5 block">
										{fmtUsdPrice(research.ema21)}
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
									<span className="text-slate-600 block">SMA(50)</span>
									<span className="font-mono font-bold text-slate-900 mt-0.5 block">
										{fmtUsdPrice(research.sma50)}
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
									<span className="text-slate-600 block">SMA(200)</span>
									<span className="font-mono font-bold text-slate-900 mt-0.5 block">
										{fmtUsdPrice(research.sma200)}
									</span>
								</div>
								<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
									<span className="text-slate-600 block">30D RS vs BTC</span>
									<span
										className={`font-mono font-bold mt-0.5 block ${
											(research.rsVsBtc30dPct ?? 0) >= 0
												? "text-emerald-700"
												: "text-rose-700"
										}`}
									>
										{asset.symbol === "BTC"
											? "Benchmark"
											: fmtSignedPct(research.rsVsBtc30dPct)}
									</span>
								</div>
							</div>
						)}

						{research && research.contractions.length > 0 && (
							<div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
								<span className="font-semibold text-slate-700">
									45D base contraction waves
								</span>
								<span className="font-mono font-semibold text-slate-900">
									{research.contractions.map((c) => `${c}%`).join(" -> ")}
									{research.atrContractionRatio != null
										? ` (ATR14/50: ${research.atrContractionRatio}x)`
										: ""}
								</span>
							</div>
						)}

						{criteriaEntries.length > 0 && (
							<ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
								{criteriaEntries.map(([key, status]) => (
									<li
										key={key}
										className="flex items-start gap-2 rounded-xl border border-slate-200/70 bg-white px-3 py-2"
									>
										{status === "pass" ? (
											<CheckCircle2
												aria-hidden="true"
												className="size-4 text-emerald-600 shrink-0 mt-0.5"
											/>
										) : (
											<XCircle
												aria-hidden="true"
												className={`size-4 shrink-0 mt-0.5 ${
													status === "fail" ? "text-rose-500" : "text-slate-400"
												}`}
											/>
										)}
										<span className="text-slate-800 leading-snug">
											{GATE_LABELS[key] ?? key}
										</span>
									</li>
								))}
							</ul>
						)}

						{replayOutcomes.length > 0 && (
							<div className="pt-3 border-t border-slate-100 space-y-2">
								<h3 className="text-xs font-bold text-slate-800">
									Recent 30D historical signal outcomes ({asset.symbol})
								</h3>
								<div className="space-y-1.5">
									{replayOutcomes.slice(-4).map((out) => (
										<div
											key={`${out.entrySession}-${out.playbook}`}
											className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs tabular-nums"
										>
											<span className="font-medium text-slate-700">
												{out.entrySession} (
												{out.playbook === "vcp_breakout"
													? "VCP Breakout"
													: "Support Reclaim"}
												)
											</span>
											<span
												className={`font-mono font-bold ${
													out.netR > 0 ? "text-emerald-700" : "text-rose-700"
												}`}
											>
												{out.netR > 0 ? "+" : ""}
												{out.netR}R ({out.exitOutcome})
											</span>
										</div>
									))}
								</div>
							</div>
						)}
					</section>
				</div>

				{/* Right 5 Columns: 10D Spot CVD / Perp Microstructure & Verification */}
				<div className="lg:col-span-5 space-y-5">
					{/* Chapter 3: 10-Session Spot Taker CVD & Perp Positioning */}
					<section
						aria-label="10-session spot taker CVD and perpetual microstructure"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="flex items-center gap-2.5">
								<div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
									<BarChart3 aria-hidden="true" className="size-4" />
								</div>
								<div>
									<h2 className="text-sm font-bold text-slate-900">
										Spot taker CVD and perp positioning
									</h2>
									<p className="text-xs text-slate-600">
										10D spot absorption vs perpetual funding crowd
									</p>
								</div>
							</div>
							{asset.rvol30d != null && (
								<span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-mono tabular-nums">
									RVOL {asset.rvol30d.toFixed(2)}x
								</span>
							)}
						</div>

						{history.length > 0 && (
							<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
								<div className="space-y-2">
									<div className="flex items-center justify-between text-xs font-semibold text-slate-700">
										<span>10D spot net taker delta</span>
										{asset.spotNetDelta5dUsd != null && (
											<span
												className={
													asset.spotNetDelta5dUsd >= 0
														? "text-emerald-700 font-bold tabular-nums"
														: "text-rose-700 font-bold tabular-nums"
												}
											>
												5D {fmtCompactUsd(asset.spotNetDelta5dUsd, true)}
											</span>
										)}
									</div>
									<div
										role="img"
										aria-label="10-day zero-centered spot net taker delta"
										className="relative flex items-center gap-1 h-16 bg-slate-50 rounded-xl px-2 py-1.5 border border-slate-200/70"
									>
										<div
											aria-hidden="true"
											className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-slate-300"
										/>
										{history.map((sess) => {
											const pct =
												sess.netDeltaUsd === 0
													? 0
													: Math.max(
															14,
															Math.round(
																(Math.abs(sess.netDeltaUsd) / maxAbsDelta) *
																	100,
															),
														);
											const isPos = sess.netDeltaUsd > 0;
											const isNeg = sess.netDeltaUsd < 0;
											return (
												<div
													key={sess.d}
													className="relative z-10 flex-1 h-full flex flex-col"
													title={`${sess.d}: ${fmtCompactUsd(sess.netDeltaUsd, true)} (${sess.takerBuyPct}% buy)`}
												>
													<div className="h-1/2 flex items-end">
														{isPos && (
															<div
																style={{ height: `${pct}%` }}
																className="w-full rounded-t-xs bg-emerald-500"
															/>
														)}
													</div>
													<div className="h-1/2 flex items-start">
														{isNeg && (
															<div
																style={{ height: `${pct}%` }}
																className="w-full rounded-b-xs bg-rose-500"
															/>
														)}
													</div>
												</div>
											);
										})}
									</div>
								</div>

								<div className="space-y-2">
									<div className="flex items-center justify-between text-xs font-semibold text-slate-700">
										<span>10D daily spot turnover</span>
										<span className="font-mono text-slate-700 tabular-nums">
											24H {fmtCompactUsd(asset.quoteVolume24hUsd)}
										</span>
									</div>
									<div className="flex items-end gap-1 h-16 bg-slate-50 rounded-xl p-2 border border-slate-200/70">
										{history.map((sess) => {
											const heightPct = Math.max(
												14,
												Math.round((sess.volUsd / maxVol) * 100),
											);
											return (
												<div
													key={sess.d}
													className="flex-1 h-full flex flex-col justify-end items-center"
													title={`${sess.d}: ${fmtCompactUsd(sess.volUsd)} | Close ${fmtUsdPrice(sess.c)}`}
												>
													<div
														style={{ height: `${heightPct}%` }}
														className="w-full rounded-xs bg-slate-700"
													/>
												</div>
											);
										})}
									</div>
								</div>
								<p className="sm:col-span-2 lg:col-span-1 text-xs text-slate-600 tabular-nums font-mono">
									Sessions: {history[0].d} to {history[history.length - 1].d}
								</p>
							</div>
						)}

						{/* L1 Orderbook Imbalance */}
						<div className="space-y-1.5 pt-2 border-t border-slate-100">
							<div className="flex flex-wrap justify-between gap-2 text-xs font-semibold tabular-nums">
								<span className="text-emerald-800">
									Best bid {fmtUsdPrice(asset.bidPrice)} (
									{asset.bidAskImbalancePct}%)
								</span>
								<span className="text-rose-800">
									Best ask {fmtUsdPrice(asset.askPrice)} (
									{100 - asset.bidAskImbalancePct}%)
								</span>
							</div>
							<div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
								<div
									style={{ width: `${asset.bidAskImbalancePct}%` }}
									className="bg-emerald-500 h-full"
								/>
								<div
									style={{ width: `${100 - asset.bidAskImbalancePct}%` }}
									className="bg-rose-500 h-full"
								/>
							</div>
						</div>

						{/* Telemetry Ledger */}
						<dl className="divide-y divide-slate-100 text-xs tabular-nums">
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">24H VWAP positioning</dt>
								<dd className="font-mono font-semibold text-slate-900 text-right">
									{fmtUsdPrice(asset.vwap24h)} (
									{fmtSignedPct(asset.closeToVwapPct)})
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">24H spot taker buy share</dt>
								<dd
									className={`font-mono font-semibold text-right ${
										(asset.spotTakerBuy24hPct ?? 50) >= 51.5
											? "text-emerald-700"
											: (asset.spotTakerBuy24hPct ?? 50) < 49
												? "text-rose-700"
												: "text-slate-900"
									}`}
								>
									{asset.spotTakerBuy24hPct != null
										? `${asset.spotTakerBuy24hPct.toFixed(1)}%`
										: "Unavailable"}
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">Perpetual 8h funding rate</dt>
								<dd
									className={`font-mono font-semibold text-right ${
										(asset.fundingRate8hPct ?? 0) > 0.04
											? "text-rose-700"
											: (asset.fundingRate8hPct ?? 0) <= 0
												? "text-emerald-700"
												: "text-slate-900"
									}`}
								>
									{asset.fundingRate8hPct != null
										? `${asset.fundingRate8hPct > 0 ? "+" : ""}${asset.fundingRate8hPct.toFixed(4)}%`
										: "Spot only"}
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">Perpetual open interest</dt>
								<dd className="font-mono font-semibold text-slate-900 text-right">
									{fmtCompactUsd(asset.openInterestUsd)}
									{asset.perpProvider ? ` (${asset.perpProvider})` : ""}
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">Mark-Oracle basis</dt>
								<dd className="font-mono font-semibold text-slate-900 text-right">
									{asset.markOracleBasisPct != null
										? fmtSignedPct(asset.markOracleBasisPct, 3)
										: "Unavailable"}
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">MCap / FDV float ratio</dt>
								<dd
									className={`font-mono font-semibold text-right ${
										asset.hasDilutionOverhang
											? "text-amber-700"
											: "text-slate-900"
									}`}
								>
									{asset.mcapToFdvRatio != null
										? `${Math.round(asset.mcapToFdvRatio * 100)}% (${fmtCompactUsd(asset.marketCapUsd)} / ${fmtCompactUsd(asset.fdvUsd)})`
										: "Unavailable"}
								</dd>
							</div>
							<div className="flex justify-between items-center gap-3 py-2">
								<dt className="text-slate-600">
									24H trade count &amp; avg ticket
								</dt>
								<dd className="font-mono font-semibold text-slate-900 text-right">
									{asset.tradesCount24h.toLocaleString("en-US")} tx (
									{fmtCompactUsd(asset.avgTradeUsd24h)}/tx)
								</dd>
							</div>
						</dl>
					</section>

					{/* Chapter 4: Verification & Sizing Links */}
					<section
						aria-label="External verification and sizing tools"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3"
					>
						<h2 className="text-sm font-bold text-slate-900">
							Verify chart, sizing, and derivatives
						</h2>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
							<Link
								href="/utils/stock-crypto-calculator"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>Position &amp; DCA Sizer</span>
								<Calculator
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</Link>
							<a
								href={`https://www.tradingview.com/chart/?symbol=BINANCE%3A${encodeURIComponent(asset.pair)}`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>TradingView BINANCE:{asset.pair}</span>
								<ExternalLink
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</a>
							<a
								href={`https://www.coinglass.com/currencies/${encodeURIComponent(asset.symbol)}`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>Coinglass {asset.symbol} OI &amp; Liquidations</span>
								<ExternalLink
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</a>
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}
