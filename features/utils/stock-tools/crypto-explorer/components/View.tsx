"use client";

import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	AlertTriangle,
	ArrowUpDown,
	BookmarkPlus,
	Compass,
	Plus,
	RefreshCw,
	Search,
	TrendingUp,
} from "lucide-react";
import UtilHeader from "@/features/utils/components/UtilHeader";
import { listCryptoPicksAction } from "../actions/server-actions";
import type {
	CryptoAsset,
	CryptoPick,
	CryptoScanResponse,
	CryptoSwingCandidate,
	CryptoTradePlan,
} from "../types";
import { fmtCompactUsd, fmtSignedPct, fmtUsdPrice } from "../utils/formatters";
import CryptoPickModal from "./simulator/CryptoPickModal";
import CryptoSimulatorView from "./simulator/CryptoSimulatorView";

type SortColumn =
	"quality" | "volume" | "change" | "rs" | "taker" | "funding" | "float";

function CandidateSparkline({
	points,
}: {
	points: CryptoSwingCandidate["chart"];
}) {
	if (points.length < 2) return null;
	const closes = points.map((p) => p.close);
	const min = Math.min(...closes);
	const max = Math.max(...closes);
	const span = Math.max(max - min, min * 0.01, 0.0001);
	const w = 220;
	const h = 52;

	const toPath = (vals: Array<number | null>) => {
		const parts: string[] = [];
		vals.forEach((v, idx) => {
			if (v == null) return;
			const x = (idx / (points.length - 1)) * w;
			const y = h - ((v - min) / span) * (h - 8) - 4;
			parts.push(
				`${parts.length === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`,
			);
		});
		return parts.join(" ");
	};

	const closePath = toPath(closes);
	const emaPath = toPath(points.map((p) => p.ema21));

	return (
		<svg
			viewBox={`0 0 ${w} ${h}`}
			aria-hidden="true"
			className="w-full h-14 rounded-xl bg-slate-50 border border-slate-200/60 p-1"
		>
			{emaPath && (
				<path
					d={emaPath}
					fill="none"
					className="stroke-slate-400"
					strokeWidth="1.25"
					strokeDasharray="3 3"
				/>
			)}
			<path
				d={closePath}
				fill="none"
				className="stroke-slate-900"
				strokeWidth="1.75"
				strokeLinecap="round"
			/>
		</svg>
	);
}

export function CryptoExplorerSkeleton() {
	return (
		<main
			role="status"
			aria-label="Loading Crypto Swing Explorer"
			className="min-h-[100dvh] bg-slate-50/80 pt-24 sm:pt-32 pb-[max(8rem,calc(env(safe-area-inset-bottom,0px)+7rem))] sm:pb-36 px-4 sm:px-6 lg:px-8"
		>
			<div className="max-w-7xl mx-auto space-y-6 animate-pulse motion-reduce:animate-none">
				<div className="h-36 rounded-3xl border border-slate-200/80 bg-white" />
				<div className="h-14 rounded-2xl border border-slate-200/80 bg-white" />
				<div className="h-56 rounded-3xl border border-slate-200/80 bg-white" />
				<div className="h-96 rounded-3xl border border-slate-200/80 bg-white" />
			</div>
		</main>
	);
}

function TableHeaderHint({
	id,
	hint,
	align = "right",
	children,
}: {
	id: string;
	hint: string;
	align?: "left" | "right";
	children: ReactNode;
}) {
	return (
		<div className="relative inline-flex items-center group">
			{children}
			<span
				id={id}
				role="tooltip"
				className={`pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity duration-150 absolute top-full z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-[11px] font-normal leading-snug text-slate-700 shadow-lg whitespace-normal ${
					align === "left" ? "left-0" : "right-0"
				}`}
			>
				{hint}
			</span>
		</div>
	);
}

