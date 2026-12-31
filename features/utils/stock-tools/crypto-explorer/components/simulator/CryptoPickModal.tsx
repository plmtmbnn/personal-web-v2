"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Calculator, ShieldAlert, X } from "lucide-react";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoPick,
	CryptoPickPlaybook,
	CryptoTradePlan,
} from "../../types";
import { saveCryptoPickAction } from "../../actions/server-actions";
import {
	evaluateCryptoPortfolioGuardrails,
	hasRecentStopLossCooldown,
	MIN_CRYPTO_NET_RR,
	netCryptoTradeRisk,
	sizeCryptoPositionByRisk,
} from "../../utils/crypto-risk";
import { fmtUsdPrice, roundCryptoPrice } from "../../utils/formatters";

interface CryptoPickModalProps {
	isOpen: boolean;
	onClose: () => void;
	assetToSimulate: CryptoAsset | null;
	planToSimulate?: CryptoTradePlan | null;
	availableAssets: CryptoAsset[];
	existingPicks?: CryptoPick[];
	picksError?: string | null;
	compassCondition: CryptoCompassCondition | null;
	accountEquityUsd: number;
	onSaved: (pick: CryptoPick) => void;
}

const PLAYBOOKS: CryptoPickPlaybook[] = [
	"VCP Breakout",
	"Support Reclaim",
	"Compass Core DCA",
	"Custom",
];

