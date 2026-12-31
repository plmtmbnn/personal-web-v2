"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, RefreshCw } from "lucide-react";
import { checkAdmin } from "@/features/auth/actions";
import { listCryptoPicksAction } from "../../actions/server-actions";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoPick,
	CryptoReplayOutcome,
	CryptoResearch,
	CryptoScanResponse,
	CryptoTradePlan,
} from "../../types";
import { normalizeCryptoSymbol } from "../../utils/formatters";
import CryptoPickModal from "../simulator/CryptoPickModal";
import CryptoAnalystView from "./CryptoAnalystView";

interface SingleCryptoResearchResponse {
	asset: CryptoAsset;
	research: CryptoResearch;
	replayOutcomes: CryptoReplayOutcome[];
	compassCondition: CryptoCompassCondition | null;
}

export function CryptoDetailSkeleton() {
	return (
		<main
			role="status"
			aria-label="Loading crypto asset analysis"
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

export default function CryptoDetailPageView({
	symbol,
	initialDetail = null,
	initialScan = null,
}: {
	symbol: string;
	initialDetail?: SingleCryptoResearchResponse | null;
	initialScan?: CryptoScanResponse | null;
}) {
	const router = useRouter();
	const normalizedSymbol = normalizeCryptoSymbol(symbol);

	const [isAdmin, setIsAdmin] = useState(false);
	const [detail, setDetail] = useState<SingleCryptoResearchResponse | null>(
		initialDetail,
	);
	const [scan, setScan] = useState<CryptoScanResponse | null>(initialScan);
	const [loading, setLoading] = useState(!initialDetail);
	const [notFoundError, setNotFoundError] = useState(false);
	const [loadError, setLoadError] = useState(false);
	const [refreshError, setRefreshError] = useState<string | null>(null);
	const [retryToken, setRetryToken] = useState(0);
	const [refreshToken, setRefreshToken] = useState(0);
	const [refreshing, setRefreshing] = useState(false);
	const [accountEquityUsd, setAccountEquityUsd] = useState(5000);
	const [existingPicks, setExistingPicks] = useState<CryptoPick[]>([]);
	const [picksError, setPicksError] = useState<string | null>(null);
	const [modalOpen, setModalOpen] = useState(false);
	const [planToSimulate, setPlanToSimulate] = useState<CryptoTradePlan | null>(
		null,
	);
	const [savedNotice, setSavedNotice] = useState<string | null>(null);

	useEffect(() => {
		try {
			const storedEq = Number(
				window.localStorage.getItem("crypto-explorer:equity-usd"),
			);
			if (Number.isFinite(storedEq) && storedEq >= 100) {
				setAccountEquityUsd(storedEq);
			}
		} catch {
			// Ignore storage errors
		}
	}, []);

	useEffect(() => {
		if (!isAdmin || !modalOpen) return;
		setPicksError(null);
		listCryptoPicksAction()
			.then((res) => {
				if (Array.isArray(res.picks)) setExistingPicks(res.picks);
				if (res.error) setPicksError(res.error);
			})
			.catch(() => {
				setPicksError(
					"Could not load existing positions for portfolio heat check.",
				);
			});
	}, [isAdmin, modalOpen]);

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

	const triggerRetry = useCallback(() => {
		setRetryToken((prev) => prev + 1);
	}, []);

	const triggerRefresh = useCallback(() => {
		setRefreshing(true);
		setRefreshToken((prev) => prev + 1);
	}, []);

	useEffect(() => {
		if (
			retryToken === 0 &&
			refreshToken === 0 &&
			initialDetail &&
			initialDetail.asset.symbol.toUpperCase() === normalizedSymbol
		) {
			setDetail(initialDetail);
			if (initialScan) setScan(initialScan);
			setLoading(false);
			setNotFoundError(false);
			setLoadError(false);
			return;
		}
		if (!normalizedSymbol) {
			setLoading(false);
			setRefreshing(false);
			setNotFoundError(true);
			setLoadError(false);
			return;
		}

		let cancelled = false;
		if (refreshToken === 0) setLoading(true);
		setNotFoundError(false);
		setLoadError(false);
		setRefreshError(null);

		const refreshQuery = refreshToken > 0 ? "&refresh=1" : "";
		Promise.all([
			fetch(
				`/api/utils/crypto-research?symbol=${encodeURIComponent(normalizedSymbol)}${refreshQuery}`,
				{ cache: "no-store" },
			).then(async (res) => {
				if (res.status === 404 || res.status === 400) {
					return { status: "not_found" as const, data: null };
				}
				if (!res.ok) {
					return { status: "error" as const, data: null };
				}
				return {
					status: "ok" as const,
					data: (await res.json()) as SingleCryptoResearchResponse,
				};
			}),
			initialScan && refreshToken === 0
				? Promise.resolve(initialScan)
				: fetch(`/api/utils/crypto-data${refreshToken > 0 ? "?refresh=1" : ""}`)
						.then((res) =>
							res.ok ? (res.json() as Promise<CryptoScanResponse>) : null,
						)
						.catch(() => null),
		])
			.then(([detailResult, scanRes]) => {
				if (cancelled) return;
				if (detailResult.status === "not_found") {
					setNotFoundError(true);
					setDetail(null);
				} else if (detailResult.status === "error" || !detailResult.data) {
					if (refreshToken === 0) {
						setLoadError(true);
						setDetail(null);
					} else {
						setRefreshError(
							"Could not refresh live crypto research. Showing last loaded snapshot.",
						);
					}
				} else {
					setDetail(detailResult.data);
				}
				if (scanRes && Array.isArray(scanRes.assets)) setScan(scanRes);
			})
			.catch(() => {
				if (cancelled) return;
				if (refreshToken === 0) setLoadError(true);
				else {
					setRefreshError(
						"Could not refresh live crypto research. Showing last loaded snapshot.",
					);
				}
			})
			.finally(() => {
				if (!cancelled) {
					setLoading(false);
					setRefreshing(false);
				}
			});

		return () => {
			cancelled = true;
		};
	}, [normalizedSymbol, initialDetail, initialScan, retryToken, refreshToken]);

	const candidate =
		scan?.candidates?.find((c) => c.symbol === normalizedSymbol) ??
		scan?.developing?.find((d) => d.symbol === normalizedSymbol) ??
		null;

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
							className="size-3.5 text-slate-500"
						/>
						<Link
							href="/utils"
							className="hidden min-h-11 items-center hover:text-slate-900 sm:inline-flex !no-underline"
						>
							Utilities
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="hidden size-3.5 text-slate-500 sm:block"
						/>
						<Link
							href="/utils/crypto-explorer"
							className="inline-flex min-h-11 items-center hover:text-slate-900 !no-underline"
						>
							Crypto Swing Explorer
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="size-3.5 text-slate-500"
						/>
						<span aria-current="page" className="font-semibold text-slate-900">
							{normalizedSymbol || "Symbol"}
						</span>
					</nav>

					<div className="flex items-center gap-2">
						{detail && (
							<button
								type="button"
								disabled={refreshing}
								onClick={triggerRefresh}
								className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
							>
								<RefreshCw
									aria-hidden="true"
									className={`size-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
								/>
								<span>{refreshing ? "Refreshing" : "Refresh"}</span>
							</button>
						)}
						<Link
							href="/utils/crypto-explorer"
							className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 !no-underline"
						>
							<ArrowLeft aria-hidden="true" className="size-4" />
							<span>All coins</span>
						</Link>
					</div>
				</div>

				{refreshError && (
					<div
						role="alert"
						className="rounded-2xl border border-rose-200/80 bg-rose-50/45 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-950 shadow-xs"
					>
						<span>{refreshError}</span>
						<button
							type="button"
							onClick={triggerRefresh}
							className="inline-flex min-h-11 items-center rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
						>
							Retry
						</button>
					</div>
				)}

				{savedNotice && (
					<div
						role="status"
						className="rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-800 shadow-xs"
					>
						<span>{savedNotice}</span>
						<Link
							href="/utils/crypto-explorer?tab=simulator"
							className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-3.5 text-xs font-semibold !text-white hover:bg-slate-800 !no-underline"
						>
							Open Paper Simulator
						</Link>
					</div>
				)}

				{loading ? (
					<div
						role="status"
						aria-label={`Loading ${normalizedSymbol} crypto analysis`}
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
				) : loadError ? (
					<section className="mx-auto max-w-lg rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3">
						<h1 className="text-xl! font-bold text-slate-900 leading-tight">
							Crypto spot data is temporarily unavailable
						</h1>
						<p className="text-sm text-slate-600">
							Unable to load live spot telemetry for {normalizedSymbol} right
							now.
						</p>
						<div className="pt-2 flex flex-wrap items-center justify-center gap-3">
							<button
								type="button"
								onClick={triggerRetry}
								className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
							>
								Retry
							</button>
							<Link
								href="/utils/crypto-explorer"
								className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50 !no-underline"
							>
								Back to Crypto Explorer
							</Link>
						</div>
					</section>
				) : notFoundError || !detail ? (
					<section className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs space-y-3">
						<h1 className="text-xl! font-bold text-slate-900 leading-tight">
							Symbol {normalizedSymbol || "requested"} was not found
						</h1>
						<p className="text-sm text-slate-600">
							Only non-stablecoin, non-wrapped USDT spot pairs on Binance Vision
							are eligible for 1x spot swing analysis.
						</p>
						<div className="pt-2">
							<Link
								href="/utils/crypto-explorer"
								className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold !text-white hover:bg-slate-800 !no-underline"
							>
								Back to Crypto Explorer
							</Link>
						</div>
					</section>
				) : (
					<CryptoAnalystView
						key={detail.asset.symbol}
						asset={detail.asset}
						research={detail.research}
						replayOutcomes={detail.replayOutcomes}
						candidate={candidate}
						compassCondition={detail.compassCondition}
						availableAssets={scan?.assets ?? [detail.asset]}
						onSelectSymbol={(nextSym) =>
							router.push(
								`/utils/crypto-explorer/${encodeURIComponent(nextSym)}`,
							)
						}
						onSimulateTrade={
							isAdmin
								? (_asset, plan) => {
										setSavedNotice(null);
										setPlanToSimulate(plan);
										setModalOpen(true);
									}
								: undefined
						}
					/>
				)}
			</div>

			{isAdmin && detail && (
				<CryptoPickModal
					isOpen={modalOpen}
					onClose={() => setModalOpen(false)}
					assetToSimulate={detail.asset}
					planToSimulate={planToSimulate}
					availableAssets={scan?.assets ?? [detail.asset]}
					existingPicks={existingPicks}
					picksError={picksError}
					compassCondition={detail.compassCondition}
					accountEquityUsd={accountEquityUsd}
					onSaved={(pick) =>
						setSavedNotice(
							`Recorded ${pick.symbol} spot paper position at $${pick.buyPrice}.`,
						)
					}
				/>
			)}
		</main>
	);
}