export default function CryptoExplorerView({
	initialScan = null,
}: {
	initialScan?: CryptoScanResponse | null;
}) {
	const router = useRouter();
	const [tab, setTab] = useState<"scanner" | "simulator">("scanner");
	const [scan, setScan] = useState<CryptoScanResponse | null>(initialScan);
	const [loading, setLoading] = useState(!initialScan);
	const [refreshing, setRefreshing] = useState(false);
	const [scanError, setScanError] = useState(false);

	const [picks, setPicks] = useState<CryptoPick[]>([]);
	const [isAdmin, setIsAdmin] = useState(false);
	const [cloudError, setCloudError] = useState<string | null>(null);
	const [accountEquityUsd, setAccountEquityUsd] = useState(5000);

	const [searchQuery, setSearchQuery] = useState("");
	const [playbookFilter, setPlaybookFilter] = useState<
		"all" | "confirmed" | "developing" | "blocked"
	>("all");
	const [sortCol, setSortCol] = useState<SortColumn>("quality");
	const [sortDesc, setSortDesc] = useState(true);
	const [directLookupTicker, setDirectLookupTicker] = useState("");

	const [modalOpen, setModalOpen] = useState(false);
	const [assetToSimulate, setAssetToSimulate] = useState<CryptoAsset | null>(
		null,
	);
	const [planToSimulate, setPlanToSimulate] = useState<CryptoTradePlan | null>(
		null,
	);

	const loadScan = useCallback(async (force = false) => {
		if (force) setRefreshing(true);
		else setLoading(true);
		setScanError(false);

		try {
			const res = await fetch(
				`/api/utils/crypto-data${force ? "?refresh=1" : ""}`,
				{ cache: "no-store" },
			);
			if (!res.ok) throw new Error("Scan failed");
			const data = (await res.json()) as CryptoScanResponse;
			setScan(data);
		} catch {
			setScanError(true);
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, []);

	const loadPicks = useCallback(async () => {
		const res = await listCryptoPicksAction();
		setPicks(res.picks);
		setIsAdmin(res.isAdmin);
		setCloudError(res.error ?? null);
	}, []);

	const switchTab = useCallback((next: "scanner" | "simulator") => {
		setTab(next);
		const url = new URL(window.location.href);
		if (next === "simulator") url.searchParams.set("tab", "simulator");
		else url.searchParams.delete("tab");
		window.history.replaceState(null, "", url.pathname + url.search);
	}, []);

	useEffect(() => {
		const paramTab = new URLSearchParams(window.location.search).get("tab");
		if (paramTab === "simulator") setTab("simulator");
		try {
			const storedEq = Number(
				window.localStorage.getItem("crypto-explorer:equity-usd"),
			);
			if (Number.isFinite(storedEq) && storedEq >= 100) {
				setAccountEquityUsd(storedEq);
			}
		} catch {
			// Ignore storage access errors
		}
		if (!initialScan) loadScan(false);
		loadPicks();
	}, [initialScan, loadScan, loadPicks]);

	const handleChangeEquityUsd = useCallback((val: number) => {
		setAccountEquityUsd(val);
		try {
			window.localStorage.setItem("crypto-explorer:equity-usd", String(val));
		} catch {
			// Ignore storage errors
		}
	}, []);

	const filteredAssets = useMemo(() => {
		const list = scan?.assets ?? [];
		const q = searchQuery.trim().toUpperCase();

		return list
			.filter((a) => {
				if (playbookFilter === "confirmed" && a.setupState !== "confirmed") {
					return false;
				}
				if (playbookFilter === "developing" && a.setupState !== "developing") {
					return false;
				}
				if (
					playbookFilter === "blocked" &&
					a.setupState !== "vetoed" &&
					a.setupState !== "extended"
				) {
					return false;
				}
				if (!q) return true;
				return (
					a.symbol.toUpperCase().includes(q) ||
					a.name.toUpperCase().includes(q) ||
					a.category.toUpperCase().includes(q)
				);
			})
			.sort((a, b) => {
				const val = (item: CryptoAsset) => {
					switch (sortCol) {
						case "quality":
							return item.qualityScore;
						case "volume":
							return item.quoteVolume24hUsd;
						case "change":
							return item.change24hPct;
						case "rs":
							return item.rsVsBtc30dPct ?? -999;
						case "taker":
							return item.spotTakerBuy24hPct ?? 50;
						case "funding":
							return item.fundingRate8hPct ?? 0;
						case "float":
							return item.mcapToFdvRatio ?? 0;
					}
				};
				const diff = val(a) - val(b);
				return sortDesc ? -diff : diff;
			});
	}, [scan?.assets, searchQuery, playbookFilter, sortCol, sortDesc]);

	const toggleSort = (col: SortColumn) => {
		if (sortCol === col) setSortDesc((prev) => !prev);
		else {
			setSortCol(col);
			setSortDesc(true);
		}
	};

	const openSimulateCandidate = (cand: CryptoSwingCandidate) => {
		const asset = scan?.assets.find((a) => a.symbol === cand.symbol) ?? null;
		setAssetToSimulate(asset);
		setPlanToSimulate({
			playbook: cand.playbook,
			entryLow: cand.entryLow,
			entryHigh: cand.entryHigh,
			stopLoss: cand.stop,
			stopLossPct: cand.stopPct,
			target1: cand.target,
			target1Pct: cand.targetPct,
			netRr: cand.netRAtEntryHigh,
			isTradable: true,
			note: `${cand.playbookLabel} (${cand.netRAtEntryHigh}R net after 0.30% spot friction)`,
		});
		setModalOpen(true);
	};

	const handleDirectLookup = (e: React.FormEvent) => {
		e.preventDefault();
		const clean = directLookupTicker.trim().toUpperCase().replace(/USDT$/, "");
		if (/^[A-Z0-9]{2,12}$/.test(clean)) {
			router.push(`/utils/crypto-explorer/${encodeURIComponent(clean)}`);
		}
	};

	if (loading && !scan) {
		return <CryptoExplorerSkeleton />;
	}

	const compass = scan?.compassCondition ?? null;
	const breadth = scan?.breadth;
	const replay = scan?.replay;

	return (
		<main className="min-h-[100dvh] overflow-x-clip bg-slate-50/80 pt-24 sm:pt-32 pb-[max(8rem,calc(env(safe-area-inset-bottom,0px)+7rem))] sm:pb-36 px-4 sm:px-6 lg:px-8">
			<div className="max-w-7xl mx-auto space-y-6">
				<UtilHeader
					title="Crypto Swing Explorer"
					description="1x spot Dual-Playbook swing scanner (VCP Breakouts & HTF Support Reclaims) filtered by ALT/BTC relative strength, spot taker CVD, perpetual funding crowd, and FDV float overhang."
					icon={TrendingUp}
					category={{ color: "amber" }}
					actions={
						<div className="flex flex-wrap items-center gap-2">
							{isAdmin && (
								<button
									type="button"
									onClick={() => {
										setAssetToSimulate(scan?.assets[0] ?? null);
										setPlanToSimulate(null);
										setModalOpen(true);
									}}
									className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
								>
									<Plus aria-hidden="true" className="size-4" />
									<span>New Pick</span>
								</button>
							)}
							<button
								type="button"
								disabled={refreshing}
								onClick={() => loadScan(true)}
								className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
							>
								<RefreshCw
									aria-hidden="true"
									className={`size-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
								/>
								<span>{refreshing ? "Scanning" : "Refresh"}</span>
							</button>
						</div>
					}
				/>

				<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xs">
					<div
						role="tablist"
						aria-label="Crypto Explorer workstations"
						className="flex flex-wrap items-center gap-1.5"
					>
						{(
							[
								[
									"scanner",
									`Swing Scanner & Screener (${scan?.universeCount ?? 0})`,
								],
								[
									"simulator",
									`Paper Simulator & Journal (${picks.filter((p) => p.status === "active").length})`,
								],
							] as const
						).map(([key, label]) => {
							const isSelected = tab === key;
							return (
								<button
									key={key}
									id={`crypto-tab-${key}`}
									type="button"
									role="tab"
									aria-selected={isSelected}
									aria-controls={`crypto-panel-${key}`}
									tabIndex={isSelected ? 0 : -1}
									onClick={() => switchTab(key)}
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
											e.key === "Home" ||
											(e.key !== "End" && key === "simulator")
												? "scanner"
												: "simulator";
										switchTab(next);
										document.getElementById(`crypto-tab-${next}`)?.focus();
									}}
									className={`min-h-11 px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
										isSelected
											? "bg-slate-900 text-white"
											: "text-slate-700 hover:bg-slate-100"
									}`}
								>
									{label}
								</button>
							);
						})}
					</div>

					<form
						onSubmit={handleDirectLookup}
						className="flex items-center gap-1.5 w-full sm:w-auto"
					>
						<div className="relative flex-1 sm:w-56">
							<Search
								aria-hidden="true"
								className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-500 z-10"
							/>
							<input
								type="text"
								value={directLookupTicker}
								onChange={(e) => setDirectLookupTicker(e.target.value)}
								placeholder="Inspect any USDT symbol..."
								aria-label="Inspect any Binance USDT symbol"
								className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-base sm:text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-slate-500"
							/>
						</div>
						<button
							type="submit"
							className="min-h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
						>
							Inspect
						</button>
					</form>
				</div>

				{scanError && (
					<div
						role="alert"
						className="rounded-2xl border border-rose-200/80 bg-rose-50/45 p-4 text-sm text-rose-950 shadow-xs"
					>
						Crypto market feeds could not be loaded. Click Refresh to retry.
					</div>
				)}

				{tab === "simulator" ? (
					<div
						id="crypto-panel-simulator"
						role="tabpanel"
						aria-labelledby="crypto-tab-simulator"
					>
						<CryptoSimulatorView
							picks={picks}
							assets={scan?.assets ?? []}
							isAdmin={isAdmin}
							cloudError={cloudError}
							accountEquityUsd={accountEquityUsd}
							compassState={compass?.state ?? null}
							breadthAboveSma50Pct={
								breadth && breadth.total > 0
									? (breadth.aboveSma50 / breadth.total) * 100
									: null
							}
							onChangeEquityUsd={handleChangeEquityUsd}
							onOpenNewPick={() => {
								setAssetToSimulate(scan?.assets[0] ?? null);
								setPlanToSimulate(null);
								setModalOpen(true);
							}}
							onPicksUpdated={loadPicks}
						/>
					</div>
				) : (
					<div
						id="crypto-panel-scanner"
						role="tabpanel"
						aria-labelledby="crypto-tab-scanner"
						className="space-y-6"
					>
						<section
							aria-label="Crypto regime posture and market breadth"
							className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5"
						>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div className="flex items-center gap-3 min-w-0">
									<div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-700 flex items-center justify-center shrink-0">
										<Compass aria-hidden="true" className="size-4" />
									</div>
									<div className="min-w-0">
										<h2 className="text-base! font-bold text-slate-900 leading-snug break-words">
											Crypto regime posture &amp; BTC beta edge
										</h2>
										<p className="text-xs text-slate-600 mt-0.5 break-words">
											{compass
												? compass.headline
												: "Live spot breadth and 20-day Dual-Playbook forward replay"}
										</p>
									</div>
								</div>

								<Link
									href="/investment"
									className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 !no-underline shrink-0"
								>
									Open Investment Compass
								</Link>
							</div>

							<dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4 border-t border-slate-100 tabular-nums">
								<div className="min-w-0 space-y-1 lg:pr-4 lg:border-r lg:border-slate-100">
									<dt className="text-xs font-medium text-slate-600">
										Compass Crypto mandate
									</dt>
									<dd className="text-lg font-bold text-slate-900 leading-tight">
										{compass
											? `${compass.stateLabel} (${compass.score}/100)`
											: "Unavailable"}
									</dd>
									<dd className="text-xs text-slate-600">
										{compass?.isTradingLocked ? (
											<span className="font-semibold text-rose-700">
												0% new swing risk (locked)
											</span>
										) : compass ? (
											`${compass.riskPerTradePct.toFixed(2)}% max risk per trade`
										) : (
											"Standard 1x spot"
										)}
									</dd>
								</div>

								<div className="min-w-0 space-y-1 lg:pr-4 lg:border-r lg:border-slate-100">
									<dt className="text-xs font-medium text-slate-600">
										BTC dominance gate
									</dt>
									<dd className="flex items-baseline gap-2 flex-wrap">
										<span className="text-lg font-bold text-slate-900 leading-tight">
											{compass?.btcDominancePct != null
												? `${compass.btcDominancePct.toFixed(1)}%`
												: "Unavailable"}
										</span>
										{compass && (
											<span
												className={`text-xs font-semibold ${
													compass.isAltcoinGateClosed
														? "text-amber-800"
														: "text-emerald-700"
												}`}
											>
												{compass.isAltcoinGateClosed
													? "Top-RS alts only"
													: "Open"}
											</span>
										)}
									</dd>
									<dd className="text-xs text-slate-600">
										Ceiling {(compass?.altcoinBtcDominanceMax ?? 59).toFixed(1)}
										%
										{compass?.mvrvRatio != null
											? `, MVRV ${compass.mvrvRatio.toFixed(2)}`
											: ""}
									</dd>
								</div>

								<div className="min-w-0 space-y-1.5 lg:pr-4 lg:border-r lg:border-slate-100">
									<dt className="text-xs font-medium text-slate-600">
										Universe trend breadth
									</dt>
									<dd className="text-lg font-bold text-slate-900 leading-tight">
										{breadth
											? `${breadth.aboveSma50}/${breadth.total} > SMA50`
											: "0/0"}
									</dd>
									{breadth && breadth.total > 0 && (
										<>
											<dd
												aria-hidden="true"
												className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
											>
												<div
													style={{
														width: `${Math.round((breadth.aboveSma50 / breadth.total) * 100)}%`,
													}}
													className={`h-full rounded-full ${
														breadth.aboveSma50 / breadth.total >= 0.5
															? "bg-emerald-600"
															: breadth.aboveSma50 / breadth.total >= 0.25
																? "bg-amber-600"
																: "bg-rose-600"
													}`}
												/>
											</dd>
											<dd className="text-xs text-slate-600 space-y-0.5">
												<div>
													{breadth.aboveSma200}/{breadth.total} &gt; SMA200,{" "}
													{breadth.outperformingBtc30d} beat BTC
												</div>
												{(breadth.breadthThrustPp != null ||
													breadth.positive30dPct != null) && (
													<div>
														{breadth.breadthThrustPp != null
															? `Thrust ${breadth.breadthThrustPp > 0 ? "+" : ""}${breadth.breadthThrustPp}pp`
															: ""}
														{breadth.breadthThrustPp != null &&
														breadth.positive30dPct != null
															? ", "
															: ""}
														{breadth.positive30dPct != null
															? `${breadth.positive30dPct}% +30D`
															: ""}
													</div>
												)}
											</dd>
										</>
									)}
								</div>

								<div className="min-w-0 space-y-1">
									<dt className="text-xs font-medium text-slate-600">
										20D paper replay edge
									</dt>
									<dd className="text-lg font-bold text-slate-900 leading-tight">
										{replay && replay.winRatePct != null
											? `${replay.winRatePct}% win (${replay.avgNetR != null && replay.avgNetR > 0 ? "+" : ""}${replay.avgNetR}R)`
											: "No triggers in 20D"}
									</dd>
									{replay && (
										<dd className="text-xs text-slate-600 space-y-0.5">
											<div>
												{replay.totalSignals} signals
												{replay.insufficientSample && replay.totalSignals > 0
													? " (<15 sample)"
													: ""}
												{replay.profitFactor != null
													? `, PF ${replay.profitFactor}`
													: ""}
												{replay.btcBenchmarkReturnPct != null
													? `, BTC ${fmtSignedPct(replay.btcBenchmarkReturnPct)}`
													: ""}
												{replay.throttleMultiplier === 0.5
													? " (0.5x throttle)"
													: ""}
											</div>
											{replay.byPlaybook &&
												(replay.byPlaybook.vcp_breakout.count > 0 ||
													replay.byPlaybook.support_reclaim.count > 0) && (
													<div>
														VCP{" "}
														{replay.byPlaybook.vcp_breakout.winRatePct != null
															? `${replay.byPlaybook.vcp_breakout.winRatePct}% (${replay.byPlaybook.vcp_breakout.count})`
															: "---"}
														, Reclaim{" "}
														{replay.byPlaybook.support_reclaim.winRatePct !=
														null
															? `${replay.byPlaybook.support_reclaim.winRatePct}% (${replay.byPlaybook.support_reclaim.count})`
															: "---"}
													</div>
												)}
										</dd>
									)}
								</div>
							</dl>
						</section>

						<section
							aria-label="Confirmed 1x spot swing shortlist"
							className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4"
						>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div>
									<h2 className="text-base font-bold text-slate-900">
										Confirmed swing setups ({scan?.candidates.length ?? 0})
									</h2>
									<p className="text-xs text-slate-600">
										Verified VCP Breakouts and HTF Support Reclaims offering
										&gt;= 2.0R net after 0.30% spot fees
									</p>
								</div>
							</div>

							{compass?.isTradingLocked && (
								<div className="rounded-2xl border border-amber-200/80 bg-amber-50/45 p-3.5 text-xs text-amber-950">
									<strong>Counter-regime caution:</strong> Investment Compass
									Crypto is in <strong>{compass.stateLabel}</strong> capital
									protection mode (0% live swing risk). Use confirmed setups for
									study only.
								</div>
							)}

							{!scan || scan.candidates.length === 0 ? (
								<div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-6 text-center space-y-1">
									<p className="text-sm font-semibold text-slate-800">
										No confirmed 2R+ setups on the current UTC bar
									</p>
									<p className="text-xs text-slate-600">
										No scanned spot pairs currently pass the 2.0R breakout,
										funding, and volume gates. Check the developing watchlist
										below.
									</p>
								</div>
							) : (
								<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
									{scan.candidates.map((cand) => (
										<div
											key={cand.symbol}
											className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-3 tabular-nums"
										>
											<div className="space-y-2.5">
												<div className="flex items-start justify-between gap-2">
													<div>
														<div className="flex items-center gap-2 flex-wrap">
															<span className="text-base font-bold text-slate-900">
																{cand.symbol}
															</span>
															<span
																className={`rounded-lg px-2 py-0.5 text-xs font-semibold border ${
																	cand.playbook === "vcp_breakout"
																		? "bg-emerald-50 text-emerald-800 border-emerald-200"
																		: "bg-blue-50 text-blue-800 border-blue-200"
																}`}
															>
																{cand.playbookLabel}
															</span>
														</div>
														<p className="text-xs text-slate-600">
															{cand.name} ({cand.category})
														</p>
													</div>
													<span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
														{cand.qualityScore}/100
													</span>
												</div>

												<CandidateSparkline points={cand.chart} />

												<div className="grid grid-cols-1 min-[390px]:grid-cols-3 gap-2 text-xs">
													<div className="rounded-xl bg-slate-50 p-2 break-words">
														<span className="text-slate-600 block">
															Buy zone
														</span>
														<span className="font-bold text-slate-900">
															{cand.entryLow === cand.entryHigh
																? fmtUsdPrice(cand.entryHigh)
																: `${fmtUsdPrice(cand.entryLow)} - ${fmtUsdPrice(cand.entryHigh)}`}
														</span>
													</div>
													<div className="rounded-xl bg-rose-50/60 p-2">
														<span className="text-rose-800 block">Stop</span>
														<span className="font-bold text-rose-900">
															{fmtUsdPrice(cand.stop)}
														</span>
													</div>
													<div className="rounded-xl bg-emerald-50/60 p-2">
														<span className="text-emerald-800 block">
															Target ({cand.netRAtEntryHigh}R)
														</span>
														<span className="font-bold text-emerald-900">
															{fmtUsdPrice(cand.target)}
														</span>
													</div>
												</div>

												<div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
													<span>RVOL {cand.rvol30d.toFixed(2)}x</span>
													{cand.rsVsBtc30dPct != null &&
														cand.symbol !== "BTC" && (
															<span>
																RS vs BTC {fmtSignedPct(cand.rsVsBtc30dPct)}
															</span>
														)}
													{cand.fundingRate8hPct != null && (
														<span>
															8h Fund {cand.fundingRate8hPct > 0 ? "+" : ""}
															{cand.fundingRate8hPct.toFixed(3)}%
															{cand.fundingAprPct != null
																? ` (${cand.fundingAprPct > 0 ? "+" : ""}${cand.fundingAprPct.toFixed(1)}% APR)`
																: ""}
														</span>
													)}
												</div>
											</div>

											<div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
												<button
													type="button"
													onClick={() => openSimulateCandidate(cand)}
													className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
												>
													<BookmarkPlus
														aria-hidden="true"
														className="size-3.5"
													/>
													<span>Simulate</span>
												</button>
												<Link
													href={`/utils/crypto-explorer/${encodeURIComponent(cand.symbol)}`}
													className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 !no-underline"
												>
													Inspect thesis
												</Link>
											</div>
										</div>
									))}
								</div>
							)}
						</section>

						{scan && scan.developing.length > 0 && (
							<section
								aria-label="Developing crypto watchlist"
								className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-3"
							>
								<div>
									<h2 className="text-base font-bold text-slate-900">
										Developing watchlist ({scan.developing.length})
									</h2>
									<p className="text-xs text-slate-600">
										Coiling below breakout pivots or testing HTF support floors
									</p>
								</div>
								<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
									{scan.developing.map((dev) => (
										<Link
											key={dev.symbol}
											href={`/utils/crypto-explorer/${encodeURIComponent(dev.symbol)}`}
											className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 hover:bg-slate-100/70 transition-colors space-y-1.5 !no-underline tabular-nums"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="text-sm font-bold text-slate-900">
													{dev.symbol}{" "}
													<span
														className={`text-xs font-medium ${
															dev.isIntradayTrigger
																? "text-amber-700"
																: "text-blue-700"
														}`}
													>
														({dev.playbookLabel})
													</span>
												</span>
												<span className="text-xs font-semibold text-slate-700">
													{fmtUsdPrice(dev.close)}
												</span>
											</div>
											<p className="text-xs text-slate-600">
												Trigger {fmtUsdPrice(dev.triggerLevel)} (
												{dev.distanceToTriggerPct}% away) | Score{" "}
												{dev.qualityScore}/100
											</p>
										</Link>
									))}
								</div>
							</section>
						)}

						<section
							aria-label="Liquid crypto universe screening table"
							className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4"
						>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div className="relative flex-1 min-w-[220px] max-w-sm">
									<Search
										aria-hidden="true"
										className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-500 z-10"
									/>
									<input
										type="text"
										value={searchQuery}
										onChange={(e) => setSearchQuery(e.target.value)}
										placeholder="Filter symbol, name, or sector..."
										aria-label="Filter universe table"
										className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-base sm:text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-slate-500"
									/>
								</div>

								<div className="flex flex-wrap items-center gap-1.5">
									{(
										[
											["all", "All Liquid"],
											["confirmed", "Confirmed (2R+)"],
											["developing", "Developing"],
											["blocked", "Vetoed / Extended"],
										] as const
									).map(([key, label]) => (
										<button
											key={key}
											type="button"
											aria-pressed={playbookFilter === key}
											onClick={() => setPlaybookFilter(key)}
											className={`min-h-11 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
												playbookFilter === key
													? "bg-slate-900 text-white"
													: "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
											}`}
										>
											{label}
										</button>
									))}
								</div>
							</div>

							{filteredAssets.length === 0 ? (
								<div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-6 text-center space-y-2.5">
									<p className="text-sm font-semibold text-slate-800">
										No assets match the current filter
									</p>
									<p className="text-xs text-slate-600">
										Adjust your search query or reset setup state filters to
										view scanned pairs.
									</p>
									<div>
										<button
											type="button"
											onClick={() => {
												setSearchQuery("");
												setPlaybookFilter("all");
											}}
											className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
										>
											Reset filters
										</button>
									</div>
								</div>
							) : (
								<>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
										{filteredAssets.map((item) => (
											<button
												key={item.symbol}
												type="button"
												onClick={() =>
													router.push(
														`/utils/crypto-explorer/${encodeURIComponent(item.symbol)}`,
													)
												}
												className="w-full text-left rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-2 hover:bg-slate-100/70 cursor-pointer tabular-nums"
											>
												<div className="flex items-start justify-between gap-2">
													<div>
														<span className="text-sm font-bold text-slate-900">
															{item.symbol}
														</span>
														<span className="ml-2 text-xs text-slate-600">
															{item.name}
														</span>
													</div>
													<span className="text-xs font-bold text-slate-900">
														{fmtUsdPrice(item.price)} (
														{fmtSignedPct(item.change24hPct)})
													</span>
												</div>
												<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
													<span>
														Vol {fmtCompactUsd(item.quoteVolume24hUsd)}
													</span>
													<span>
														Taker{" "}
														{item.spotTakerBuy24hPct?.toFixed(1) ?? "50.0"}%
													</span>
													<span className="font-bold text-slate-900">
														{item.setupState === "confirmed"
															? "Confirmed"
															: item.setupState === "developing"
																? "Watch"
																: item.setupState === "vetoed"
																	? "Vetoed"
																	: item.setupState === "extended"
																		? "Extended"
																		: "No setup"}{" "}
														{item.qualityScore}/100
													</span>
												</div>
											</button>
										))}
									</div>

									<div className="hidden lg:block overflow-x-auto">
										<table className="w-full text-left border-collapse tabular-nums">
											<thead>
												<tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
													<th className="py-1.5 pr-3">
														<TableHeaderHint
															id="th-hint-asset"
															align="left"
															hint="Coin symbol and name. Click any row to open full chart and setup levels."
														>
															<span
																aria-describedby="th-hint-asset"
																className="inline-flex min-h-11 items-center cursor-help"
															>
																Asset
															</span>
														</TableHeaderHint>
													</th>
													<th className="py-1.5 px-3 text-right">
														<TableHeaderHint
															id="th-hint-spot"
															hint="Latest Binance spot price in USD."
														>
															<span
																aria-describedby="th-hint-spot"
																className="inline-flex min-h-11 items-center cursor-help"
															>
																Spot USD
															</span>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "change"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-change"
															hint="Spot price change over the last 24 hours."
														>
															<button
																type="button"
																aria-describedby="th-hint-change"
																onClick={() => toggleSort("change")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>24h %</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "rs"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-rs"
															hint="30-day return minus Bitcoin's 30-day return. Positive means outperforming BTC."
														>
															<button
																type="button"
																aria-describedby="th-hint-rs"
																onClick={() => toggleSort("rs")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>30D RS vs BTC</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "volume"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-vol"
															hint="Total spot dollar turnover in the last 24 hours."
														>
															<button
																type="button"
																aria-describedby="th-hint-vol"
																onClick={() => toggleSort("volume")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>24h Spot Vol</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "taker"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-taker"
															hint="Share of spot volume from market buy orders. Above 51% shows active spot buying."
														>
															<button
																type="button"
																aria-describedby="th-hint-taker"
																onClick={() => toggleSort("taker")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>Spot Taker Buy</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "funding"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-funding"
															hint="Perpetual futures funding rate normalized to 8 hours. High positive rates signal crowded longs."
														>
															<button
																type="button"
																aria-describedby="th-hint-funding"
																onClick={() => toggleSort("funding")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>8h Funding</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "float"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 px-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-float"
															hint="Circulating market cap divided by fully diluted value. Below 35% flags unlock dilution risk."
														>
															<button
																type="button"
																aria-describedby="th-hint-float"
																onClick={() => toggleSort("float")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>MCap/FDV</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
													<th
														aria-sort={
															sortCol === "quality"
																? sortDesc
																	? "descending"
																	: "ascending"
																: "none"
														}
														className="py-1.5 pl-3 text-right"
													>
														<TableHeaderHint
															id="th-hint-posture"
															hint="Setup state and 0-100 quality score. Confirmed: ready 2R+ setup. Watch: near entry. Extended: above buy cap. Vetoed: blocked by trap or gate. No setup: wait."
														>
															<button
																type="button"
																aria-describedby="th-hint-posture"
																onClick={() => toggleSort("quality")}
																className="inline-flex min-h-11 items-center gap-1 hover:text-slate-900 cursor-pointer"
															>
																<span>Posture &amp; Score</span>
																<ArrowUpDown
																	aria-hidden="true"
																	className="size-3"
																/>
															</button>
														</TableHeaderHint>
													</th>
												</tr>
											</thead>
											<tbody className="divide-y divide-slate-100 text-xs">
												{filteredAssets.map((item) => (
													<tr
														key={item.symbol}
														className="hover:bg-slate-50/90 transition-colors"
													>
														<td className="py-2 pr-3">
															<div className="flex items-center gap-2">
																<Link
																	href={`/utils/crypto-explorer/${encodeURIComponent(item.symbol)}`}
																	className="inline-flex min-h-11 items-center font-bold text-slate-900 hover:underline !no-underline"
																>
																	{item.symbol}
																</Link>
																<span className="text-slate-600 truncate max-w-[140px]">
																	{item.name}
																</span>
																{(item.hasLeverageTrap ||
																	item.hasDilutionOverhang) && (
																	<AlertTriangle
																		aria-label="Risk warning"
																		className="size-3.5 text-amber-600 shrink-0"
																	/>
																)}
															</div>
														</td>
														<td className="py-3 px-3 text-right font-semibold text-slate-900">
															{fmtUsdPrice(item.price)}
														</td>
														<td
															className={`py-3 px-3 text-right font-semibold ${
																item.change24hPct > 0
																	? "text-emerald-700"
																	: item.change24hPct < 0
																		? "text-rose-700"
																		: "text-slate-600"
															}`}
														>
															{fmtSignedPct(item.change24hPct)}
														</td>
														<td
															className={`py-3 px-3 text-right ${
																(item.rsVsBtc30dPct ?? 0) >= 0
																	? "text-emerald-700 font-semibold"
																	: "text-rose-700"
															}`}
														>
															{item.symbol === "BTC"
																? "Benchmark"
																: fmtSignedPct(item.rsVsBtc30dPct)}
														</td>
														<td className="py-3 px-3 text-right text-slate-700">
															{fmtCompactUsd(item.quoteVolume24hUsd)}
														</td>
														<td
															className={`py-3 px-3 text-right ${
																(item.spotTakerBuy24hPct ?? 50) >= 51.5
																	? "text-emerald-700 font-semibold"
																	: (item.spotTakerBuy24hPct ?? 50) < 49
																		? "text-rose-700"
																		: "text-slate-700"
															}`}
														>
															{item.spotTakerBuy24hPct != null
																? `${item.spotTakerBuy24hPct.toFixed(1)}%`
																: "Unavailable"}
														</td>
														<td
															className={`py-3 px-3 text-right ${
																(item.fundingRate8hPct ?? 0) > 0.04
																	? "text-rose-700 font-semibold"
																	: (item.fundingRate8hPct ?? 0) <= 0
																		? "text-emerald-700 font-semibold"
																		: "text-slate-700"
															}`}
														>
															{item.fundingRate8hPct != null
																? `${item.fundingRate8hPct > 0 ? "+" : ""}${item.fundingRate8hPct.toFixed(3)}%`
																: "Spot"}
														</td>
														<td
															className={`py-3 px-3 text-right ${
																item.hasDilutionOverhang
																	? "text-amber-700 font-semibold"
																	: "text-slate-700"
															}`}
														>
															{item.mcapToFdvRatio != null
																? `${Math.round(item.mcapToFdvRatio * 100)}%`
																: "Unavailable"}
														</td>
														<td className="py-3 pl-3 text-right">
															<span
																className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 font-bold border ${
																	item.setupState === "confirmed"
																		? "bg-emerald-50 text-emerald-800 border-emerald-200"
																		: item.setupState === "developing"
																			? "bg-blue-50 text-blue-800 border-blue-200"
																			: item.setupState === "vetoed"
																				? "bg-rose-50 text-rose-800 border-rose-200"
																				: item.setupState === "extended"
																					? "bg-amber-50 text-amber-800 border-amber-200"
																					: "bg-slate-100 text-slate-800 border-slate-200"
																}`}
															>
																<span>
																	{item.setupState === "confirmed"
																		? "Confirmed"
																		: item.setupState === "developing"
																			? "Watch"
																			: item.setupState === "vetoed"
																				? "Vetoed"
																				: item.setupState === "extended"
																					? "Extended"
																					: "No setup"}
																</span>
																<span>{item.qualityScore}</span>
															</span>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</>
							)}
						</section>
					</div>
				)}
			</div>

			<CryptoPickModal
				isOpen={modalOpen}
				onClose={() => setModalOpen(false)}
				assetToSimulate={assetToSimulate}
				planToSimulate={planToSimulate}
				availableAssets={scan?.assets ?? []}
				existingPicks={picks}
				compassCondition={compass}
				accountEquityUsd={accountEquityUsd}
				onSaved={() => {
					loadPicks();
					switchTab("simulator");
				}}
			/>
		</main>
	);
}
