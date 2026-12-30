"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, RefreshCw } from "lucide-react";
import { checkAdmin } from "@/features/auth/actions";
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
import type { ResearchEvidenceResponse } from "./ResearchEvidence";
import StockAnalystView from "./StockAnalystView";

interface MarketDataResponse {
	data: IDXStock[];
	tickerHistory10d?: TickerHistoryRingBuffer;
	compassBridge?: CompassBridgeSummary | null;
	metadata?: { stockEvidence?: MarketEvidence };
}

export function StockDetailSkeleton() {
	return (
		<main
			role="status"
			aria-label="Loading IDX ticker analysis"
			className="min-h-[100dvh] bg-slate-50/80 pt-6 sm:pt-8 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] sm:pb-32 px-4 sm:px-6 lg:px-8"
		>
			<div className="max-w-6xl mx-auto space-y-5 animate-pulse motion-reduce:animate-none">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div className="h-5 w-64 rounded-lg bg-white border border-slate-200/80" />
					<div className="h-11 w-24 rounded-xl bg-white border border-slate-200/80" />
				</div>
				<div className="h-44 rounded-3xl border border-slate-200/80 bg-white" />
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
					<div className="lg:col-span-7 space-y-5">
						<div className="h-80 rounded-2xl border border-slate-200/80 bg-white" />
						<div className="h-80 rounded-2xl border border-slate-200/80 bg-white" />
					</div>
					<div className="lg:col-span-5 space-y-5">
						<div className="h-96 rounded-2xl border border-slate-200/80 bg-white" />
						<div className="h-48 rounded-2xl border border-slate-200/80 bg-white" />
					</div>
				</div>
			</div>
		</main>
	);
}

