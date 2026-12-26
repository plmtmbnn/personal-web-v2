"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { ProcessedStock } from "../../types";

interface StockSwitcherProps {
	currentTicker: string;
	stocks: ProcessedStock[];
	onSelect: (stock: ProcessedStock) => void;
}

export default function StockSwitcher({
	currentTicker,
	stocks,
	onSelect,
}: StockSwitcherProps) {
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const containerRef = useRef<HTMLDivElement>(null);

	const sortedStocks = useMemo(
		() => [...stocks].sort((a, b) => a.StockCode.localeCompare(b.StockCode)),
		[stocks],
	);

	const currentIndex = useMemo(
		() =>
			sortedStocks.findIndex(
				(s) => s.StockCode.toUpperCase() === currentTicker.toUpperCase(),
			),
		[sortedStocks, currentTicker],
	);

	const matches = useMemo(() => {
		const q = query.trim().toUpperCase();
		if (!q) return sortedStocks.slice(0, 8);
		return sortedStocks
			.filter(
				(s) =>
					s.StockCode.toUpperCase().includes(q) ||
					s.StockName.toUpperCase().includes(q),
			)
			.sort((a, b) => {
				const aExact = a.StockCode.toUpperCase().startsWith(q) ? 0 : 1;
				const bExact = b.StockCode.toUpperCase().startsWith(q) ? 0 : 1;
				return aExact - bExact || a.StockCode.localeCompare(b.StockCode);
			})
			.slice(0, 8);
	}, [query, sortedStocks]);

	useEffect(() => {
		setActiveIndex(0);
	}, [query, open]);

	useEffect(() => {
		const handleOutside = (e: MouseEvent) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(e.target as Node)
			) {
				setOpen(false);
			}
		};
		document.addEventListener("mousedown", handleOutside);
		return () => document.removeEventListener("mousedown", handleOutside);
	}, []);

	if (stocks.length === 0) return null;

	const selectStock = (stock: ProcessedStock) => {
		setOpen(false);
		setQuery("");
		onSelect(stock);
	};

	const stepStock = (delta: -1 | 1) => {
		if (sortedStocks.length === 0) return;
		const base = Math.max(currentIndex, 0);
		const nextIdx = (base + delta + sortedStocks.length) % sortedStocks.length;
		onSelect(sortedStocks[nextIdx]);
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setOpen(true);
			setActiveIndex((prev) =>
				matches.length > 0 ? (prev + 1) % matches.length : 0,
			);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setOpen(true);
			setActiveIndex((prev) =>
				matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0,
			);
		} else if (e.key === "Enter" && open && matches[activeIndex]) {
			e.preventDefault();
			selectStock(matches[activeIndex]);
		} else if (e.key === "Escape") {
			setOpen(false);
		}
	};

	const activeOptionId =
		open && matches[activeIndex]
			? `stock-switcher-option-${matches[activeIndex].StockCode}`
			: undefined;

	return (
		<div ref={containerRef} className="relative flex items-center gap-1.5">
			<div className="relative flex-1 min-w-0">
				<Search
					aria-hidden="true"
					className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400 z-10"
				/>
				<input
					type="text"
					value={query}
					onChange={(e) => {
						setQuery(e.target.value);
						setOpen(true);
					}}
					onFocus={() => setOpen(true)}
					onKeyDown={handleKeyDown}
					placeholder={`Switch stock (${currentTicker})`}
					aria-label="Search and switch stock"
					aria-expanded={open}
					aria-controls="stock-switcher-listbox"
					aria-activedescendant={activeOptionId}
					aria-autocomplete="list"
					role="combobox"
					className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/20"
				/>

				{open && (
					<div
						id="stock-switcher-listbox"
						role="listbox"
						aria-label="Matching stocks"
						className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
					>
						{matches.length === 0 ? (
							<p className="px-3 py-2.5 text-xs text-slate-600">
								No matching IDX ticker found.
							</p>
						) : (
							matches.map((item, idx) => {
								const isCurrent =
									item.StockCode.toUpperCase() === currentTicker.toUpperCase();
								const isHighlighted = idx === activeIndex;
								return (
									<button
										key={item.StockCode}
										id={`stock-switcher-option-${item.StockCode}`}
										type="button"
										role="option"
										aria-selected={isCurrent}
										onClick={() => selectStock(item)}
										className={`flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
											isHighlighted
												? "bg-slate-100 text-slate-950"
												: "hover:bg-slate-50 text-slate-800"
										}`}
									>
										<div className="min-w-0">
											<span className="text-xs font-bold text-slate-900">
												{item.StockCode}
											</span>
											<span className="ml-2 text-xs text-slate-600 truncate">
												{item.StockName}
											</span>
										</div>
										<span
											className={`shrink-0 text-xs font-mono font-semibold tabular-nums ${
												item.ChangePct > 0
													? "text-emerald-700"
													: item.ChangePct < 0
														? "text-rose-700"
														: "text-slate-600"
											}`}
										>
											{item.Close.toLocaleString("id-ID")}
										</span>
									</button>
								);
							})
						)}
					</div>
				)}
			</div>

			{sortedStocks.length > 1 && (
				<div className="flex items-center gap-1 shrink-0">
					<button
						type="button"
						onClick={() => stepStock(-1)}
						aria-label="Previous stock"
						className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
					>
						<ChevronLeft aria-hidden="true" className="size-4" />
					</button>
					<button
						type="button"
						onClick={() => stepStock(1)}
						aria-label="Next stock"
						className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
					>
						<ChevronRight aria-hidden="true" className="size-4" />
					</button>
				</div>
			)}
		</div>
	);
}
