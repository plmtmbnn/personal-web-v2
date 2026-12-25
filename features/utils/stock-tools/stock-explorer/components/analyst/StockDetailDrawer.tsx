"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import type { CompassBridgeSummary, ProcessedStock } from "../../types";
import type {
	DevelopingCandidate,
	SwingCandidate,
	SwingCompassCondition,
} from "../../utils/idx-research";
import { useScreener } from "../../context/ScreenerContext";
import StockAnalystView from "./StockAnalystView";

interface StockDetailDrawerProps {
	stock?: ProcessedStock | null;
	availableStocks?: ProcessedStock[];
	stockSession?: string | null;
	swingCandidate?: SwingCandidate | DevelopingCandidate | null;
	compassCondition?: SwingCompassCondition | null;
	compassBridge?: CompassBridgeSummary | null;
	onSelectStock?: (stock: ProcessedStock) => void;
	onClose?: () => void;
}

export default function StockDetailDrawer({
	stock: stockProp,
	availableStocks = [],
	stockSession = null,
	swingCandidate = null,
	compassCondition = null,
	compassBridge = null,
	onSelectStock,
	onClose: onCloseProp,
}: StockDetailDrawerProps) {
	const screener = useScreener();
	const stock = stockProp !== undefined ? stockProp : screener.selectedStock;
	const onClose = onCloseProp ?? (() => screener.setSelectedStock(null));
	const handleSelectStock =
		onSelectStock ??
		((next: ProcessedStock) => screener.setSelectedStock(next));

	const reduceMotion = useReducedMotion();
	const closeButtonRef = useRef<HTMLButtonElement>(null);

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

	if (!stock) return null;

	return (
		<AnimatePresence>
			<motion.div
				initial={reduceMotion ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex justify-end"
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
					<StockAnalystView
						key={stock.StockCode}
						stock={stock}
						layout="drawer"
						availableStocks={availableStocks}
						stockSession={stockSession}
						swingCandidate={swingCandidate}
						compassCondition={compassCondition}
						compassBridge={compassBridge}
						onSelectStock={handleSelectStock}
						onSimulateTrade={(stockWithPlan) =>
							screener.openAddPickModal(stockWithPlan)
						}
						onClose={onClose}
						closeButtonRef={closeButtonRef}
						titleId="drawer-stock-title"
					/>
				</motion.div>
			</motion.div>
		</AnimatePresence>
	);
}
