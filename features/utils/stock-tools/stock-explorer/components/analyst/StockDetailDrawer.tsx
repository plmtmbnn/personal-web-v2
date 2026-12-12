"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Link from "next/link";
import {
	X,
	ExternalLink,
	BookmarkPlus,
	Target,
	ShieldAlert,
	BarChart3,
	Compass,
	Activity,
	AlertTriangle,
} from "lucide-react";
import type { CompassBridgeSummary, ProcessedStock } from "../../types";
import {
	resolveAnalystVerdict,
	type AnalystVerdict,
} from "../../utils/analyst-verdict";
import type {
	DevelopingCandidate,
	SwingCandidate,
	SwingCompassCondition,
} from "../../utils/idx-research";
import {
	fmtLots,
	fmtIDRNet,
	fmtIDRValue,
	getIdxAutoRejectionLimits,
} from "../../utils";
import { useScreener } from "../../context/ScreenerContext";
import {
	ResearchEvidence,
	type ResearchEvidenceResponse,
} from "./ResearchEvidence";

const researchSessionCache = new Map<string, ResearchEvidenceResponse>();

const fmtRupiah = (value: number) =>
	`Rp ${Math.round(value).toLocaleString("id-ID")}`;

function formatCompassContext(
	compassCondition?: SwingCompassCondition | null,
	compassBridge?: CompassBridgeSummary | null,
) {
	if (compassCondition) {
		return {
			label: `IHSG ${compassCondition.state.replace(/_/g, " ")}`,
			detail: compassCondition.isTradingLocked
				? "0% new swing risk (capital preservation)"
				: `${compassCondition.riskPerTradePct.toLocaleString("en-US", { maximumFractionDigits: 2 })}% max risk per trade`,
			tone: compassCondition.isTradingLocked
				? "border-rose-200 bg-rose-50 text-rose-800"
				: compassCondition.state === "risk_on"
					? "border-emerald-200 bg-emerald-50 text-emerald-800"
					: "border-amber-200 bg-amber-50 text-amber-900",
		};
	}
	if (compassBridge) {
		return {
			label: `IHSG ${compassBridge.effectiveState.replace(/_/g, " ")}`,
			detail: compassBridge.isTradingLocked
				? "0% new swing risk (capital preservation)"
				: `${compassBridge.riskPerTradePct.toLocaleString("en-US", { maximumFractionDigits: 2 })}% max risk per trade`,
			tone: compassBridge.isTradingLocked
				? "border-rose-200 bg-rose-50 text-rose-800"
				: compassBridge.effectiveState === "risk_on"
					? "border-emerald-200 bg-emerald-50 text-emerald-800"
					: "border-amber-200 bg-amber-50 text-amber-900",
		};
	}
	return null;
}

interface StockDetailDrawerProps {
	stock?: ProcessedStock | null;
	stockSession?: string | null;
	swingCandidate?: SwingCandidate | DevelopingCandidate | null;
	compassCondition?: SwingCompassCondition | null;
	compassBridge?: CompassBridgeSummary | null;
	onClose?: () => void;
}