export default function CryptoPickModal({
	isOpen,
	onClose,
	assetToSimulate,
	planToSimulate,
	availableAssets,
	existingPicks = [],
	picksError = null,
	compassCondition,
	accountEquityUsd,
	onSaved,
}: CryptoPickModalProps) {
	const dialogRef = useRef<HTMLDivElement>(null);
	const closeRef = useRef<HTMLButtonElement>(null);
	const wasOpenRef = useRef(false);
	const prevFocusRef = useRef<HTMLElement | null>(null);
	const [symbol, setSymbol] = useState("BTC");
	const [coinName, setCoinName] = useState("Bitcoin");
	const [category, setCategory] = useState("Store of Value");
	const [playbook, setPlaybook] = useState<CryptoPickPlaybook>("VCP Breakout");
	const [buyPrice, setBuyPrice] = useState("");
	const [quantityUnits, setQuantityUnits] = useState("0.1");
	const [stopLossPrice, setStopLossPrice] = useState("");
	const [targetPrice, setTargetPrice] = useState("");
	const [notes, setNotes] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	const applyAssetDefaults = useCallback(
		(targetAsset: CryptoAsset, plan?: CryptoTradePlan | null) => {
			setSymbol(targetAsset.symbol);
			setCoinName(targetAsset.name);
			setCategory(targetAsset.category);
			const entry = roundCryptoPrice(plan?.entryHigh ?? targetAsset.price);
			const stop = roundCryptoPrice(plan?.stopLoss ?? targetAsset.price * 0.94);
			const target = roundCryptoPrice(
				plan?.target1 ?? targetAsset.price * 1.15,
			);

			setBuyPrice(String(entry));
			setStopLossPrice(String(stop));
			setTargetPrice(String(target));
			setPlaybook(
				plan?.playbook === "support_reclaim"
					? "Support Reclaim"
					: plan?.playbook === "vcp_breakout"
						? "VCP Breakout"
						: "Custom",
			);
			setNotes(plan?.note ?? "");

			const riskPct =
				compassCondition && !compassCondition.isTradingLocked
					? Math.max(0.25, compassCondition.riskPerTradePct)
					: 0.5;
			const sized = sizeCryptoPositionByRisk({
				accountEquityUsd,
				riskPerTradePct: riskPct,
				maxExposurePct: compassCondition?.maxExposurePct || 25,
				entryPrice: entry,
				stopPrice: stop,
			});
			if (sized.quantityUnits > 0) {
				setQuantityUnits(String(sized.quantityUnits));
			}
		},
		[compassCondition, accountEquityUsd],
	);

	useEffect(() => {
		if (!isOpen) {
			if (wasOpenRef.current) {
				wasOpenRef.current = false;
				prevFocusRef.current?.focus?.();
				prevFocusRef.current = null;
			}
			return;
		}
		if (!wasOpenRef.current) {
			prevFocusRef.current = document.activeElement as HTMLElement | null;
			wasOpenRef.current = true;
			closeRef.current?.focus();
		}
		setError(null);

		const targetAsset = assetToSimulate ?? availableAssets[0] ?? null;
		if (targetAsset) {
			applyAssetDefaults(targetAsset, planToSimulate);
		}

		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				if (!saving) onClose();
				return;
			}
			if (e.key === "Tab" && dialogRef.current) {
				const focusable = Array.from(
					dialogRef.current.querySelectorAll<HTMLElement>(
						'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
					),
				);
				if (focusable.length === 0) return;
				const first = focusable[0];
				const last = focusable[focusable.length - 1];
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [
		isOpen,
		assetToSimulate,
		planToSimulate,
		availableAssets,
		applyAssetDefaults,
		saving,
		onClose,
	]);

	if (!isOpen) return null;

	const entryNum = Number(buyPrice);
	const unitsNum = Number(quantityUnits);
	const stopNum = Number(stopLossPrice);
	const targetNum = Number(targetPrice);
	const activeAsset =
		availableAssets.find((a) => a.symbol === symbol) ?? assetToSimulate;

	const riskPreview = netCryptoTradeRisk({
		entry: entryNum,
		stop: stopNum,
		target: targetNum,
		spreadBps: activeAsset?.spreadBps,
	});
	const notionalUsd =
		Number.isFinite(entryNum) && Number.isFinite(unitsNum)
			? entryNum * unitsNum
			: 0;
	const estRiskUsd =
		Number.isFinite(unitsNum) && riskPreview.netRiskPerUnit > 0
			? unitsNum * riskPreview.netRiskPerUnit
			: 0;
	const guardrails = evaluateCryptoPortfolioGuardrails({
		picks: existingPicks,
		liveAssets: availableAssets,
		accountEquityUsd,
		candidateNotionalUsd: notionalUsd,
		candidateRiskUsd: estRiskUsd,
		candidateCategory: category,
	});
	const stopCooldownActive = hasRecentStopLossCooldown(existingPicks, symbol);

	const applyCompassSizing = () => {
		const basePct =
			compassCondition && !compassCondition.isTradingLocked
				? Math.max(0.25, compassCondition.riskPerTradePct)
				: 0.5;
		const riskPct = basePct * guardrails.circuitBreaker.riskMultiplier;
		const sized = sizeCryptoPositionByRisk({
			accountEquityUsd,
			riskPerTradePct: riskPct,
			maxExposurePct: compassCondition?.maxExposurePct || 25,
			entryPrice: entryNum,
			stopPrice: stopNum,
			spreadBps: activeAsset?.spreadBps,
		});
		if (sized.quantityUnits > 0) {
			setQuantityUnits(String(sized.quantityUnits));
		}
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		if (!Number.isFinite(entryNum) || entryNum <= 0) {
			setError("Enter a valid USD buy price.");
			return;
		}
		if (!Number.isFinite(unitsNum) || unitsNum <= 0) {
			setError("Enter a valid token unit quantity.");
			return;
		}

		setSaving(true);
		const res = await saveCryptoPickAction({
			symbol,
			coinName,
			category,
			playbook,
			buyPrice: entryNum,
			quantityUnits: unitsNum,
			stopLossPrice:
				Number.isFinite(stopNum) && stopNum > 0 ? stopNum : undefined,
			targetPrice:
				Number.isFinite(targetNum) && targetNum > 0 ? targetNum : undefined,
			entryDate: new Date().toISOString(),
			notes: notes.trim() || undefined,
		});
		setSaving(false);

		if (res.error || !res.pick) {
			setError(res.error ?? "Could not save paper trade.");
			return;
		}
		onSaved(res.pick);
		onClose();
	};

	return (
		<div
			className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
			onClick={saving ? undefined : onClose}
		>
			<div
				ref={dialogRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby="crypto-pick-modal-title"
				className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
					<div>
						<h2
							id="crypto-pick-modal-title"
							className="text-lg font-bold text-slate-900"
						>
							Plan 1x Spot Paper Position
						</h2>
						<p className="text-xs text-slate-600">
							Zero leverage, 0.30% round-trip spot friction modeled
						</p>
					</div>
					<button
						ref={closeRef}
						type="button"
						disabled={saving}
						onClick={onClose}
						aria-label="Close modal"
						className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
					>
						<X aria-hidden="true" className="size-5" />
					</button>
				</div>

				{picksError && (
					<div
						role="alert"
						className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3 text-xs font-medium text-amber-950"
					>
						{picksError}
					</div>
				)}

				{compassCondition?.isTradingLocked && (
					<div className="rounded-xl border border-rose-200/80 bg-rose-50/45 p-3 text-xs text-rose-950 flex items-start gap-2">
						<ShieldAlert
							aria-hidden="true"
							className="size-4 text-rose-700 shrink-0 mt-0.5"
						/>
						<span>
							Compass Crypto is in{" "}
							<strong>{compassCondition.stateLabel}</strong> capital protection
							mode. Live swing risk is paused; paper entries use a 0.50% study
							budget.
						</span>
					</div>
				)}

				{(guardrails.circuitBreaker.tier !== "normal" ||
					guardrails.heatExceeded ||
					guardrails.categoryExceeded ||
					guardrails.correlationWarning ||
					stopCooldownActive) && (
					<div className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3 text-xs text-amber-950 space-y-1 tabular-nums">
						{stopCooldownActive && (
							<p className="font-semibold">
								5D Stop-Loss Cooldown: {symbol} hit Stop Loss within the past 5
								days.
							</p>
						)}
						{guardrails.circuitBreaker.reason && (
							<p className="font-semibold">
								Drawdown breaker ({guardrails.circuitBreaker.tier}):{" "}
								{guardrails.circuitBreaker.reason}
							</p>
						)}
						{guardrails.heatExceeded && (
							<p>
								Open portfolio heat reaches{" "}
								<strong>{guardrails.projectedHeatPct}%</strong> (exceeds 6.0%
								cap).
							</p>
						)}
						{guardrails.categoryExceeded && (
							<p>
								{category} allocation reaches{" "}
								<strong>{guardrails.projectedCategoryPct}%</strong> (exceeds 30%
								cluster cap).
							</p>
						)}
						{guardrails.correlationWarning && (
							<p>
								High cluster correlation: active portfolio avg pairwise corr is{" "}
								<strong>{guardrails.avgPairwiseCorr}</strong> (&gt; 0.75).
							</p>
						)}
					</div>
				)}

				{error && (
					<div
						role="alert"
						className="rounded-xl border border-rose-200/80 bg-rose-50/45 p-3 text-xs font-medium text-rose-900"
					>
						{error}
					</div>
				)}

				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
						<div>
							<label
								htmlFor="crypto-symbol-select"
								className="block text-xs font-semibold text-slate-700 mb-1"
							>
								Asset
							</label>
							<select
								id="crypto-symbol-select"
								value={symbol}
								onChange={(e) => {
									const next = availableAssets.find(
										(a) => a.symbol === e.target.value,
									);
									if (next) {
										applyAssetDefaults(next, null);
									} else {
										setSymbol(e.target.value);
									}
								}}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm font-semibold text-slate-900"
							>
								{!availableAssets.some((a) => a.symbol === symbol) && (
									<option value={symbol}>
										{symbol} ({coinName})
									</option>
								)}
								{availableAssets.map((a) => (
									<option key={a.symbol} value={a.symbol}>
										{a.symbol} ({a.name})
									</option>
								))}
							</select>
						</div>

						<div>
							<label
								htmlFor="crypto-playbook-select"
								className="block text-xs font-semibold text-slate-700 mb-1"
							>
								Playbook thesis
							</label>
							<select
								id="crypto-playbook-select"
								value={playbook}
								onChange={(e) =>
									setPlaybook(e.target.value as CryptoPickPlaybook)
								}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm font-medium text-slate-900"
							>
								{PLAYBOOKS.map((pb) => (
									<option key={pb} value={pb}>
										{pb}
									</option>
								))}
							</select>
						</div>
					</div>

					<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
						<div>
							<label
								htmlFor="crypto-buy-price"
								className="block text-xs font-semibold text-slate-700 mb-1"
							>
								Entry price (USD)
							</label>
							<input
								id="crypto-buy-price"
								type="number"
								step="any"
								required
								value={buyPrice}
								onChange={(e) => setBuyPrice(e.target.value)}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm tabular-nums text-slate-900"
							/>
						</div>

						<div>
							<div className="flex items-center justify-between mb-1">
								<label
									htmlFor="crypto-units"
									className="text-xs font-semibold text-slate-700"
								>
									Quantity ({symbol} units)
								</label>
								<button
									type="button"
									onClick={applyCompassSizing}
									className="inline-flex min-h-11 px-2 items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
								>
									<Calculator aria-hidden="true" className="size-3" />
									<span>Compass size</span>
								</button>
							</div>
							<input
								id="crypto-units"
								type="number"
								step="any"
								required
								value={quantityUnits}
								onChange={(e) => setQuantityUnits(e.target.value)}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm tabular-nums text-slate-900"
							/>
						</div>
					</div>

					<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
						<div>
							<label
								htmlFor="crypto-stop-price"
								className="block text-xs font-semibold text-slate-700 mb-1"
							>
								Invalidation stop (USD)
							</label>
							<input
								id="crypto-stop-price"
								type="number"
								step="any"
								value={stopLossPrice}
								onChange={(e) => setStopLossPrice(e.target.value)}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm tabular-nums text-slate-900"
							/>
						</div>

						<div>
							<label
								htmlFor="crypto-target-price"
								className="block text-xs font-semibold text-slate-700 mb-1"
							>
								Target price (USD)
							</label>
							<input
								id="crypto-target-price"
								type="number"
								step="any"
								value={targetPrice}
								onChange={(e) => setTargetPrice(e.target.value)}
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm tabular-nums text-slate-900"
							/>
						</div>
					</div>

					<div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 grid grid-cols-3 gap-2 text-xs tabular-nums">
						<div>
							<span className="text-slate-600 block">Notional</span>
							<span className="font-bold text-slate-900">
								{fmtUsdPrice(notionalUsd)}
							</span>
						</div>
						<div>
							<span className="text-slate-600 block">Net stop risk</span>
							<span className="font-bold text-rose-700">
								{estRiskUsd > 0 ? fmtUsdPrice(estRiskUsd) : "Unavailable"}
							</span>
						</div>
						<div>
							<span className="text-slate-600 block">Net R:R</span>
							<span
								className={`font-bold ${
									(riskPreview.netRr ?? 0) >= MIN_CRYPTO_NET_RR
										? "text-emerald-700"
										: "text-amber-700"
								}`}
							>
								{riskPreview.netRr != null
									? `${riskPreview.netRr.toFixed(2)}R`
									: "Unavailable"}
							</span>
						</div>
					</div>

					<div>
						<label
							htmlFor="crypto-notes"
							className="block text-xs font-semibold text-slate-700 mb-1"
						>
							Execution notes
						</label>
						<textarea
							id="crypto-notes"
							rows={2}
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
							placeholder="Trigger condition, BTC.D context, or funding check..."
							className="w-full rounded-xl border border-slate-200 bg-white p-3 text-base sm:text-xs text-slate-900"
						/>
					</div>

					<div className="flex items-center justify-end gap-2 pt-2">
						<button
							type="button"
							disabled={saving}
							onClick={onClose}
							className="min-h-11 px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={saving}
							className="min-h-11 px-5 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
						>
							{saving ? "Saving..." : "Record Spot Position"}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
