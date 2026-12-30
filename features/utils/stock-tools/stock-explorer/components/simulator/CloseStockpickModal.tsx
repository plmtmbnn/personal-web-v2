"use client";

import { useState, useEffect } from "react";
import {
	X,
	CheckCircle2,
	Target,
	AlertOctagon,
	ShieldAlert,
	ArrowUpRight,
	ArrowDownRight,
	FileText,
} from "lucide-react";
import type {
	StockPickWithMetrics,
	StockPickExitReason,
	ClosePickPayload,
} from "../../types";
import { fmtIDRPrice, fmtSignedPct } from "../../stockpicks";
import { IDX_FEES } from "../../utils/paper-risk";

interface CloseStockpickModalProps {
	isOpen: boolean;
	onClose: () => void;
	pick: StockPickWithMetrics | null;
	onConfirmClose: (
		id: string,
		payload: ClosePickPayload,
	) => Promise<string | null>;
}

const EXIT_REASONS: Array<{
	value: StockPickExitReason;
	label: string;
	desc: string;
	icon: React.ElementType;
}> = [
	{
		value: "target_hit",
		label: "Target Hit",
		desc: "Reached planned take-profit level",
		icon: Target,
	},
	{
		value: "trailing_stop",
		label: "Trailing Stop",
		desc: "Protected peak gains as momentum slowed",
		icon: CheckCircle2,
	},
	{
		value: "manual_profit",
		label: "Discretionary Profit",
		desc: "Early profit capture before target",
		icon: ArrowUpRight,
	},
	{
		value: "stop_loss_hit",
		label: "Stop Loss Hit",
		desc: "Strictly executed risk floor",
		icon: AlertOctagon,
	},
	{
		value: "thesis_invalidated",
		label: "Thesis Invalidated",
		desc: "Catalyst failed, fundamentals broke, or regime turned",
		icon: ShieldAlert,
	},
	{
		value: "manual_cut",
		label: "Discretionary Cut",
		desc: "Closed early to free capital or reduce exposure",
		icon: ArrowDownRight,
	},
];

