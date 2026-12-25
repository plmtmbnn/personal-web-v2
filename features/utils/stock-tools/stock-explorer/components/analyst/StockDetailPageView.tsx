"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { MarketEvidence } from "@/services/market-data/provenance";
import { ScreenerProvider, useScreener } from "../../context/ScreenerContext";
import { useMarketData } from "../../hooks/useMarketData";
import type {
	CompassBridgeSummary,
	IDXStock,
	ProcessedStock,
	TickerHistoryRingBuffer,
} from "../../types";
import type { SwingScanResponse } from "../../utils/idx-research";
import StockpickModal from "../simulator/StockpickModal";
import StockAnalystView from "./StockAnalystView";

interface MarketDataResponse {
	data: IDXStock[];
	tickerHistory10d?: TickerHistoryRingBuffer;
	compassBridge?: CompassBridgeSummary | null;
	metadata?: { stockEvidence?: MarketEvidence };
}

function StockDetailPageContent({ ticker }: { ticker: string }) {
	const router = useRouter();
	const normalizedTicker = ticker.trim().toUpperCase();
	const {
		weights,
		isPickModalOpen,
		closePickModal,
		pickToEdit,
		stockToSimulate,
		openAddPickModal,
		addStockPick,
		updateStockPick,
	} = useScreener();

	const [market, setMarket] = useState<MarketDataResponse>({ data: [] });
	const [scan, setScan] = useState<SwingScanResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState(false);

	useEffect(() => {
		let cancelled = false;
		setLoading(true);
		setLoadError(false);

		Promise.all([
			fetch("/api/utils/stock-data", { cache: "no-store" }).then((r) => {
				if (!r.ok) throw new Error("Failed to load stock data");
				return r.json() as Promise<MarketDataResponse>;
			}),
			fetch("/api/utils/stock-data?view=swing", { cache: "no-store" })
				.then((r) => (r.ok ? (r.json() as Promise<SwingScanResponse>) : null))
				.catch(() => null),
		])
			.then(([marketRes, scanRes]) => {
				if (cancelled) return;
				setMarket(marketRes);
				setScan(scanRes);
			})
			.catch(() => {
				if (!cancelled) setLoadError(true);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, []);

	const { processed } = useMarketData(
		market.data,
		weights,
		market.tickerHistory10d,
	);

	const stock = useMemo(
		() =>
			processed.find(
				(item) => item.StockCode.toUpperCase() === normalizedTicker,
			) ?? null,
		[processed, normalizedTicker],
	);

	const swingCandidate = useMemo(() => {
		if (!stock) return null;
		return (
			scan?.candidates.find((c) => c.symbol === stock.StockCode) ??
			scan?.developing?.find((d) => d.symbol === stock.StockCode) ??
			null
		);
	}, [scan, stock]);

	const handleSelectStock = (next: ProcessedStock) => {
		router.push(`/utils/stock-explorer/${encodeURIComponent(next.StockCode)}`);
	};

	const stockSession =
		market.metadata?.stockEvidence?.asOf?.slice(0, 10) ?? null;

	return (
		<main className="min-h-[100dvh] bg-slate-50/80 pt-6 sm:pt-8 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] sm:pb-32 px-4 sm:px-6 lg:px-8">
			<div className="max-w-6xl mx-auto space-y-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<nav
						aria-label="Breadcrumb"
						className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600"
					>
						<Link
							href="/"
							className="inline-flex min-h-11 items-center hover:text-slate-900 !no-underline"
						>
							Home
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="size-3.5 text-slate-400"
						/>
						<Link
							href="/utils"
							className="hidden min-h-11 items-center hover:text-slate-900 sm:inline-flex !no-underline"
						>
							Utilities
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="hidden size-3.5 text-slate-400 sm:block"
						/>
						<Link
							href="/utils/stock-explorer"
							className="inline-flex min-h-11 items-center hover:text-slate-900 !no-underline"
						>
							Stock Explorer
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="size-3.5 text-slate-400"
						/>
						<span aria-current="page" className="font-semibold text-slate-900">
							{normalizedTicker}
						</span>
					</nav>

					<Link
						href="/utils/stock-explorer"
						className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 !no-underline"
					>
						<ArrowLeft aria-hidden="true" className="size-4" />
						<span>All stocks</span>
					</Link>
				</div>

				{loading ? (
					<div
						role="status"
						aria-label={`Loading ${normalizedTicker} analysis`}
						className="space-y-5 animate-pulse motion-reduce:animate-none"
					>
						<div className="h-36 rounded-3xl border border-slate-200/80 bg-white" />
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
							<div className="lg:col-span-7 h-96 rounded-2xl border border-slate-200/80 bg-white" />
							<div className="lg:col-span-5 h-96 rounded-2xl border border-slate-200/80 bg-white" />
						</div>
					</div>
				) : loadError || !stock ? (
					<section className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs space-y-3">
						<h1 className="text-xl font-bold text-slate-900">
							{loadError
								? "IDX market data is temporarily unavailable"
								: `Ticker ${normalizedTicker} was not found`}
						</h1>
						<p className="text-sm text-slate-600">
							{loadError
								? "Refresh the page or return to Stock Explorer to try again."
								: "Check the 4-letter IDX symbol or open Stock Explorer to browse all listed stocks."}
						</p>
						<div className="pt-2">
							<Link
								href="/utils/stock-explorer"
								className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold !text-white hover:bg-slate-800 !no-underline"
							>
								Back to Stock Explorer
							</Link>
						</div>
					</section>
				) : (
					<StockAnalystView
						key={stock.StockCode}
						stock={stock}
						layout="page"
						availableStocks={processed}
						stockSession={stockSession}
						swingCandidate={swingCandidate}
						compassCondition={scan?.compassCondition ?? null}
						compassBridge={market.compassBridge ?? null}
						onSelectStock={handleSelectStock}
						onSimulateTrade={(stockWithPlan) => openAddPickModal(stockWithPlan)}
						titleId="page-stock-title"
					/>
				)}
			</div>

			<StockpickModal
				isOpen={isPickModalOpen}
				onClose={closePickModal}
				pickToEdit={pickToEdit}
				stockToSimulate={stockToSimulate}
				availableStocks={processed}
				compassBridge={market.compassBridge}
				onSave={(data, request) =>
					data.id
						? updateStockPick(data.id, data, request)
						: addStockPick(data, request)
				}
			/>
		</main>
	);
}

export default function StockDetailPageView({ ticker }: { ticker: string }) {
	return (
		<ScreenerProvider>
			<StockDetailPageContent ticker={ticker} />
		</ScreenerProvider>
	);
}
