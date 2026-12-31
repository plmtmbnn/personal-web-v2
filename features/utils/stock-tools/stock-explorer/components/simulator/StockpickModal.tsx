"use client";

import { useState, useEffect, useMemo } from "react";
import {
	X,
	Search,
	Compass,
	Calendar,
	Layers,
	FileText,
	ArrowRight,
} from "lucide-react";
import type {
	ProcessedStock,
	StockPick,
	StockPickThesis,
	Sector,
	CompassBridgeSummary,
} from "../../types";
import { fmtIDRPrice } from "../../stockpicks";
import { getIdxPriceTick } from "../../utils";
import { calculateStockTradePlan } from "../../utils/opportunityPredicates";
import {
	ENTRY_CHECK_LABELS,
	evaluateIdxPortfolioGuardrails,
	evaluatePaperEntry,
	hasBlockingEntryChecks,
	type EntryRequest,
} from "../../utils/paper-risk";
import { jakartaDate, sessionDate } from "@/services/market-data/provenance";
import { useScreener } from "../../context/ScreenerContext";

interface StockpickModalProps {
	isOpen: boolean;
	onClose: () => void;
	pickToEdit?: StockPick | null;
	stockToSimulate?: ProcessedStock | null;
	availableStocks: ProcessedStock[];
	compassBridge?: CompassBridgeSummary | null;
	onSave: (
		data: {
			id?: string;
			stockCode: string;
			stockName: string;
			sector: Sector;
			buyPrice: number;
			quantityLots: number;
			entryDate: string;
			targetPrice?: number;
			stopLossPrice?: number;
			thesis?: StockPickThesis;
			notes?: string;
		},
		request: EntryRequest,
	) => Promise<string | null>;
}

const THESIS_OPTIONS: StockPickThesis[] = [
	"Compass Core Tranche",
	"Foreign Flow Surge",
	"Bandar Accumulation",
	"Value Accumulation",
	"Breakout Momentum",
	"ARB Reversal",
	"High Volatile Scalp",
	"Near ARA Hunter",
	"Swing Speculation",
	"Custom",
];