export function CloseStockpickModal({
	isOpen,
	onClose,
	pick,
	onConfirmClose,
}: CloseStockpickModalProps) {
	const [exitPrice, setExitPrice] = useState<number>(0);
	const [exitReason, setExitReason] =
		useState<StockPickExitReason>("target_hit");
	const [exitNotes, setExitNotes] = useState<string>("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (pick) {
			const initialExit =
				pick.currentPrice > 0 ? pick.currentPrice : pick.buyPrice;
			setExitPrice(initialExit);
			setExitNotes("");
			setError(null);

			// Auto-suggest reason based on targets
			if (pick.targetPrice && initialExit >= pick.targetPrice) {
				setExitReason("target_hit");
			} else if (pick.stopLossPrice && initialExit <= pick.stopLossPrice) {
				setExitReason("stop_loss_hit");
			} else if (initialExit >= pick.buyPrice) {
				setExitReason("manual_profit");
			} else {
				setExitReason("manual_cut");
			}
		}
	}, [pick]);

	useEffect(() => {
		if (!isOpen) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !saving) onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [isOpen, saving, onClose]);

	if (!isOpen || !pick) return null;

	const totalShares = (pick.quantityLots || 1) * 100;
	const realizedPnlNominal = (exitPrice - pick.buyPrice) * totalShares;
	const realizedPnlPct =
		pick.buyPrice > 0 ? ((exitPrice - pick.buyPrice) / pick.buyPrice) * 100 : 0;
	const netEntryCost = pick.buyPrice * totalShares * (1 + IDX_FEES.buy);
	const netExitProceeds = exitPrice * totalShares * (1 - IDX_FEES.sell);
	const netPnlNominal = netExitProceeds - netEntryCost;
	const netPnlPct = netEntryCost > 0 ? (netPnlNominal / netEntryCost) * 100 : 0;
	const isProfitable = netPnlNominal >= 0;

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (exitPrice <= 0) return;

		setSaving(true);
		setError(null);
		try {
			const failure = await onConfirmClose(pick.id, {
				exitPrice,
				exitReason,
				exitNotes: exitNotes.trim() || undefined,
				exitDate: new Date().toISOString().split("T")[0],
			});
			if (failure) setError(failure);
			else onClose();
		} catch {
			setError("Could not close the paper position. Retry.");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
			onClick={saving ? undefined : onClose}
		>
			<div
				role="dialog"
				aria-modal="true"
				aria-label={`Close ${pick.stockCode} paper position`}
				className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Modal Header */}
				<div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/50">
					<div>
						<div className="flex items-center gap-2">
							<span className="font-bold text-lg text-slate-900">
								{pick.stockCode}
							</span>
							<span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/60">
								{pick.sector}
							</span>
						</div>
						<p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
							{pick.stockName} - Close &amp; Journal Position
						</p>
					</div>

					<button
						type="button"
						onClick={saving ? undefined : onClose}
						className="min-h-11 min-w-11 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
						aria-label="Close modal"
					>
						<X className="w-5 h-5" />
					</button>
				</div>

				{/* Modal Content */}
				<form
					onSubmit={handleSubmit}
					className="flex-1 overflow-y-auto p-6 space-y-5"
				>
					{/* Result Preview Strip */}
					{error && (
						<p role="alert" className="text-sm text-rose-800">
							{error}
						</p>
					)}
					<div
						className={`p-4 rounded-2xl border transition-colors ${
							isProfitable
								? "bg-emerald-50/70 border-emerald-200/70"
								: "bg-rose-50/70 border-rose-200/70"
						}`}
					>
						<div className="flex items-center justify-between mb-2">
							<span className="text-xs font-semibold text-slate-700">
								Simulated Realized Outcome (Net 0.40% BEI)
							</span>
							<span
								className={`text-xs font-bold px-2 py-0.5 rounded-lg tabular-nums ${
									isProfitable
										? "bg-emerald-100 text-emerald-800"
										: "bg-rose-100 text-rose-800"
								}`}
							>
								{fmtSignedPct(netPnlPct)}
							</span>
						</div>

						<div className="flex items-baseline justify-between gap-2">
							<div>
								<span
									className={`text-2xl font-bold tracking-tight tabular-nums ${
										isProfitable ? "text-emerald-700" : "text-rose-700"
									}`}
								>
									{netPnlNominal >= 0 ? "+" : ""}
									{fmtIDRPrice(netPnlNominal)}
								</span>
								<span className="block text-xs text-slate-600 tabular-nums mt-0.5">
									Gross: {realizedPnlNominal >= 0 ? "+" : ""}
									{fmtIDRPrice(realizedPnlNominal)} (
									{fmtSignedPct(realizedPnlPct)})
								</span>
							</div>
							<span className="text-xs text-slate-600 font-medium tabular-nums">
								{pick.quantityLots} Lots ({totalShares.toLocaleString("id-ID")}{" "}
								Shares)
							</span>
						</div>

						{/* Watermark Reflection */}
						<div className="mt-3 pt-3 border-t border-slate-200/50 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
							<div>
								<span className="text-slate-600 block text-xs font-bold">
									Entry Price
								</span>
								<span className="font-semibold text-slate-800">
									{fmtIDRPrice(pick.buyPrice)}
								</span>
							</div>
							<div>
								<span className="text-slate-600 block text-xs font-bold">
									Peak Excursion
								</span>
								<span className="font-semibold text-emerald-700">
									{fmtSignedPct(pick.peakGainPct)}
								</span>
							</div>
							<div>
								<span className="text-slate-600 block text-xs font-bold">
									Max Drawdown
								</span>
								<span className="font-semibold text-rose-700">
									{fmtSignedPct(pick.maxDrawdownPct)}
								</span>
							</div>
						</div>
					</div>

					{/* Exit Price Input */}
					<div>
						<label
							htmlFor="close-exit-price"
							className="block text-xs font-bold text-slate-700 mb-1.5"
						>
							Exit Realization Price (IDR)
						</label>
						<div className="relative">
							<span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-600 pointer-events-none z-10">
								Rp
							</span>
							<input
								id="close-exit-price"
								type="number"
								min="1"
								step="1"
								value={exitPrice || ""}
								onChange={(e) => setExitPrice(Number(e.target.value) || 0)}
								className="w-full min-h-11 pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-all"
								required
							/>
						</div>
						<p className="text-xs text-slate-600 mt-1">
							Defaulted to latest session quote. Adjust if you simulated an
							earlier or limit fill.
						</p>
					</div>

					{/* Exit Reason Radio Group */}
					<div>
						<span className="block text-xs font-bold text-slate-700 mb-2">
							Execution & Discipline Reason
						</span>
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
							{EXIT_REASONS.map((r) => {
								const Icon = r.icon;
								const isSelected = exitReason === r.value;
								return (
									<button
										key={r.value}
										type="button"
										onClick={() => setExitReason(r.value)}
										className={`min-h-11 p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
											isSelected
												? "bg-slate-900 text-white border-slate-900 shadow-xs"
												: "bg-white hover:bg-slate-50 border-slate-200/80 text-slate-700"
										}`}
									>
										<Icon
											className={`w-4 h-4 shrink-0 mt-0.5 ${
												isSelected ? "text-white" : "text-slate-500"
											}`}
										/>
										<div>
											<span className="block text-xs font-bold leading-tight">
												{r.label}
											</span>
											<span
												className={`block text-xs mt-0.5 line-clamp-1 ${
													isSelected ? "text-slate-200" : "text-slate-600"
												}`}
											>
												{r.desc}
											</span>
										</div>
									</button>
								);
							})}
						</div>
					</div>

					{/* Reflection Notes */}
					<div>
						<label
							htmlFor="close-exit-notes"
							className="block text-xs font-bold text-slate-700 mb-1.5"
						>
							Post-Trade Reflection & Retrospective Notes
						</label>
						<div className="relative">
							<FileText className="w-4 h-4 text-slate-500 absolute left-3 top-3 pointer-events-none z-10" />
							<textarea
								id="close-exit-notes"
								rows={3}
								value={exitNotes}
								onChange={(e) => setExitNotes(e.target.value)}
								placeholder="What did you learn? Did you stick to your initial Investment Compass thesis? Did emotional friction occur?"
								className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-all resize-none"
							/>
						</div>
					</div>

					{/* Modal Actions */}
					<div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
						<button
							type="button"
							onClick={saving ? undefined : onClose}
							className="min-h-11 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={saving}
							className={`min-h-11 px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer ${
								isProfitable
									? "bg-emerald-700 hover:bg-emerald-800 text-white"
									: "bg-slate-900 hover:bg-slate-800 text-white"
							}`}
						>
							Confirm Close Position
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