export default function StockDetailDrawer({
	stock: stockProp,
	stockSession = null,
	swingCandidate = null,
	compassCondition = null,
	compassBridge = null,
	onClose: onCloseProp,
}: StockDetailDrawerProps) {
	const screener = useScreener();
	const stock = stockProp !== undefined ? stockProp : screener.selectedStock;
	const onClose = onCloseProp ?? (() => screener.setSelectedStock(null));

	const reduceMotion = useReducedMotion();
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const ticker = stock?.StockCode ?? null;

	const [researchResponse, setResearchResponse] =
		useState<ResearchEvidenceResponse | null>(() =>
			ticker ? (researchSessionCache.get(ticker) ?? null) : null,
		);
	const [researchLoading, setResearchLoading] = useState(false);
	const [researchError, setResearchError] = useState(false);
	const [retryToken, setRetryToken] = useState(0);

	const triggerRetry = useCallback(() => {
		if (ticker) researchSessionCache.delete(ticker);
		setRetryToken((prev) => prev + 1);
	}, [ticker]);

	useEffect(() => {
		if (!stock) return;
		const prevFocused = document.activeElement as HTMLElement | null;
		closeButtonRef.current?.focus();

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			window.removeEventListener("keydown", handleKeyDown);
			prevFocused?.focus?.();
		};
	}, [stock, onClose]);

	useEffect(() => {
		if (!ticker) {
			setResearchResponse(null);
			setResearchLoading(false);
			setResearchError(false);
			return;
		}
		const cached = researchSessionCache.get(ticker);
		if (cached && retryToken === 0) {
			setResearchResponse(cached);
			setResearchLoading(false);
			setResearchError(false);
			return;
		}

		const controller = new AbortController();
		const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
		setResearchLoading(true);
		setResearchError(false);
		setResearchResponse(null);

		fetch(`/api/utils/stock-research?symbol=${encodeURIComponent(ticker)}`, {
			signal: controller.signal,
		})
			.then(async (response) => {
				if (!response.ok) throw new Error("Research unavailable");
				const json = (await response.json()) as ResearchEvidenceResponse;
				if (!controller.signal.aborted) {
					researchSessionCache.set(ticker, json);
					setResearchResponse(json);
				}
			})
			.catch(() => {
				if (!controller.signal.aborted) {
					setResearchError(true);
				}
			})
			.finally(() => {
				window.clearTimeout(timeoutId);
				if (!controller.signal.aborted) {
					setResearchLoading(false);
				}
			});

		return () => {
			window.clearTimeout(timeoutId);
			controller.abort();
		};
	}, [ticker, retryToken]);

	if (!stock) return null;

	const limits = getIdxAutoRejectionLimits(stock.Previous, {
		remarks: stock.Remarks,
	});
	const verdict: AnalystVerdict = resolveAnalystVerdict({
		stock,
		swingCandidate,
		research: researchResponse?.evidence ?? null,
	});
	const compassContext = formatCompassContext(compassCondition, compassBridge);

	const vwapPrice =
		stock.VWAP ||
		(stock.Volume > 0 ? Math.round(stock.Value / stock.Volume) : stock.Close);
	const historySessions = stock.History10D ?? [];
	const maxHistoryTurnover =
		historySessions.length > 0
			? Math.max(...historySessions.map((h) => h.val), 1)
			: 1;
	const maxHistoryAbsForeign =
		historySessions.length > 0
			? Math.max(...historySessions.map((h) => Math.abs(h.fn)), 1)
			: 1;

	const postureBadgeTone =
		verdict.posture === "confirmed"
			? "border-emerald-200 bg-emerald-50 text-emerald-800"
			: verdict.posture === "developing"
				? "border-blue-200 bg-blue-50 text-blue-800"
				: "border-slate-200 bg-slate-100 text-slate-700";

	const showVerdictSkeleton = researchLoading && !swingCandidate;
	const grossForeignShare = stock.ForeignGrossSharePct ?? 0;
	const bidLots = fmtLots(stock.BidVolume);
	const offerLots = fmtLots(stock.OfferVolume);

	return (
		<AnimatePresence>
			<motion.div
				initial={reduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex justify-end"
				onClick={onClose}
			>
				<motion.div
					role="dialog"
					aria-modal="true"
					aria-labelledby="drawer-stock-title"
					initial={reduceMotion ? false : { x: "100%" }}
					animate={{ x: 0 }}
					exit={{ x: "100%" }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { type: "spring", damping: 28, stiffness: 240 }
					}
					className="w-full max-w-xl h-full bg-slate-50 shadow-2xl overflow-y-auto flex flex-col"
					onClick={(e) => e.stopPropagation()}
				>
					{/* Sticky Drawer Header */}
					<div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 sm:px-6 py-4 flex items-start justify-between gap-3">
						<div className="min-w-0 space-y-1">
							<div className="flex items-center gap-2 flex-wrap">
								<h2
									id="drawer-stock-title"
									className="text-2xl font-bold text-slate-900 tracking-tight"
								>
									{stock.StockCode}
								</h2>
								<span
									className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums border ${
										stock.ChangePct > 0
											? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
											: stock.ChangePct < 0
												? "bg-rose-50 text-rose-800 border-rose-200/80"
												: "bg-slate-100 text-slate-800 border-slate-200"
									}`}
								>
									{stock.ChangePct > 0 ? "+" : ""}
									{stock.ChangePct.toLocaleString("en-US", {
										minimumFractionDigits: 2,
										maximumFractionDigits: 2,
									})}
									%
								</span>
								{!showVerdictSkeleton && (
									<span
										className={`px-2 py-0.5 rounded-lg text-xs font-semibold border ${postureBadgeTone}`}
									>
										{verdict.badgeLabel}
									</span>
								)}
								{stock.RemarksInfo &&
									stock.RemarksInfo.specialNotations.length > 0 && (
										<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900">
											<AlertTriangle aria-hidden="true" className="size-3" />
											{stock.RemarksInfo.isWatchlistFca
												? "Notasi X (FCA)"
												: `Notasi ${stock.RemarksInfo.specialNotations.join(", ")}`}
										</span>
									)}
							</div>
							<p className="text-sm font-semibold text-slate-800 truncate">
								{stock.StockName}
							</p>
							<p className="text-xs text-slate-600 tabular-nums">
								{stock.Sector}, Cap{" "}
								{fmtIDRNet(stock.MarketCap).replace(/^\+/, "")} IDR
								{stock.FreeFloatPct != null
									? `, Free float ${stock.FreeFloatPct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
									: ""}
							</p>
						</div>

						<div className="flex items-center gap-1.5 shrink-0">
							<button
								type="button"
								onClick={() => {
									screener.openAddPickModal({
										...stock,
										TradePlan: verdict.simulatorPlan,
									});
								}}
								className={
									verdict.posture === "no_entry"
										? "inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
										: "inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
								}
							>
								<BookmarkPlus aria-hidden="true" className="size-4" />
								<span>
									{verdict.posture === "no_entry"
										? "Simulate custom trade"
										: "Plan in simulator"}
								</span>
							</button>
							<button
								ref={closeButtonRef}
								type="button"
								onClick={onClose}
								aria-label="Close drawer"
								className="min-h-11 min-w-11 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700 rounded-xl transition-colors cursor-pointer"
							>
								<X aria-hidden="true" className="size-5" />
							</button>
						</div>
					</div>

					{/* Single-Scroll 4-Chapter Analyst Body */}
					<div className="p-5 sm:p-6 flex-1 space-y-5 pb-10">
						{/* Chapter 1: Swing Verdict & Action Plan */}
						<section
							aria-label="Swing verdict and action plan"
							className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
						>
							<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
								<div className="flex items-center gap-2.5">
									<div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
										<Compass aria-hidden="true" className="size-4" />
									</div>
									<div>
										<h3 className="text-sm font-bold text-slate-900">
											Swing verdict and action plan
										</h3>
										<p className="text-xs text-slate-600">
											{showVerdictSkeleton
												? "Checking 260-session VCP research..."
												: verdict.headline}
										</p>
									</div>
								</div>
								{!showVerdictSkeleton && verdict.netRr != null && (
									<span className="text-xs font-mono font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg tabular-nums">
										Net R{" "}
										{verdict.netRr.toLocaleString("en-US", {
											maximumFractionDigits: 2,
										})}
										R
									</span>
								)}
							</div>

							{compassContext && (
								<div
									className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${compassContext.tone}`}
								>
									<span className="font-semibold capitalize">
										{compassContext.label}
									</span>
									<span className="font-medium tabular-nums">
										{compassContext.detail}
									</span>
								</div>
							)}

							{showVerdictSkeleton ? (
								<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
									{Array.from({ length: 3 }, (_, index) => (
										<div
											key={index}
											className="h-20 rounded-xl bg-slate-100 animate-pulse"
										/>
									))}
								</div>
							) : verdict.posture === "no_entry" ? (
								<div className="space-y-3">
									<div className="rounded-xl border border-slate-200 border-l-4 border-l-amber-600 bg-white p-3.5 text-sm text-slate-800 space-y-1">
										<p className="font-semibold text-slate-900">
											No swing entry
										</p>
										<p className="text-xs text-slate-700 leading-relaxed">
											{verdict.reason}
										</p>
									</div>
									<dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
										<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
											<dt className="text-slate-600">Reference pivot</dt>
											<dd className="font-mono font-semibold text-slate-900 mt-0.5">
												{verdict.referenceLevels.pivot != null
													? fmtRupiah(verdict.referenceLevels.pivot)
													: "Unavailable"}
											</dd>
										</div>
										<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
											<dt className="text-slate-600">Base / floor</dt>
											<dd className="font-mono font-semibold text-slate-900 mt-0.5">
												{verdict.referenceLevels.stop != null
													? fmtRupiah(verdict.referenceLevels.stop)
													: fmtRupiah(stock.Low)}
											</dd>
										</div>
										<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
											<dt className="text-slate-600">Session VWAP</dt>
											<dd className="font-mono font-semibold text-slate-900 mt-0.5">
												{fmtRupiah(verdict.referenceLevels.vwap)}
											</dd>
										</div>
										<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
											<dt className="text-slate-600">ATR(14)</dt>
											<dd className="font-mono font-semibold text-slate-900 mt-0.5">
												{verdict.referenceLevels.atr14 != null
													? fmtRupiah(verdict.referenceLevels.atr14)
													: "Unavailable"}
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
													? fmtRupiah(verdict.entryHigh ?? stock.Close)
													: `${fmtRupiah(verdict.entryLow ?? stock.Close)} - ${(verdict.entryHigh ?? stock.Close).toLocaleString("id-ID")}`}
											</span>
											<span className="text-xs text-slate-600 mt-0.5 block tabular-nums">
												Close {fmtRupiah(stock.Close)}
											</span>
										</div>

										<div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200/70">
											<div className="flex items-center gap-1 text-xs font-semibold text-rose-800">
												<ShieldAlert aria-hidden="true" className="size-3.5" />
												<span>Invalidation stop</span>
											</div>
											<span className="text-sm font-bold font-mono text-rose-900 mt-1 block tabular-nums">
												{verdict.stopPrice != null
													? fmtRupiah(verdict.stopPrice)
													: "Unavailable"}
											</span>
											<span className="text-xs font-semibold text-rose-700 mt-0.5 block tabular-nums">
												{verdict.stopPct != null
													? `${verdict.stopPct.toLocaleString("en-US", { maximumFractionDigits: 2 })}% risk`
													: ""}
											</span>
										</div>

										<div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
											<div className="flex items-center gap-1 text-xs font-semibold text-emerald-800">
												<Target aria-hidden="true" className="size-3.5" />
												<span>
													{verdict.isBlueSky
														? "Target (Blue-sky)"
														: "First target"}
												</span>
											</div>
											<span className="text-sm font-bold font-mono text-emerald-900 mt-1 block tabular-nums">
												{verdict.targetPrice != null
													? fmtRupiah(verdict.targetPrice)
													: "Unavailable"}
											</span>
											<span className="text-xs font-semibold text-emerald-700 mt-0.5 block tabular-nums">
												{verdict.targetPct != null
													? `+${verdict.targetPct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`
													: ""}
											</span>
										</div>
									</div>

									<p className="text-xs text-slate-700 leading-relaxed">
										{verdict.reason}
									</p>
								</div>
							)}

							{!showVerdictSkeleton && verdict.warnings.length > 0 && (
								<div className="flex flex-wrap gap-1.5 pt-1">
									{verdict.warnings.map((warning) => (
										<span
											key={warning}
											className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900"
										>
											{warning}
										</span>
									))}
								</div>
							)}
						</section>

						{/* Chapter 2: 260-Session VCP Structure & Replay */}
						<ResearchEvidence
							symbol={stock.StockCode}
							stockSession={stockSession}
							response={researchResponse}
							loading={researchLoading}
							error={researchError}
							onRetry={triggerRetry}
						/>

						{/* Chapter 3: 10-Session Flow & Execution Tape */}
						<section
							aria-label="10-session flow and execution tape"
							className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5"
						>
							<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
								<div className="flex items-center gap-2.5">
									<div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
										<BarChart3 aria-hidden="true" className="size-4" />
									</div>
									<div>
										<h3 className="text-sm font-bold text-slate-900">
											10-session flow and execution tape
										</h3>
										<p className="text-xs text-slate-600">
											Closing session summary, foreign flow, and BEI limits
										</p>
									</div>
								</div>
								<div className="flex flex-wrap items-center gap-1.5">
									{stock.RVOL !== undefined && (
										<span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-mono tabular-nums">
											RVOL{" "}
											{stock.RVOL.toLocaleString("en-US", {
												maximumFractionDigits: 2,
											})}
											x
										</span>
									)}
									{stock.ForeignStreakDays !== undefined &&
										stock.ForeignStreakDays !== 0 && (
											<span
												className={`text-xs font-semibold px-2 py-0.5 rounded-lg font-mono tabular-nums border ${
													stock.ForeignStreakDays > 0
														? "bg-emerald-50 text-emerald-800 border-emerald-200"
														: "bg-rose-50 text-rose-800 border-rose-200"
												}`}
											>
												{stock.ForeignStreakDays > 0
													? `${stock.ForeignStreakDays}D inflow`
													: `${Math.abs(stock.ForeignStreakDays)}D outflow`}
											</span>
										)}
								</div>
							</div>

							{historySessions.length > 0 && (
								<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
									<div className="space-y-2">
										<div className="flex items-center justify-between text-xs font-semibold text-slate-700">
											<span>Foreign net by session</span>
											{stock.ForeignNet5D !== undefined && (
												<span
													className={
														stock.ForeignNet5D >= 0
															? "text-emerald-700 font-bold tabular-nums"
															: "text-rose-700 font-bold tabular-nums"
													}
												>
													5D {fmtIDRNet(stock.ForeignNet5D)}
												</span>
											)}
										</div>
										<div
											role="img"
											aria-label="10-session zero-centered foreign net flow"
											className="relative flex items-center gap-1 h-16 bg-slate-50 rounded-xl px-2 py-1.5 border border-slate-200/70"
										>
											<div
												aria-hidden="true"
												className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-slate-300"
											/>
											{historySessions.map((sess) => {
												const pct =
													sess.fn === 0
														? 0
														: Math.max(
																14,
																Math.round(
																	(Math.abs(sess.fn) / maxHistoryAbsForeign) *
																		100,
																),
															);
												const isPos = sess.fn > 0;
												const isNeg = sess.fn < 0;
												return (
													<div
														key={sess.d}
														className="relative z-10 flex-1 h-full flex flex-col"
														title={`${sess.d}: ${fmtIDRNet(sess.fn)}`}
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
											<span>Daily turnover</span>
											{stock.High10D && stock.Low10D && (
												<span className="text-slate-700 font-mono tabular-nums">
													10D {stock.Low10D.toLocaleString("id-ID")}-
													{stock.High10D.toLocaleString("id-ID")}
												</span>
											)}
										</div>
										<div className="flex items-end gap-1 h-16 bg-slate-50 rounded-xl p-2 border border-slate-200/70">
											{historySessions.map((sess) => {
												const heightPct = Math.max(
													14,
													Math.round((sess.val / maxHistoryTurnover) * 100),
												);
												return (
													<div
														key={sess.d}
														className="flex-1 h-full flex flex-col justify-end items-center"
														title={`${sess.d}: Rp ${fmtIDRValue(sess.val)} | Close ${sess.c.toLocaleString("id-ID")}`}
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
								</div>
							)}

							{/* OHLC & Auto-Rejection Bounds */}
							<div className="space-y-3">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<h4 className="text-xs font-bold text-slate-800">
										Session price action and BEI bounds ({limits.ruleLabel})
									</h4>
									<span
										className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${
											stock.ARARisk === "ARA"
												? "bg-emerald-600 text-white"
												: stock.ARARisk === "Near ARA"
													? "bg-emerald-50 text-emerald-800 border border-emerald-200"
													: stock.ARARisk === "ARB"
														? "bg-rose-600 text-white"
														: stock.ARARisk === "Near ARB"
															? "bg-rose-50 text-rose-800 border border-rose-200"
															: "bg-slate-100 text-slate-700"
										}`}
									>
										{stock.ARARisk === "Normal"
											? "Within range"
											: stock.ARARisk}
									</span>
								</div>
								<div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
									<div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
										<p className="text-xs text-slate-600">Open</p>
										<p className="text-sm font-bold text-slate-900 mt-0.5 font-mono">
											{stock.OpenPrice.toLocaleString("id-ID")}
										</p>
									</div>
									<div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
										<p className="text-xs text-slate-600">High</p>
										<p className="text-sm font-bold text-emerald-700 mt-0.5 font-mono">
											{stock.High.toLocaleString("id-ID")}
										</p>
									</div>
									<div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
										<p className="text-xs text-slate-600">Low</p>
										<p className="text-sm font-bold text-rose-700 mt-0.5 font-mono">
											{stock.Low.toLocaleString("id-ID")}
										</p>
									</div>
									<div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
										<p className="text-xs text-slate-600">Prev close</p>
										<p className="text-sm font-bold text-slate-800 mt-0.5 font-mono">
											{stock.Previous.toLocaleString("id-ID")}
										</p>
									</div>
								</div>

								<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
									<div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200/70">
										<p className="text-xs font-semibold text-emerald-800">
											ARA ceiling (+
											{limits.araPct.toLocaleString("en-US", {
												maximumFractionDigits: 1,
											})}
											%)
										</p>
										<p className="text-sm font-bold text-emerald-900 mt-0.5 font-mono">
											{fmtRupiah(limits.araPrice)}
										</p>
									</div>
									<div className="bg-rose-50/60 p-3 rounded-xl border border-rose-200/70">
										<p className="text-xs font-semibold text-rose-800">
											ARB floor (
											{limits.arbPct.toLocaleString("en-US", {
												maximumFractionDigits: 1,
											})}
											%)
										</p>
										<p className="text-sm font-bold text-rose-900 mt-0.5 font-mono">
											{fmtRupiah(limits.arbPrice)}
										</p>
									</div>
								</div>
							</div>

							{/* Closing L1 Quote Queue & Turnover Telemetry */}
							<div className="space-y-3 pt-2 border-t border-slate-100">
								<div className="space-y-1.5">
									<div className="flex flex-wrap justify-between gap-2 text-xs font-semibold tabular-nums">
										<span className="text-emerald-800">
											Closing best bid (L1):{" "}
											{stock.Bid > 0 ? fmtRupiah(stock.Bid) : "0"} x {bidLots} (
											{stock.BidOfferPressure}%)
										</span>
										<span className="text-rose-800">
											Closing best ask (L1):{" "}
											{stock.Offer > 0 ? fmtRupiah(stock.Offer) : "0"} x{" "}
											{offerLots} ({100 - stock.BidOfferPressure}%)
										</span>
									</div>
									<div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
										<div
											style={{ width: `${stock.BidOfferPressure}%` }}
											className="bg-emerald-500 h-full"
										/>
										<div
											style={{ width: `${100 - stock.BidOfferPressure}%` }}
											className="bg-rose-500 h-full"
										/>
									</div>
								</div>

								<dl className="divide-y divide-slate-100 text-xs tabular-nums">
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">Regular turnover</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											Rp {fmtIDRValue(stock.Value)} ({stock.TurnoverTier} tier)
										</dd>
									</div>
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">Session VWAP</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											{fmtRupiah(vwapPrice)} (
											{(stock.CloseToVwapPct ?? 0) >= 0 ? "+" : ""}
											{(stock.CloseToVwapPct ?? 0).toLocaleString("en-US", {
												maximumFractionDigits: 2,
											})}
											%)
										</dd>
									</div>
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">Volume and frequency</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											{fmtLots(stock.Volume)} (
											{stock.Frequency.toLocaleString("id-ID")} tx)
										</dd>
									</div>
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">
											Avg ticket vs 10D baseline
										</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											Rp {fmtIDRValue(stock.AvgValuePerTx)} (
											{(stock.AvgTicketRatio10D ?? 1).toLocaleString("en-US", {
												maximumFractionDigits: 2,
											})}
											x 10D avg)
										</dd>
									</div>
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">
											Foreign net and gross share
										</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											{fmtIDRNet(stock.ForeignNet)} net (
											{grossForeignShare.toLocaleString("en-US", {
												maximumFractionDigits: 1,
											})}
											% gross share)
										</dd>
									</div>
									<div className="flex justify-between items-center gap-3 py-2">
										<dt className="text-slate-600">
											Non-regular (Nego) crossing
										</dt>
										<dd className="font-mono font-semibold text-slate-900 text-right">
											Rp {fmtIDRValue(stock.NonRegularValue || 0)} (
											{stock.NegoRatio}%)
										</dd>
									</div>
								</dl>
							</div>
						</section>

						{/* Chapter 4: Verification Links */}
						<section
							aria-label="External verification and microstructure links"
							className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3"
						>
							<h3 className="text-sm font-bold text-slate-900">
								Verify chart, disclosures, and tape
							</h3>
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
								<Link
									href={`/admin/swing-trade?ticker=${encodeURIComponent(stock.StockCode)}`}
									className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
								>
									<span>Open Swing Trade Hub</span>
									<Activity
										aria-hidden="true"
										className="size-4 text-slate-600"
									/>
								</Link>
								<a
									href={`https://www.tradingview.com/chart/?symbol=IDX%3A${encodeURIComponent(stock.StockCode)}`}
									target="_blank"
									rel="noreferrer"
									className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
								>
									<span>TradingView IDX:{stock.StockCode}</span>
									<ExternalLink
										aria-hidden="true"
										className="size-4 text-slate-600"
									/>
								</a>
								<a
									href={`https://www.idx.co.id/en/listed-companies/company-profiles/detail/?kodeEmiten=${encodeURIComponent(stock.StockCode)}`}
									target="_blank"
									rel="noreferrer"
									className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
								>
									<span>IDX Disclosures and Profile</span>
									<ExternalLink
										aria-hidden="true"
										className="size-4 text-slate-600"
									/>
								</a>
								<a
									href={`https://finance.yahoo.com/quote/${encodeURIComponent(stock.StockCode)}.JK`}
									target="_blank"
									rel="noreferrer"
									className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
								>
									<span>Yahoo Finance {stock.StockCode}.JK</span>
									<ExternalLink
										aria-hidden="true"
										className="size-4 text-slate-600"
									/>
								</a>
							</div>
						</section>
					</div>
				</motion.div>
			</motion.div>
		</AnimatePresence>
	);
}