function StockDetailPageContent({
	ticker,
	initialMarket = null,
	initialResearch = null,
}: {
	ticker: string;
	initialMarket?: MarketDataResponse | null;
	initialResearch?: ResearchEvidenceResponse | null;
}) {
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

	const [isAdmin, setIsAdmin] = useState(false);
	const [market, setMarket] = useState<MarketDataResponse>(
		initialMarket ?? { data: [] },
	);
	const [scan, setScan] = useState<SwingScanResponse | null>(null);
	const [research, setResearch] = useState<ResearchEvidenceResponse | null>(
		initialResearch,
	);
	const [loading, setLoading] = useState(!initialMarket);
	const [refreshing, setRefreshing] = useState(false);
	const [refreshVersion, setRefreshVersion] = useState(0);
	const [loadError, setLoadError] = useState(false);
	const [savedNotice, setSavedNotice] = useState<string | null>(null);

	useEffect(() => {
		let requestId = 0;
		const refreshAuth = async () => {
			const current = ++requestId;
			const authorized = await checkAdmin().catch(() => false);
			if (current === requestId) setIsAdmin(authorized);
		};
		const onAuthUpdate = (event: Event) => {
			++requestId;
			setIsAdmin(false);
			if ((event as CustomEvent).detail?.authenticated !== false) {
				void refreshAuth();
			}
		};
		void refreshAuth();
		window.addEventListener("auth:state:updated", onAuthUpdate);
		window.addEventListener("focus", refreshAuth);
		return () => {
			++requestId;
			window.removeEventListener("auth:state:updated", onAuthUpdate);
			window.removeEventListener("focus", refreshAuth);
		};
	}, []);

	useEffect(() => {
		let cancelled = false;
		if (!initialMarket) {
			setLoading(true);
		}
		setLoadError(false);

		Promise.all([
			initialMarket
				? Promise.resolve(initialMarket)
				: fetch("/api/utils/stock-data", { cache: "no-store" }).then((r) => {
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
	}, [initialMarket]);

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

	const handleRefresh = async () => {
		if (refreshing) return;
		setRefreshing(true);
		setLoadError(false);
		try {
			const [marketRes, scanRes, researchRes] = await Promise.all([
				fetch("/api/utils/stock-data?refresh=true", { cache: "no-store" }).then(
					(r) => {
						if (!r.ok) throw new Error("Failed to refresh stock data");
						return r.json() as Promise<MarketDataResponse>;
					},
				),
				fetch("/api/utils/stock-data?view=swing", { cache: "no-store" })
					.then((r) => (r.ok ? (r.json() as Promise<SwingScanResponse>) : null))
					.catch(() => null),
				fetch(
					`/api/utils/stock-research?ticker=${encodeURIComponent(normalizedTicker)}`,
					{ cache: "no-store" },
				)
					.then((r) =>
						r.ok ? (r.json() as Promise<ResearchEvidenceResponse>) : null,
					)
					.catch(() => null),
			]);
			setMarket(marketRes);
			setScan(scanRes);
			if (researchRes) setResearch(researchRes);
			setRefreshVersion((v) => v + 1);
		} catch {
			setLoadError(true);
		} finally {
			setRefreshing(false);
		}
	};

	const stockSession =
		market.metadata?.stockEvidence?.asOf?.slice(0, 10) ?? null;

	return (
		<main className="min-h-[100dvh] overflow-x-clip bg-slate-50/80 pt-6 sm:pt-8 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] sm:pb-32 px-4 sm:px-6 lg:px-8">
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

					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							onClick={() => void handleRefresh()}
							disabled={refreshing}
							aria-label={`Refresh ${normalizedTicker} market data`}
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-700"
						>
							<RefreshCw
								aria-hidden="true"
								className={`size-4 ${refreshing ? "animate-spin" : ""}`}
							/>
							<span>{refreshing ? "Refreshing..." : "Refresh"}</span>
						</button>
						<Link
							href="/utils/stock-explorer"
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 !no-underline"
						>
							<ArrowLeft aria-hidden="true" className="size-4" />
							<span>All stocks</span>
						</Link>
					</div>
				</div>

				{savedNotice && (
					<div
						role="status"
						className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-800 shadow-xs"
					>
						<span>{savedNotice}</span>
						<Link
							href="/utils/stock-explorer?tab=simulator"
							className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-3.5 text-xs font-semibold !text-white hover:bg-slate-800 !no-underline"
						>
							Open Paper Simulator
						</Link>
					</div>
				)}

				{loading ? (
					<div
						role="status"
						aria-label={`Loading ${normalizedTicker} analysis`}
						className="space-y-5 animate-pulse motion-reduce:animate-none"
					>
						<div className="h-44 rounded-3xl border border-slate-200/80 bg-white" />
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
							<div className="lg:col-span-7 space-y-5">
								<div className="h-80 rounded-2xl border border-slate-200/80 bg-white" />
								<div className="h-80 rounded-2xl border border-slate-200/80 bg-white" />
							</div>
							<div className="lg:col-span-5 space-y-5">
								<div className="h-96 rounded-2xl border border-slate-200/80 bg-white" />
								<div className="h-48 rounded-2xl border border-slate-200/80 bg-white" />
							</div>
						</div>
					</div>
				) : loadError || !stock ? (
					<section className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs space-y-3">
						<h1 className="text-xl! font-bold text-slate-900 leading-tight">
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
						key={`${stock.StockCode}-${refreshVersion}`}
						stock={stock}
						layout="page"
						isAdmin={isAdmin}
						availableStocks={processed}
						stockSession={stockSession}
						swingCandidate={swingCandidate}
						initialResearch={research}
						compassCondition={scan?.compassCondition ?? null}
						compassBridge={market.compassBridge ?? null}
						onSelectStock={handleSelectStock}
						onSimulateTrade={
							isAdmin
								? (stockWithPlan) => {
										setSavedNotice(null);
										openAddPickModal(stockWithPlan);
									}
								: undefined
						}
						titleId="page-stock-title"
					/>
				)}
			</div>

			{isAdmin && (
				<StockpickModal
					isOpen={isPickModalOpen}
					onClose={closePickModal}
					pickToEdit={pickToEdit}
					stockToSimulate={stockToSimulate}
					availableStocks={processed}
					compassBridge={market.compassBridge}
					onSave={async (data, request) => {
						const err = data.id
							? await updateStockPick(data.id, data, request)
							: await addStockPick(data, request);
						if (!err) {
							setSavedNotice(
								`Saved ${data.stockCode} paper entry (${data.quantityLots} lots at Rp ${Math.round(data.buyPrice).toLocaleString("id-ID")}).`,
							);
						}
						return err;
					}}
				/>
			)}
		</main>
	);
}

export default function StockDetailPageView({
	ticker,
	initialMarket = null,
	initialResearch = null,
}: {
	ticker: string;
	initialMarket?: MarketDataResponse | null;
	initialResearch?: ResearchEvidenceResponse | null;
}) {
	return (
		<ScreenerProvider>
			<StockDetailPageContent
				ticker={ticker}
				initialMarket={initialMarket}
				initialResearch={initialResearch}
			/>
		</ScreenerProvider>
	);
}