export default function StockpickModal({
	isOpen,
	onClose,
	pickToEdit,
	stockToSimulate,
	availableStocks,
	compassBridge,
	onSave,
}: StockpickModalProps) {
	const { accountEquityIdr, stockPicks } = useScreener();
	const [tickerQuery, setTickerQuery] = useState("");
	const [selectedStock, setSelectedStock] = useState<ProcessedStock | null>(
		null,
	);
	const [buyPrice, setBuyPrice] = useState<number>(0);
	const [quantityLots, setQuantityLots] = useState<number>(10);
	const [entryDate, setEntryDate] = useState<string>("");
	const [targetPrice, setTargetPrice] = useState<string>("");
	const [stopLossPrice, setStopLossPrice] = useState<string>("");
	const [thesis, setThesis] = useState<StockPickThesis>("Compass Core Tranche");
	const [notes, setNotes] = useState<string>("");
	const [error, setError] = useState<string | null>(null);

	const [overrideReason, setOverrideReason] = useState("");
	const [saving, setSaving] = useState(false);

	// Synchronize initial state when modal opens
	useEffect(() => {
		if (!isOpen) return;

		setError(null);
		setOverrideReason("");
		const today = jakartaDate(Date.now());

		if (pickToEdit) {
			setTickerQuery(pickToEdit.stockCode || "");
			const matched = availableStocks.find(
				(s) =>
					s.StockCode.toUpperCase() ===
					(pickToEdit.stockCode || "").toUpperCase(),
			);
			setSelectedStock(matched || null);
			setBuyPrice(pickToEdit.buyPrice);
			setQuantityLots(pickToEdit.quantityLots || 10);
			setEntryDate(pickToEdit.entryDate || today);
			setTargetPrice(
				pickToEdit.targetPrice ? String(pickToEdit.targetPrice) : "",
			);
			setStopLossPrice(
				pickToEdit.stopLossPrice ? String(pickToEdit.stopLossPrice) : "",
			);
			setThesis(pickToEdit.thesis || "Compass Core Tranche");
			setNotes(pickToEdit.notes || "");
		} else if (stockToSimulate) {
			setTickerQuery(stockToSimulate.StockCode);
			setSelectedStock(stockToSimulate);
			const plan =
				stockToSimulate.TradePlan ?? calculateStockTradePlan(stockToSimulate);
			const entry =
				plan.entryHigh ||
				stockToSimulate.Close ||
				stockToSimulate.Previous ||
				0;
			setBuyPrice(entry);
			setEntryDate(today);

			// Smart defaults for thesis and tick-valid risk brackets from TradePlan
			let resolvedThesis: StockPickThesis = "Compass Core Tranche";
			if (stockToSimulate.Opportunity === "High Volatile") {
				resolvedThesis = "High Volatile Scalp";
			} else if (stockToSimulate.Opportunity === "Near ARA") {
				resolvedThesis = "Near ARA Hunter";
			} else if (stockToSimulate.Opportunity === "Foreign Accumulation") {
				resolvedThesis = "Foreign Flow Surge";
			} else if (stockToSimulate.Opportunity === "Bandar Accumulation") {
				resolvedThesis = "Bandar Accumulation";
			} else if (stockToSimulate.Opportunity === "Breakout") {
				resolvedThesis = "Breakout Momentum";
			} else if (stockToSimulate.Opportunity === "ARB Reversal") {
				resolvedThesis = "ARB Reversal";
			} else if (stockToSimulate.Opportunity === "Value") {
				resolvedThesis = "Value Accumulation";
			}

			setTargetPrice(String(plan.target1));
			setStopLossPrice(String(plan.stopLoss));
			setThesis(resolvedThesis);
			setNotes(plan.setupNote);

			setQuantityLots(
				evaluatePaperEntry({
					entry,
					stop: plan.stopLoss,
					target: plan.target1,
					lots: 0,
					thesis: resolvedThesis,
					equityIdr: accountEquityIdr,
					posture: compassBridge,
					turnover: stockToSimulate.Value,
					bid: stockToSimulate.Bid,
					offer: stockToSimulate.Offer,
					stockCode: stockToSimulate.StockCode,
					sector: stockToSimulate.Sector,
					current:
						compassBridge?.stockEvidence?.status === "current" &&
						sessionDate(stockToSimulate.Date) === compassBridge.session,
					picks: stockPicks,
				}).recommendedLots,
			);
		} else {
			setTickerQuery("");
			setSelectedStock(null);
			setBuyPrice(0);
			setQuantityLots(10);
			setEntryDate(today);
			setTargetPrice("");
			setStopLossPrice("");
			setThesis("Compass Core Tranche");
			setNotes("");
		}
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !saving) onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [
		isOpen,
		pickToEdit,
		stockToSimulate,
		availableStocks,
		accountEquityIdr,
		compassBridge,
		stockPicks,
		saving,
		onClose,
	]);

	// Filter available stocks matching query
	const searchResults = useMemo(() => {
		const q = tickerQuery.trim().toUpperCase();
		if (!q || selectedStock?.StockCode === q) return [];
		return availableStocks
			.filter(
				(s) =>
					s.StockCode.toUpperCase().includes(q) ||
					s.StockName.toUpperCase().includes(q),
			)
			.slice(0, 6);
	}, [tickerQuery, availableStocks, selectedStock]);

	if (!isOpen) return null;

	const handleSelectStock = (stock: ProcessedStock) => {
		setSelectedStock(stock);
		setTickerQuery(stock.StockCode);
		if (!buyPrice || buyPrice === 0) {
			setBuyPrice(stock.Close || stock.Previous || 0);
		}
	};

	const handleStepPrice = (direction: "up" | "down") => {
		const tick = getIdxPriceTick(buyPrice || 1000);
		if (direction === "up") {
			setBuyPrice((prev) => prev + tick);
		} else {
			setBuyPrice((prev) => Math.max(1, prev - tick));
		}
	};

	const numTarget = Number(targetPrice);
	const numStop = Number(stopLossPrice);
	const otherPicks = stockPicks.filter((pick) => pick.id !== pickToEdit?.id);
	const checks = evaluatePaperEntry({
		entry: buyPrice,
		stop: numStop,
		target: numTarget,
		lots: quantityLots,
		thesis,
		equityIdr: accountEquityIdr,
		posture: compassBridge,
		turnover: selectedStock?.Value,
		bid: selectedStock?.Bid,
		offer: selectedStock?.Offer,
		stockCode: selectedStock?.StockCode ?? tickerQuery,
		sector: selectedStock?.Sector ?? pickToEdit?.sector,
		current:
			compassBridge?.stockEvidence?.status === "current" &&
			sessionDate(selectedStock?.Date) === compassBridge.session,
		picks: otherPicks,
	});
	const guardrails = evaluateIdxPortfolioGuardrails({
		picks: otherPicks,
		equityIdr: accountEquityIdr,
		candidate:
			buyPrice > 0
				? {
						sector: selectedStock?.Sector ?? pickToEdit?.sector,
						buyPrice,
						stopLossPrice: numStop > 0 ? numStop : undefined,
						quantityLots,
					}
				: undefined,
	});
	const { recommendedLots } = checks;
	const previewRrr =
		checks.risk?.ratio == null ? null : Number(checks.risk.ratio.toFixed(2));
	const simulatedOutlay =
		(checks.risk?.outlay ?? buyPrice) * quantityLots * 100;

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (saving) return;
		const finalCode = selectedStock
			? selectedStock.StockCode
			: tickerQuery.trim().toUpperCase();

		if (!/^[A-Z0-9]{1,10}$/.test(finalCode)) {
			setError("Please select or enter a valid stock ticker symbol");
			return;
		}

		if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
			setError("Entry buying price must be greater than Rp 0");
			return;
		}

		if (!Number.isInteger(quantityLots) || quantityLots < 1) {
			setError("Quantity must be at least 1 lot (100 shares)");
			return;
		}

		if (
			(targetPrice && (!Number.isFinite(numTarget) || numTarget <= 0)) ||
			(stopLossPrice && (!Number.isFinite(numStop) || numStop <= 0))
		) {
			setError("Enter positive stop and target prices, or leave them blank.");
			return;
		}
		if (!pickToEdit && hasBlockingEntryChecks(checks.failed)) {
			setError(
				"Current data, permission, valid stops, risk and capacity limits are required.",
			);
			return;
		}
		if (!pickToEdit && checks.failed.length && !overrideReason.trim()) {
			setError("Add a reason to save this paper entry with failed checks.");
			return;
		}
		setError(null);
		setSaving(true);
		try {
			const failure = await onSave(
				{
					id: pickToEdit?.id,
					stockCode: finalCode,
					stockName: selectedStock ? selectedStock.StockName : finalCode,
					sector: selectedStock ? selectedStock.Sector : "Unknown",
					buyPrice: buyPrice,
					quantityLots: quantityLots,
					entryDate: entryDate || jakartaDate(Date.now()),
					targetPrice: numTarget > 0 ? numTarget : undefined,
					stopLossPrice: numStop > 0 ? numStop : undefined,
					thesis,
					notes: notes.trim() || undefined,
				},
				{
					equityIdr: accountEquityIdr,
					overrideReason: overrideReason.trim() || undefined,
				},
			);
			if (failure) setError(failure);
			else onClose();
		} catch {
			setError("Unable to save the paper entry. Retry.");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
			onClick={saving ? undefined : onClose}
		>
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby="stockpick-modal-title"
				className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto my-8"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Modal Header */}
				<div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
					<div>
						<h3
							id="stockpick-modal-title"
							className="text-lg font-bold text-slate-900"
						>
							{pickToEdit
								? `Edit Pick (${pickToEdit.stockCode})`
								: "Simulate New Stockpick"}
						</h3>
						<p className="text-xs font-medium text-slate-500 mt-0.5">
							{pickToEdit
								? "Update simulated entry price, lots, or target levels"
								: "Test your stock picking acumen and entry level based on Investment Compass research"}
						</p>
					</div>
					<button
						type="button"
						aria-label="Close modal"
						onClick={saving ? undefined : onClose}
						className="min-h-11 min-w-11 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
					>
						<X className="w-5 h-5" />
					</button>
				</div>

				{/* Modal Form Body */}
				<form onSubmit={handleSubmit} className="p-6 space-y-5">
					{error && (
						<div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
							{error}
						</div>
					)}

					{/* 1. Ticker Selection */}
					{!pickToEdit && (
						<div className="space-y-1.5 relative">
							<label
								htmlFor="modal-ticker-input"
								className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
							>
								<Search className="w-3.5 h-3.5 text-slate-400" />
								<span>Stock ticker</span>
							</label>
							<div className="relative">
								<input
									id="modal-ticker-input"
									type="text"
									placeholder="Search ticker (e.g. BBCA, ADRO, TLKM)..."
									value={tickerQuery}
									onChange={(e) => {
										setTickerQuery(e.target.value);
										if (selectedStock) setSelectedStock(null);
									}}
									className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 uppercase placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
								/>
							</div>

							{/* Autocomplete dropdown */}
							{searchResults.length > 0 && (
								<div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 overflow-hidden divide-y divide-slate-100">
									{searchResults.map((stock) => (
										<button
											key={stock.StockCode}
											type="button"
											onClick={() => handleSelectStock(stock)}
											className="w-full p-3 text-left hover:bg-indigo-50/60 transition-colors flex items-center justify-between cursor-pointer"
										>
											<div>
												<span className="font-bold text-slate-900">
													{stock.StockCode}
												</span>
												<span className="text-xs text-slate-500 ml-2">
													{stock.StockName}
												</span>
											</div>
											<span className="text-xs font-bold text-slate-700 tabular-nums">
												{fmtIDRPrice(stock.Close)}
											</span>
										</button>
									))}
								</div>
							)}

							{selectedStock && (
								<div className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-1">
									<span className="font-bold text-slate-700">
										{selectedStock.StockName}
									</span>
									<span className="text-slate-600 tabular-nums">
										Live: {fmtIDRPrice(selectedStock.Close)}
									</span>
								</div>
							)}
						</div>
					)}

					{/* 2. Entry Price & Lots Grid */}
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						{/* Buying Price */}
						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="modal-buyprice-input"
									className="text-xs font-bold text-slate-700"
								>
									Entry Price (Rp)
								</label>
								<div className="flex items-center gap-1">
									<button
										type="button"
										onClick={() => handleStepPrice("down")}
										className="min-h-11 min-w-11 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer"
										aria-label="Decrease entry price by 1 BEI tick"
										title="Decrease by 1 BEI tick"
									>
										-
									</button>
									<button
										type="button"
										onClick={() => handleStepPrice("up")}
										className="min-h-11 min-w-11 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer"
										aria-label="Increase entry price by 1 BEI tick"
										title="Increase by 1 BEI tick"
									>
										+
									</button>
								</div>
							</div>
							<input
								id="modal-buyprice-input"
								type="number"
								min="1"
								step="1"
								value={buyPrice || ""}
								onChange={(e) => setBuyPrice(Number(e.target.value))}
								placeholder="e.g. 9800"
								className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
								required
							/>
						</div>

						{/* Quantity Lots */}
						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="modal-lots-input"
									className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
								>
									<Layers className="w-3.5 h-3.5 text-slate-500" />
									<span>Quantity (Lots)</span>
								</label>
								{recommendedLots > 0 && (
									<button
										type="button"
										onClick={() => setQuantityLots(recommendedLots)}
										className="min-h-11 text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
										title={`Risk budget ${fmtIDRPrice(checks.riskBudgetIdr)} on ${fmtIDRPrice(checks.riskCapitalIdr)} ${checks.riskCapitalBase === "allocated_trading_bucket" ? "allocated trading bucket" : "investable equity"}`}
									>
										Risk-Size: {recommendedLots} lots
									</button>
								)}
							</div>
							<input
								id="modal-lots-input"
								type="number"
								min="1"
								step="1"
								value={quantityLots || ""}
								onChange={(e) => setQuantityLots(Number(e.target.value))}
								placeholder="e.g. 10"
								className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
								required
							/>
							<p className="text-xs text-slate-600 tabular-nums">
								{(quantityLots * 100).toLocaleString("id-ID")} shares | Outlay:{" "}
								{fmtIDRPrice(simulatedOutlay)}
							</p>
						</div>
					</div>

					{/* 3. Entry Date & Strategy Thesis */}
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						{/* Entry Date */}
						<div className="space-y-1.5">
							<label
								htmlFor="modal-date-input"
								className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
							>
								<Calendar className="w-3.5 h-3.5 text-slate-400" />
								<span>Entry date</span>
							</label>
							<input
								id="modal-date-input"
								type="date"
								value={entryDate}
								onChange={(e) => setEntryDate(e.target.value)}
								className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
								required
							/>
						</div>

						{/* Strategy Thesis */}
						<div className="space-y-1.5">
							<label
								htmlFor="modal-thesis-select"
								className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
							>
								<Compass className="w-3.5 h-3.5 text-slate-400" />
								<span>Research thesis</span>
							</label>
							<select
								id="modal-thesis-select"
								value={thesis}
								onChange={(e) => setThesis(e.target.value as StockPickThesis)}
								className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
							>
								{THESIS_OPTIONS.map((opt) => (
									<option key={opt} value={opt}>
										{opt}
									</option>
								))}
							</select>
						</div>
					</div>

					{/* 4. Target Price & Stop Loss (Optional Risk:Reward Planning) */}
					<div className="p-4 bg-slate-50/70 border border-slate-100 rounded-2xl space-y-3">
						<div className="flex items-center justify-between text-xs">
							<span className="font-bold text-slate-700">Stop and target</span>
							{previewRrr !== null && (
								<span
									className={`font-bold px-2 py-0.5 rounded-md text-xs border tabular-nums ${
										!checks.failed.includes("net_risk_reward")
											? "text-emerald-700 bg-emerald-50 border-emerald-200"
											: "text-amber-700 bg-amber-50 border-amber-200"
									}`}
								>
									Net R:R {previewRrr}:1
								</span>
							)}
						</div>

						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div>
								<label
									htmlFor="modal-target-input"
									className="text-xs font-semibold text-slate-600 block mb-1"
								>
									Take-Profit Target
								</label>
								<input
									id="modal-target-input"
									type="number"
									min="1"
									value={targetPrice}
									onChange={(e) => setTargetPrice(e.target.value)}
									placeholder="e.g. 11000"
									className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-indigo-500"
								/>
							</div>
							<div>
								<label
									htmlFor="modal-stop-input"
									className="text-xs font-semibold text-slate-600 block mb-1"
								>
									Stop-Loss Floor
								</label>
								<input
									id="modal-stop-input"
									type="number"
									min="1"
									value={stopLossPrice}
									onChange={(e) => setStopLossPrice(e.target.value)}
									placeholder="e.g. 9400"
									className="w-full min-h-11 bg-white border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-indigo-500"
								/>
							</div>
						</div>
					</div>

					<div className="space-y-1.5">
						<label
							htmlFor="modal-notes-input"
							className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
						>
							<FileText className="w-3.5 h-3.5 text-slate-400" />
							<span>Entry notes and thesis</span>
						</label>
						<textarea
							id="modal-notes-input"
							rows={2}
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
							placeholder="e.g. Entry based on IHSG selective regime and 5-day foreign accumulation streak..."
							className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
						/>
					</div>

					<div
						className="space-y-2 border-t border-slate-200 pt-4"
						aria-live="polite"
					>
						<h3 className="text-sm font-semibold text-slate-900">
							Paper entry checks
						</h3>
						<p className="text-xs text-slate-600 tabular-nums">
							Modeled loss at planned stop:{" "}
							{fmtIDRPrice(checks.plannedLossIdr ?? 0)}. Risk budget:{" "}
							{fmtIDRPrice(checks.riskBudgetIdr)} from{" "}
							{fmtIDRPrice(checks.riskCapitalIdr)}{" "}
							{checks.riskCapitalBase === "allocated_trading_bucket"
								? "allocated trading bucket"
								: "investable equity"}
							. Open heat: {guardrails.projectedHeatPct}% /{" "}
							{guardrails.maxHeatPct}%
							{guardrails.peakSectorName
								? ` | ${guardrails.peakSectorName}: ${guardrails.projectedSectorExposurePct}% / ${guardrails.maxSectorPct}%`
								: ""}
							. Fees and slippage included.
						</p>
						{checks.cooldownActive && (
							<p className="text-xs font-medium text-amber-800">
								5-day post-stop cooldown is active on{" "}
								{selectedStock?.StockCode ?? tickerQuery.trim().toUpperCase()}.
							</p>
						)}
						{guardrails.warnings.length > 0 && (
							<ul className="list-disc space-y-1 pl-5 text-xs text-amber-800">
								{guardrails.warnings.map((warning) => (
									<li key={warning}>{warning}</li>
								))}
							</ul>
						)}
						{checks.failed.length ? (
							<ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
								{checks.failed.map((check) => (
									<li key={check}>{ENTRY_CHECK_LABELS[check]}</li>
								))}
							</ul>
						) : (
							<p className="text-sm text-emerald-800">All checks passed.</p>
						)}
						{!pickToEdit &&
							checks.failed.length > 0 &&
							!hasBlockingEntryChecks(checks.failed) && (
								<label className="block text-sm text-slate-700">
									Reason for accepting liquidity or reward-to-risk exceptions
									<textarea
										className="mt-1 min-h-16 w-full rounded-xl border border-slate-300 p-2 focus-visible:outline-2 focus-visible:outline-indigo-600"
										value={overrideReason}
										maxLength={500}
										onChange={(event) => setOverrideReason(event.target.value)}
									/>
								</label>
							)}
					</div>

					{/* Modal Footer Actions */}
					<div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
						<button
							type="button"
							onClick={saving ? undefined : onClose}
							className="min-h-11 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={saving}
							className="min-h-11 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer flex items-center gap-1.5"
						>
							<span>
								{saving
									? "Saving…"
									: pickToEdit
										? "Update pick"
										: "Save paper entry"}
							</span>
							<ArrowRight className="w-3.5 h-3.5" />
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}
