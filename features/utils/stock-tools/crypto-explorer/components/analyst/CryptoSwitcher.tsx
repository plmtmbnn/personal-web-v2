"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { CryptoAsset } from "../../types";
import { fmtUsdPrice, normalizeCryptoSymbol } from "../../utils/formatters";

interface CryptoSwitcherProps {
	currentSymbol: string;
	assets: CryptoAsset[];
	onSelectSymbol: (symbol: string) => void;
}

export default function CryptoSwitcher({
	currentSymbol,
	assets,
	onSelectSymbol,
}: CryptoSwitcherProps) {
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const containerRef = useRef<HTMLDivElement>(null);

	const sortedAssets = useMemo(
		() => [...assets].sort((a, b) => a.symbol.localeCompare(b.symbol)),
		[assets],
	);

	const currentIndex = useMemo(
		() =>
			sortedAssets.findIndex(
				(item) => item.symbol.toUpperCase() === currentSymbol.toUpperCase(),
			),
		[sortedAssets, currentSymbol],
	);

	const trimmedUpper = normalizeCryptoSymbol(query);

	const matches = useMemo(() => {
		if (!trimmedUpper) return sortedAssets.slice(0, 8);
		return sortedAssets
			.filter(
				(item) =>
					item.symbol.toUpperCase().includes(trimmedUpper) ||
					item.name.toUpperCase().includes(trimmedUpper),
			)
			.sort((a, b) => {
				const aStarts = a.symbol.toUpperCase().startsWith(trimmedUpper) ? 0 : 1;
				const bStarts = b.symbol.toUpperCase().startsWith(trimmedUpper) ? 0 : 1;
				return aStarts - bStarts || a.symbol.localeCompare(b.symbol);
			})
			.slice(0, 8);
	}, [trimmedUpper, sortedAssets]);

	const canDirectLookup =
		/^[A-Z0-9]{2,12}$/.test(trimmedUpper) &&
		!matches.some((m) => m.symbol.toUpperCase() === trimmedUpper);

	useEffect(() => {
		setActiveIndex(0);
	}, [trimmedUpper, open]);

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

	const chooseSymbol = (sym: string) => {
		setOpen(false);
		setQuery("");
		onSelectSymbol(sym.toUpperCase());
	};

	const stepAsset = (delta: -1 | 1) => {
		if (sortedAssets.length === 0) return;
		const base = Math.max(currentIndex, 0);
		const nextIdx = (base + delta + sortedAssets.length) % sortedAssets.length;
		onSelectSymbol(sortedAssets[nextIdx].symbol);
	};

	const totalOptions = matches.length + (canDirectLookup ? 1 : 0);

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setOpen(true);
			setActiveIndex((prev) =>
				totalOptions > 0 ? (prev + 1) % totalOptions : 0,
			);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setOpen(true);
			setActiveIndex((prev) =>
				totalOptions > 0 ? (prev - 1 + totalOptions) % totalOptions : 0,
			);
		} else if (e.key === "Enter") {
			e.preventDefault();
			if (open && matches[activeIndex]) {
				chooseSymbol(matches[activeIndex].symbol);
			} else if (canDirectLookup) {
				chooseSymbol(trimmedUpper);
			} else if (matches.length > 0 && trimmedUpper) {
				chooseSymbol(matches[0].symbol);
			}
		} else if (e.key === "Escape") {
			setOpen(false);
		}
	};

	const activeOptionId =
		open && totalOptions > 0
			? matches[activeIndex]
				? `crypto-switcher-option-${matches[activeIndex].symbol}`
				: canDirectLookup && activeIndex === matches.length
					? "crypto-switcher-option-direct"
					: undefined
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
					placeholder={`Switch coin (${currentSymbol}) or type any USDT ticker`}
					aria-label="Search and switch crypto symbol"
					aria-expanded={open}
					aria-controls="crypto-switcher-listbox"
					aria-activedescendant={activeOptionId}
					aria-autocomplete="list"
					role="combobox"
					className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/20"
				/>

				{open && (matches.length > 0 || canDirectLookup) && (
					<div
						id="crypto-switcher-listbox"
						role="listbox"
						aria-label="Matching crypto assets"
						className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
					>
						{matches.map((item, idx) => {
							const isCurrent =
								item.symbol.toUpperCase() === currentSymbol.toUpperCase();
							const isHighlighted = idx === activeIndex;
							return (
								<button
									key={item.symbol}
									id={`crypto-switcher-option-${item.symbol}`}
									type="button"
									role="option"
									aria-selected={isCurrent}
									onClick={() => chooseSymbol(item.symbol)}
									className={`flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
										isHighlighted
											? "bg-slate-100 text-slate-950"
											: "hover:bg-slate-50 text-slate-800"
									}`}
								>
									<div className="min-w-0">
										<span className="text-xs font-bold text-slate-900">
											{item.symbol}
										</span>
										<span className="ml-2 text-xs text-slate-600 truncate">
											{item.name}
										</span>
									</div>
									<span
										className={`shrink-0 text-xs font-mono font-semibold tabular-nums ${
											item.change24hPct > 0
												? "text-emerald-700"
												: item.change24hPct < 0
													? "text-rose-700"
													: "text-slate-600"
										}`}
									>
										{fmtUsdPrice(item.price)}
									</span>
								</button>
							);
						})}

						{canDirectLookup && (
							<button
								id="crypto-switcher-option-direct"
								type="button"
								role="option"
								aria-selected={false}
								onClick={() => chooseSymbol(trimmedUpper)}
								className={`flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold cursor-pointer ${
									activeIndex === matches.length
										? "bg-slate-100 text-slate-950"
										: "text-slate-800 hover:bg-slate-50"
								}`}
							>
								<span>Inspect {trimmedUpper}USDT on spot feed</span>
								<span className="text-slate-600">Direct lookup</span>
							</button>
						)}
					</div>
				)}
			</div>

			{sortedAssets.length > 1 && (
				<div className="flex items-center gap-1 shrink-0">
					<button
						type="button"
						onClick={() => stepAsset(-1)}
						aria-label="Previous coin"
						className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
					>
						<ChevronLeft aria-hidden="true" className="size-4" />
					</button>
					<button
						type="button"
						onClick={() => stepAsset(1)}
						aria-label="Next coin"
						className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
					>
						<ChevronRight aria-hidden="true" className="size-4" />
					</button>
				</div>
			)}
		</div>
	);
}
