"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import type { CryptoAsset, CryptoExitReason, CryptoPick } from "../../types";
import {
	closeCryptoPickAction,
	deleteCryptoPickAction,
} from "../../actions/server-actions";
import {
	calculateCryptoPickMetrics,
	evaluateCryptoExitAlerts,
	evaluateCryptoPortfolioGuardrails,
} from "../../utils/crypto-risk";
import {
	fmtCryptoUnits,
	fmtSignedPct,
	fmtUsdPrice,
} from "../../utils/formatters";

interface CryptoSimulatorViewProps {
	picks: CryptoPick[];
	assets: CryptoAsset[];
	isAdmin?: boolean;
	cloudError: string | null;
	accountEquityUsd: number;
	compassState?: string | null;
	breadthAboveSma50Pct?: number | null;
	onChangeEquityUsd: (val: number) => void;
	onOpenNewPick: () => void;
	onPicksUpdated: () => void;
}

const EXIT_REASONS: CryptoExitReason[] = [
	"Target Hit",
	"Stop Loss",
	"Thesis Invalidation",
	"Time Stop",
	"Rebalance",
];

export default function CryptoSimulatorView({
	picks,
	assets,
	isAdmin = true,
	cloudError,
	accountEquityUsd,
	compassState = null,
	breadthAboveSma50Pct = null,
	onChangeEquityUsd,
	onOpenNewPick,
	onPicksUpdated,
}: CryptoSimulatorViewProps) {
	const [subTab, setSubTab] = useState<"active" | "journal">("active");
	const [closingId, setClosingId] = useState<string | null>(null);
	const [exitPriceInput, setExitPriceInput] = useState("");
	const [exitReasonInput, setExitReasonInput] =
		useState<CryptoExitReason>("Target Hit");
	const [actionError, setActionError] = useState<string | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);

	const liveBySymbol = useMemo(
		() => new Map(assets.map((a) => [a.symbol.toUpperCase(), a])),
		[assets],
	);

	const enriched = useMemo(
		() =>
			picks.map((p) =>
				calculateCryptoPickMetrics(p, liveBySymbol.get(p.symbol.toUpperCase())),
			),
		[picks, liveBySymbol],
	);

	const activePicks = useMemo(
		() => enriched.filter((p) => p.status === "active"),
		[enriched],
	);
	const closedPicks = useMemo(
		() => enriched.filter((p) => p.status === "closed"),
		[enriched],
	);

	const summary = useMemo(() => {
		const openNotional = activePicks.reduce(
			(sum, p) => sum + p.currentPrice * p.quantityUnits,
			0,
		);
		const unrealizedUsd = activePicks.reduce(
			(sum, p) => sum + p.unrealizedPnlUsd,
			0,
		);
		const realizedUsd = closedPicks.reduce(
			(sum, p) => sum + (p.realizedPnlUsd ?? 0),
			0,
		);
		const wins = closedPicks.filter((p) => (p.realizedPnlUsd ?? 0) > 0).length;
		const winRate =
			closedPicks.length > 0
				? Number(((wins / closedPicks.length) * 100).toFixed(1))
				: null;
		const guardrails = evaluateCryptoPortfolioGuardrails({
			picks,
			liveAssets: assets,
			accountEquityUsd,
		});
		return { openNotional, unrealizedUsd, realizedUsd, winRate, guardrails };
	}, [activePicks, closedPicks, picks, assets, accountEquityUsd]);

	const handleConfirmClose = async (id: string) => {
		const px = Number(exitPriceInput);
		if (!Number.isFinite(px) || px <= 0) {
			setActionError("Enter a valid exit price.");
			return;
		}
		setActionError(null);
		setBusyId(id);
		const res = await closeCryptoPickAction({
			id,
			exitPrice: px,
			exitReason: exitReasonInput,
		});
		setBusyId(null);
		if (res.error) {
			setActionError(res.error);
			return;
		}
		setClosingId(null);
		onPicksUpdated();
	};

	const handleDelete = async (id: string) => {
		setActionError(null);
		setBusyId(id);
		const res = await deleteCryptoPickAction(id);
		setBusyId(null);
		if (!res.ok) {
			setActionError(res.error ?? "Delete failed.");
			return;
		}
		onPicksUpdated();
	};

	return (
		<div className="space-y-5">
			<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
				<div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
					<label
						htmlFor="crypto-equity-usd"
						className="text-xs font-semibold text-slate-600 block"
					>
						Paper equity budget (USD)
					</label>
					<input
						id="crypto-equity-usd"
						type="number"
						min={100}
						step={100}
						value={accountEquityUsd}
						onChange={(e) =>
							onChangeEquityUsd(Math.max(100, Number(e.target.value) || 1000))
						}
						className="mt-1 w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-bold text-slate-900"
					/>
				</div>

				<div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
					<span className="text-xs font-semibold text-slate-600 block">
						Active spot exposure
					</span>
					<p className="mt-2 text-xl font-bold text-slate-900">
						{fmtUsdPrice(summary.openNotional)}
					</p>
					<p className="text-xs text-slate-600 mt-0.5">
						{activePicks.length} open | Heat {summary.guardrails.openHeatPct}% /
						6.0%
						{summary.guardrails.peakCategory
							? ` | ${summary.guardrails.peakCategory} ${summary.guardrails.categoryExposurePct}%`
							: ""}
					</p>
				</div>

				<div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
					<span className="text-xs font-semibold text-slate-600 block">
						Open unrealized P&amp;L
					</span>
					<p
						className={`mt-2 text-xl font-bold ${
							summary.unrealizedUsd > 0
								? "text-emerald-700"
								: summary.unrealizedUsd < 0
									? "text-rose-700"
									: "text-slate-900"
						}`}
					>
						{summary.unrealizedUsd > 0 ? "+" : ""}
						{fmtUsdPrice(summary.unrealizedUsd)}
					</p>
					<p className="text-xs text-slate-600 mt-0.5">
						Net of 0.30% spot friction
					</p>
				</div>

				<div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
					<span className="text-xs font-semibold text-slate-600 block">
						Closed realized P&amp;L
					</span>
					<p
						className={`mt-2 text-xl font-bold ${
							summary.realizedUsd > 0
								? "text-emerald-700"
								: summary.realizedUsd < 0
									? "text-rose-700"
									: "text-slate-900"
						}`}
					>
						{summary.realizedUsd > 0 ? "+" : ""}
						{fmtUsdPrice(summary.realizedUsd)}
					</p>
					<p className="text-xs text-slate-600 mt-0.5">
						{summary.winRate != null
							? `${summary.winRate}% win (${closedPicks.length} closed)`
							: "No closed trades yet"}
						{summary.guardrails.circuitBreaker.tier !== "normal"
							? ` | ${summary.guardrails.circuitBreaker.riskMultiplier}x breaker`
							: ""}
					</p>
				</div>
			</div>

			{(summary.guardrails.circuitBreaker.reason ||
				summary.guardrails.heatExceeded ||
				summary.guardrails.categoryExceeded ||
				summary.guardrails.correlationWarning) && (
				<div
					role="status"
					className="rounded-2xl border border-amber-200/80 bg-amber-50/45 p-4 text-xs text-amber-950 shadow-xs space-y-1 tabular-nums"
				>
					{summary.guardrails.circuitBreaker.reason && (
						<p>
							<strong>Drawdown circuit breaker:</strong>{" "}
							{summary.guardrails.circuitBreaker.reason}
						</p>
					)}
					{summary.guardrails.heatExceeded && (
						<p>
							<strong>Portfolio heat cap:</strong> Open risk at{" "}
							{summary.guardrails.openHeatPct}% (exceeds 6.0% cap).
						</p>
					)}
					{summary.guardrails.categoryExceeded &&
						summary.guardrails.peakCategory && (
							<p>
								<strong>Sector cluster cap:</strong>{" "}
								{summary.guardrails.peakCategory} at{" "}
								{summary.guardrails.categoryExposurePct}% (exceeds 30% limit).
							</p>
						)}
					{summary.guardrails.correlationWarning && (
						<p>
							<strong>Correlation alert:</strong> Active picks show{" "}
							{summary.guardrails.avgPairwiseCorr} avg 10D return correlation
							(&gt; 0.75).
						</p>
					)}
				</div>
			)}

			{!isAdmin && (
				<div
					role="status"
					className="rounded-2xl border border-amber-200/80 bg-amber-50/45 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-800 shadow-xs"
				>
					<span>
						Admin authentication is required to view or record cloud spot
						positions.
					</span>
					<Link
						href="/login?next=/utils/crypto-explorer%3Ftab%3Dsimulator"
						className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-3.5 text-xs font-semibold !text-white hover:bg-slate-800 !no-underline"
					>
						Sign in as admin
					</Link>
				</div>
			)}

			{(cloudError || actionError) && (
				<div
					role="alert"
					className="rounded-2xl border border-amber-200/80 bg-amber-50/45 p-4 text-xs text-amber-950 shadow-xs"
				>
					{actionError ?? cloudError}
				</div>
			)}

			<div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5">
				<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
					<div
						role="tablist"
						aria-label="Crypto simulator views"
						className="flex items-center gap-2"
					>
						{(
							[
								["active", `Active Positions (${activePicks.length})`],
								["journal", `Closed Journal (${closedPicks.length})`],
							] as const
						).map(([key, label]) => {
							const isSelected = subTab === key;
							return (
								<button
									key={key}
									id={`crypto-sim-tab-${key}`}
									type="button"
									role="tab"
									aria-selected={isSelected}
									aria-controls={`crypto-sim-panel-${key}`}
									tabIndex={isSelected ? 0 : -1}
									onClick={() => setSubTab(key)}
									onKeyDown={(e) => {
										if (
											!["ArrowLeft", "ArrowRight", "Home", "End"].includes(
												e.key,
											)
										) {
											return;
										}
										e.preventDefault();
										const next =
											e.key === "Home" || (e.key !== "End" && key === "journal")
												? "active"
												: "journal";
										setSubTab(next);
										document.getElementById(`crypto-sim-tab-${next}`)?.focus();
									}}
									className={`min-h-11 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
										isSelected
											? "bg-slate-900 text-white"
											: "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
									}`}
								>
									{label}
								</button>
							);
						})}
					</div>

					{isAdmin && (
						<button
							type="button"
							onClick={onOpenNewPick}
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
						>
							<Plus aria-hidden="true" className="size-4" />
							<span>New Spot Position</span>
						</button>
					)}
				</div>

				<div
					id={`crypto-sim-panel-${subTab}`}
					role="tabpanel"
					aria-labelledby={`crypto-sim-tab-${subTab}`}
				>
					{subTab === "active" ? (
						activePicks.length === 0 ? (
							<div className="py-10 text-center space-y-2">
								<p className="text-sm font-semibold text-slate-800">
									No active 1x spot paper positions
								</p>
								<p className="text-xs text-slate-600">
									Inspect a setup from the scanner or click New Spot Position to
									size a risk-capped trade.
								</p>
							</div>
						) : (
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								{activePicks.map((pick) => (
									<div
										key={pick.id}
										className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3 tabular-nums"
									>
										<div className="flex items-start justify-between gap-2">
											<div>
												<div className="flex items-center gap-2 flex-wrap">
													<Link
														href={`/utils/crypto-explorer/${encodeURIComponent(pick.symbol)}`}
														className="text-base font-bold text-slate-900 hover:underline !no-underline"
													>
														{pick.symbol}
													</Link>
													<span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
														{pick.playbook}
													</span>
													{pick.alertStatus === "stop_breached" && (
														<span className="rounded-lg bg-rose-50 border border-rose-200 px-2 py-0.5 text-xs font-bold text-rose-800">
															Stop Breached
														</span>
													)}
													{pick.alertStatus === "target_hit" && (
														<span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-bold text-emerald-800">
															Target Hit
														</span>
													)}
													{pick.alertStatus === "trailing_protect" && (
														<span className="rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-bold text-amber-800">
															Trailing Protect
														</span>
													)}
													{evaluateCryptoExitAlerts({
														pick,
														regimeState: compassState,
														breadthAboveSma50Pct,
													}).map((alert) => (
														<span
															key={alert}
															className="rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900"
														>
															{alert === "regime_exit"
																? "Regime Exit"
																: alert === "time_stop"
																	? "Time Stop (12D)"
																	: "Chandelier Trail"}
														</span>
													))}
												</div>
												<p className="text-xs text-slate-600 mt-0.5">
													{fmtCryptoUnits(pick.quantityUnits)} {pick.symbol} @{" "}
													{fmtUsdPrice(pick.buyPrice)}
												</p>
											</div>

											<div className="text-right">
												<p
													className={`text-sm font-bold ${
														pick.unrealizedPnlUsd >= 0
															? "text-emerald-700"
															: "text-rose-700"
													}`}
												>
													{pick.unrealizedPnlUsd >= 0 ? "+" : ""}
													{fmtUsdPrice(pick.unrealizedPnlUsd)} (
													{fmtSignedPct(pick.unrealizedPnlPct)})
												</p>
												<p className="text-xs text-slate-600">
													Mark {fmtUsdPrice(pick.currentPrice)}
												</p>
											</div>
										</div>

										<dl className="grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-2.5 text-xs">
											<div>
												<dt className="text-slate-600 font-medium">Stop</dt>
												<dd className="font-semibold text-rose-800 mt-0.5">
													{fmtUsdPrice(pick.stopLossPrice)}
												</dd>
											</div>
											<div>
												<dt className="text-slate-600 font-medium">Target</dt>
												<dd className="font-semibold text-emerald-800 mt-0.5">
													{fmtUsdPrice(pick.targetPrice)}
												</dd>
											</div>
										</dl>

										{closingId === pick.id ? (
											<div className="border-t border-slate-200/70 pt-3 space-y-2.5">
												<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
													<div>
														<label
															htmlFor={`crypto-exit-price-${pick.id}`}
															className="block text-xs font-semibold text-slate-700 mb-1"
														>
															Exit price (USD)
														</label>
														<input
															id={`crypto-exit-price-${pick.id}`}
															type="number"
															step="any"
															value={exitPriceInput}
															onChange={(e) =>
																setExitPriceInput(e.target.value)
															}
															className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-base sm:text-xs text-slate-900"
														/>
													</div>
													<div>
														<label
															htmlFor={`crypto-exit-reason-${pick.id}`}
															className="block text-xs font-semibold text-slate-700 mb-1"
														>
															Exit reason
														</label>
														<select
															id={`crypto-exit-reason-${pick.id}`}
															value={exitReasonInput}
															onChange={(e) =>
																setExitReasonInput(
																	e.target.value as CryptoExitReason,
																)
															}
															className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-2 text-base sm:text-xs text-slate-900"
														>
															{EXIT_REASONS.map((r) => (
																<option key={r} value={r}>
																	{r}
																</option>
															))}
														</select>
													</div>
												</div>
												<div className="flex justify-end gap-2">
													<button
														type="button"
														disabled={busyId === pick.id}
														onClick={() => setClosingId(null)}
														className="min-h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
													>
														Cancel
													</button>
													<button
														type="button"
														disabled={busyId === pick.id}
														onClick={() => handleConfirmClose(pick.id)}
														className="min-h-11 px-3.5 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
													>
														Confirm Close
													</button>
												</div>
											</div>
										) : (
											<div className="flex items-center justify-between gap-2 pt-1">
												<button
													type="button"
													onClick={() => {
														setClosingId(pick.id);
														setExitPriceInput(String(pick.currentPrice));
													}}
													className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
												>
													<CheckCircle2
														aria-hidden="true"
														className="size-3.5"
													/>
													<span>Close Position</span>
												</button>
												<button
													type="button"
													disabled={busyId === pick.id}
													onClick={() => handleDelete(pick.id)}
													aria-label={`Delete ${pick.symbol} pick`}
													className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
												>
													<Trash2 aria-hidden="true" className="size-4" />
												</button>
											</div>
										)}
									</div>
								))}
							</div>
						)
					) : closedPicks.length === 0 ? (
						<div className="py-10 text-center space-y-2">
							<p className="text-sm font-semibold text-slate-800">
								No closed trades in journal
							</p>
							<p className="text-xs text-slate-600">
								Closed paper positions record realized USD P&amp;L, holding
								days, and playbook attribution here.
							</p>
						</div>
					) : (
						<div className="space-y-2.5 tabular-nums">
							{closedPicks.map((pick) => (
								<div
									key={pick.id}
									className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 px-4 py-3 text-xs"
								>
									<div>
										<span className="font-bold text-slate-900">
											{pick.symbol}
										</span>
										<span className="ml-2 text-slate-600">
											{pick.playbook} ({pick.exitReason ?? "Closed"})
										</span>
										<p className="text-slate-600 mt-0.5">
											Entry {fmtUsdPrice(pick.buyPrice)} to Exit{" "}
											{fmtUsdPrice(pick.closedPrice)} ({pick.holdingDays ?? 0}d)
										</p>
									</div>
									<div className="flex items-center gap-3">
										<span
											className={`font-bold text-sm ${
												(pick.realizedPnlUsd ?? 0) >= 0
													? "text-emerald-700"
													: "text-rose-700"
											}`}
										>
											{(pick.realizedPnlUsd ?? 0) >= 0 ? "+" : ""}
											{fmtUsdPrice(pick.realizedPnlUsd)} (
											{fmtSignedPct(pick.realizedPnlPct)})
										</span>
										<button
											type="button"
											disabled={busyId === pick.id}
											onClick={() => handleDelete(pick.id)}
											aria-label={`Delete closed ${pick.symbol} record`}
											className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
										>
											<Trash2 aria-hidden="true" className="size-4" />
										</button>
									</div>
								</div>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
