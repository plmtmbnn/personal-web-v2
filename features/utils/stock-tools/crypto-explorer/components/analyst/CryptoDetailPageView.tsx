"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoReplayOutcome,
	CryptoResearch,
	CryptoScanResponse,
	CryptoTradePlan,
} from "../../types";
import CryptoPickModal from "../simulator/CryptoPickModal";
import CryptoAnalystView from "./CryptoAnalystView";

interface SingleCryptoResearchResponse {
	asset: CryptoAsset;
	research: CryptoResearch;
	replayOutcomes: CryptoReplayOutcome[];
	compassCondition: CryptoCompassCondition | null;
}

export default function CryptoDetailPageView({ symbol }: { symbol: string }) {
	const router = useRouter();
	const normalizedSymbol = symbol.trim().toUpperCase().replace(/USDT$/, "");

	const [detail, setDetail] = useState<SingleCryptoResearchResponse | null>(
		null,
	);
	const [scan, setScan] = useState<CryptoScanResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const [notFoundError, setNotFoundError] = useState(false);

	const [modalOpen, setModalOpen] = useState(false);
	const [planToSimulate, setPlanToSimulate] = useState<CryptoTradePlan | null>(
		null,
	);

	useEffect(() => {
		let cancelled = false;
		setLoading(true);
		setNotFoundError(false);

		Promise.all([
			fetch(
				`/api/utils/crypto-research?symbol=${encodeURIComponent(normalizedSymbol)}`,
				{ cache: "no-store" },
			).then(async (res) => {
				if (!res.ok) throw new Error("Not found");
				return (await res.json()) as SingleCryptoResearchResponse;
			}),
			fetch("/api/utils/crypto-data")
				.then((res) =>
					res.ok ? (res.json() as Promise<CryptoScanResponse>) : null,
				)
				.catch(() => null),
		])
			.then(([detailRes, scanRes]) => {
				if (cancelled) return;
				setDetail(detailRes);
				setScan(scanRes);
			})
			.catch(() => {
				if (!cancelled) setNotFoundError(true);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [normalizedSymbol]);

	const candidate =
		scan?.candidates.find((c) => c.symbol === normalizedSymbol) ??
		scan?.developing.find((d) => d.symbol === normalizedSymbol) ??
		null;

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
							href="/utils/crypto-explorer"
							className="inline-flex min-h-11 items-center hover:text-slate-900 !no-underline"
						>
							Crypto Swing Explorer
						</Link>
						<ChevronRight
							aria-hidden="true"
							className="size-3.5 text-slate-400"
						/>
						<span aria-current="page" className="font-semibold text-slate-900">
							{normalizedSymbol}
						</span>
					</nav>

					<Link
						href="/utils/crypto-explorer"
						className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 !no-underline"
					>
						<ArrowLeft aria-hidden="true" className="size-4" />
						<span>All coins</span>
					</Link>
				</div>

				{loading ? (
					<div
						role="status"
						aria-label={`Loading ${normalizedSymbol} crypto analysis`}
						className="space-y-5 animate-pulse motion-reduce:animate-none"
					>
						<div className="h-36 rounded-3xl border border-slate-200/80 bg-white" />
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
							<div className="lg:col-span-7 h-96 rounded-2xl border border-slate-200/80 bg-white" />
							<div className="lg:col-span-5 h-96 rounded-2xl border border-slate-200/80 bg-white" />
						</div>
					</div>
				) : notFoundError || !detail ? (
					<section className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs space-y-3">
						<h1 className="text-xl font-bold text-slate-900">
							Symbol {normalizedSymbol} was not found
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
						onSimulateTrade={(_asset, plan) => {
							setPlanToSimulate(plan);
							setModalOpen(true);
						}}
					/>
				)}
			</div>

			{detail && (
				<CryptoPickModal
					isOpen={modalOpen}
					onClose={() => setModalOpen(false)}
					assetToSimulate={detail.asset}
					planToSimulate={planToSimulate}
					availableAssets={scan?.assets ?? [detail.asset]}
					compassCondition={detail.compassCondition}
					accountEquityUsd={5000}
					onSaved={() => {}}
				/>
			)}
		</main>
	);
}
