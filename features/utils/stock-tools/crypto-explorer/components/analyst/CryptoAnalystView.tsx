"use client";

import Link from "next/link";
import {
	AlertTriangle,
	BarChart3,
	BookmarkPlus,
	Calculator,
	Compass,
	ExternalLink,
	Layers,
	ShieldAlert,
	Target,
} from "lucide-react";
import type {
	CryptoAsset,
	CryptoCompassCondition,
	CryptoDevelopingCandidate,
	CryptoReplayOutcome,
	CryptoResearch,
	CryptoSwingCandidate,
	CryptoTradePlan,
} from "../../types";
import { resolveCryptoAnalystVerdict } from "../../utils/crypto-verdict";
import {
	fmtCompactUsd,
	fmtSignedPct,
	fmtUsdPrice,
} from "../../utils/formatters";
import CryptoSwitcher from "./CryptoSwitcher";

const GATE_META: Record<string, { label: string; trigger: string }> = {
	stage2Trend: {
		label: "Stage-2 trend",
		trigger:
			"Trigger: close above EMA21 and SMA200 (slope ≥ -0.1%, or SMA150 on 150D+ history), with EMA21 ≥ 99% of SMA50.",
	},
	nearCycleHigh: {
		label: "260D range position",
		trigger:
			"Trigger: within 28% of 260D high and at least 25% above 260D low (15% for BTC/ETH).",
	},
	altBtcRelativeStrength: {
		label: "Leading Bitcoin (30D)",
		trigger:
			"Trigger: 30D return ≥ BTC, or ALT/BTC ratio above its 20D average.",
	},
	volatilityContraction: {
		label: "Tightening volatility",
		trigger:
			"Trigger: ATR14/ATR50 ≤ 0.90x, or latest contraction ≤ first wave.",
	},
	volumeDryUp: {
		label: "Quiet base volume",
		trigger: "Trigger: 10D median volume ≤ 0.98x 50D average.",
	},
	candleCloseStrength: {
		label: "Strong daily close",
		trigger:
			"Trigger: green candle in top 40% of daily range (≥ 60%) and ≥ 99.8% of 24H VWAP.",
	},
	spotTakerAbsorption: {
		label: "Spot buyer demand",
		trigger: "Trigger: aggressive spot taker buys ≥ 51% of daily volume.",
	},
	perpFundingHealth: {
		label: "Uncrowded perp funding",
		trigger: "Trigger: 8h funding ≤ +0.045% with no leverage trap.",
	},
	tokenomicsFloat: {
		label: "Circulating supply float",
		trigger: "Trigger: market cap / FDV ≥ 35% (avoids heavy unlock overhang).",
	},
	spotLiquidityFloor: {
		label: "Spot liquidity floor",
		trigger: "Trigger: 30D median daily spot volume ≥ $10M.",
	},
};

const fmtDistancePct = (close: number, ma: number | null) => {
	if (ma == null || ma <= 0) return null;
	const pct = ((close - ma) / ma) * 100;
	return {
		text: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% vs MA`,
		isAbove: pct >= 0,
	};
};

function StructureLevelChart({
	points,
	pivot,
	stop,
	target,
	avwap,
	symbol,
}: {
	points: NonNullable<CryptoResearch["chart"]>;
	pivot: number | null;
	stop: number | null;
	target: number | null;
	avwap?: number | null;
	symbol: string;
}) {
	if (points.length < 2) return null;
	const vals = [
		...points.map((p) => p.close),
		...points.flatMap((p) =>
			[p.ema21, p.sma50].filter((n): n is number => n != null),
		),
		...(pivot ? [pivot] : []),
		...(stop ? [stop] : []),
		...(target ? [target] : []),
		...(avwap ? [avwap] : []),
	];
	const min = Math.min(...vals);
	const max = Math.max(...vals);
	const span = Math.max(max - min, min * 0.02, 0.0001);
	const w = 420;
	const h = 112;
	const yFor = (v: number) => h - ((v - min) / span) * (h - 14) - 7;
	const pathFor = (series: Array<number | null>) => {
		const parts: string[] = [];
		series.forEach((v, idx) => {
			if (v == null) return;
			const x = (idx / (points.length - 1)) * w;
			parts.push(
				`${parts.length === 0 ? "M" : "L"}${x.toFixed(1)},${yFor(v).toFixed(1)}`,
			);
		});
		return parts.join(" ");
	};

	return (
		<div className="space-y-2 border-b border-slate-100 pb-3">
			<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
				<span className="font-semibold text-slate-800">
					60-session price &amp; moving averages
				</span>
				<div className="flex flex-wrap items-center gap-3 text-slate-600">
					<span>Close (slate)</span>
					<span>EMA21 (blue)</span>
					<span>SMA50 (dashed)</span>
					<span>AVWAP (indigo)</span>
					<span>Levels (dashed)</span>
				</div>
			</div>
			<svg
				viewBox={`0 0 ${w} ${h}`}
				role="img"
				aria-label={`${symbol} 60-day daily close, EMA21, SMA50, and key trade levels`}
				className="w-full h-28 rounded-xl bg-slate-50/70 border border-slate-200/70"
			>
				{target != null && (
					<line
						x1={0}
						x2={w}
						y1={yFor(target)}
						y2={yFor(target)}
						className="stroke-emerald-500/70"
						strokeWidth="1"
						strokeDasharray="4 3"
					/>
				)}
				{pivot != null && (
					<line
						x1={0}
						x2={w}
						y1={yFor(pivot)}
						y2={yFor(pivot)}
						className="stroke-slate-400/80"
						strokeWidth="1"
						strokeDasharray="2 3"
					/>
				)}
				{avwap != null && (
					<line
						x1={0}
						x2={w}
						y1={yFor(avwap)}
						y2={yFor(avwap)}
						className="stroke-indigo-500/70"
						strokeWidth="1"
						strokeDasharray="3 2"
					/>
				)}
				{stop != null && (
					<line
						x1={0}
						x2={w}
						y1={yFor(stop)}
						y2={yFor(stop)}
						className="stroke-rose-500/70"
						strokeWidth="1"
						strokeDasharray="4 3"
					/>
				)}
				<path
					d={pathFor(points.map((p) => p.sma50))}
					fill="none"
					className="stroke-slate-400"
					strokeWidth="1.2"
					strokeDasharray="3 3"
				/>
				<path
					d={pathFor(points.map((p) => p.ema21))}
					fill="none"
					className="stroke-blue-600"
					strokeWidth="1.35"
				/>
				<path
					d={pathFor(points.map((p) => p.close))}
					fill="none"
					className="stroke-slate-900"
					strokeWidth="1.8"
					strokeLinecap="round"
				/>
			</svg>
		</div>
	);
}

interface CryptoAnalystViewProps {
	asset: CryptoAsset;
	research: CryptoResearch | null;
	replayOutcomes?: CryptoReplayOutcome[];
	candidate?: CryptoSwingCandidate | CryptoDevelopingCandidate | null;
	compassCondition?: CryptoCompassCondition | null;
	availableAssets?: CryptoAsset[];
	onSelectSymbol?: (symbol: string) => void;
	onSimulateTrade?: (asset: CryptoAsset, plan: CryptoTradePlan) => void;
}

export default function CryptoAnalystView({
	asset,
	research,
	replayOutcomes = [],
	candidate = null,
	compassCondition = null,
	availableAssets = [],
	onSelectSymbol,
	onSimulateTrade,
}: CryptoAnalystViewProps) {
	const verdict = resolveCryptoAnalystVerdict({
		asset,
		candidate,
		research,
		compassCondition,
	});

	const postureBadgeTone =
		verdict.posture === "confirmed"
			? "border-emerald-200 bg-emerald-50 text-emerald-800"
			: verdict.posture === "developing"
				? "border-blue-200 bg-blue-50 text-blue-800"
				: "border-slate-200 bg-slate-100 text-slate-700";

	const history = asset.history10d ?? [];
	const maxVol =
		history.length > 0 ? Math.max(...history.map((h) => h.volUsd), 1) : 1;
	const maxAbsDelta =
		history.length > 0
			? Math.max(...history.map((h) => Math.abs(h.netDeltaUsd)), 1)
			: 1;

	const criteriaEntries = Object.entries(research?.criteria ?? {});
	const passedGates = criteriaEntries.filter(([, v]) => v === "pass").length;

	return (
		<div className="space-y-5">
			<div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-3">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0 space-y-1">
						<div className="flex items-center gap-2 flex-wrap">
							<h1 className="text-2xl! font-bold text-slate-900 tracking-tight leading-tight">
								{asset.symbol}
							</h1>
							<span className="text-base font-bold text-slate-800 tabular-nums">
								{fmtUsdPrice(asset.price)}
							</span>
							<span
								className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums border ${
									asset.change24hPct > 0
										? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
										: asset.change24hPct < 0
											? "bg-rose-50 text-rose-800 border-rose-200/80"
											: "bg-slate-100 text-slate-800 border-slate-200"
								}`}
							>
								{fmtSignedPct(asset.change24hPct)}
							</span>
							<span
								className={`px-2 py-0.5 rounded-lg text-xs font-semibold border ${postureBadgeTone}`}
							>
								{verdict.badgeLabel}
							</span>
							{asset.hasLeverageTrap && (
								<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border border-rose-300 bg-rose-50 text-rose-900">
									<AlertTriangle aria-hidden="true" className="size-3" />
									Perp Leverage Trap
								</span>
							)}
							{asset.hasDilutionOverhang && (
								<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900">
									<AlertTriangle aria-hidden="true" className="size-3" />
									Low Float / High FDV
								</span>
							)}
							{research?.signalStatus14d && (
								<span className="px-2 py-0.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-700 capitalize">
									14D Thesis: {research.signalStatus14d.replace("_", " ")}
								</span>
							)}
						</div>
						<p className="text-sm font-semibold text-slate-800 break-words">
							{asset.name}{" "}
							<span className="text-xs font-normal text-slate-600">
								({asset.pair} 1x Spot)
							</span>
						</p>
						<p className="text-xs text-slate-600 tabular-nums">
							{asset.category}
							{asset.marketCapUsd != null
								? `, MCap ${fmtCompactUsd(asset.marketCapUsd)}`
								: ""}
							{asset.mcapToFdvRatio != null
								? `, Float ${Math.round(asset.mcapToFdvRatio * 100)}% of FDV`
								: ""}
							, Quality {verdict.qualityScore}/100
						</p>
					</div>

					{onSimulateTrade && (
						<div className="flex flex-wrap items-center gap-2 shrink-0">
							<button
								type="button"
								onClick={() => onSimulateTrade(asset, verdict.simulatorPlan)}
								className={
									verdict.posture === "no_entry"
										? "inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-blue-700 cursor-pointer"
										: "inline-flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
								}
							>
								<BookmarkPlus aria-hidden="true" className="size-4" />
								<span>
									{verdict.posture === "no_entry"
										? "Simulate custom spot trade"
										: "Plan in simulator"}
								</span>
							</button>
						</div>
					)}
				</div>

				{onSelectSymbol && (
					<div className="border-t border-slate-100 pt-3">
						<CryptoSwitcher
							currentSymbol={asset.symbol}
							assets={availableAssets}
							onSelectSymbol={onSelectSymbol}
						/>
					</div>
				)}
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
				<div className="lg:col-span-7 space-y-5">
					<section
						aria-label="Crypto swing verdict and action plan"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="min-w-0">
								<div className="flex items-center gap-1.5">
									<Compass
										aria-hidden="true"
										className="size-4 text-slate-500 shrink-0"
									/>
									<h2 className="text-sm! font-bold text-slate-900 leading-snug">
										1x Spot swing verdict and action plan
									</h2>
								</div>
								<p className="text-xs text-slate-600 mt-0.5">
									{verdict.headline}
								</p>
							</div>
							{verdict.netRr != null && (
								<span className="text-xs font-semibold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md tabular-nums">
									Net {verdict.netRr.toFixed(2)}R
								</span>
							)}
						</div>

						{compassCondition && (
							<div
								className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
									compassCondition.isTradingLocked
										? "border-rose-200/80 bg-rose-50/45 text-rose-950"
										: compassCondition.state === "risk_on"
											? "border-emerald-200/80 bg-emerald-50/45 text-emerald-950"
											: "border-amber-200/80 bg-amber-50/45 text-amber-950"
								}`}
							>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="flex items-center gap-2">
										<span className="font-semibold">Crypto market regime</span>
										<span
											className={`rounded-md px-2 py-0.5 font-semibold tabular-nums ${
												compassCondition.isTradingLocked
													? "bg-rose-100/80 text-rose-900"
													: compassCondition.state === "risk_on"
														? "bg-emerald-100/80 text-emerald-900"
														: "bg-amber-100/80 text-amber-900"
											}`}
										>
											{compassCondition.stateLabel} {compassCondition.score}/100
										</span>
									</div>
									<span className="font-semibold tabular-nums">
										{compassCondition.isTradingLocked
											? "0% new swing risk"
											: `Max ${compassCondition.riskPerTradePct.toFixed(2)}% risk per trade`}
									</span>
								</div>
								<p className="text-slate-700 leading-relaxed tabular-nums">
									{compassCondition.isTradingLocked
										? "New swing entries are paused to preserve capital."
										: "New swing entries follow the regime risk cap."}
									{compassCondition.btcDominancePct != null && (
										<>
											{" "}
											Bitcoin dominance is{" "}
											{compassCondition.btcDominancePct.toFixed(1)}%
											{compassCondition.isAltcoinGateClosed
												? ` (above ${compassCondition.altcoinBtcDominanceMax}% limit, altcoin swings blocked).`
												: ` (within ${compassCondition.altcoinBtcDominanceMax}% limit, altcoins allowed).`}
										</>
									)}
								</p>
							</div>
						)}

						{verdict.posture === "no_entry" ? (
							<div className="space-y-3">
								<div className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3.5 text-sm text-slate-800 space-y-1">
									<p className="font-semibold text-amber-950">
										{verdict.badgeLabel}
									</p>
									<p className="text-xs text-slate-700 leading-relaxed">
										{verdict.reason}
									</p>
								</div>
								<dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
									<div className="rounded-xl bg-slate-50/80 p-3">
										<dt className="text-slate-600 font-medium">20D pivot</dt>
										<dd className="font-semibold text-slate-900 mt-0.5 text-sm">
											{fmtUsdPrice(verdict.referenceLevels.pivot)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50/80 p-3">
										<dt className="text-slate-600 font-medium">HTF support</dt>
										<dd className="font-semibold text-slate-900 mt-0.5 text-sm">
											{fmtUsdPrice(verdict.referenceLevels.supportFloor)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50/80 p-3">
										<dt className="text-slate-600 font-medium">24H VWAP</dt>
										<dd className="font-semibold text-slate-900 mt-0.5 text-sm">
											{fmtUsdPrice(verdict.referenceLevels.vwap24h)}
										</dd>
									</div>
									<div className="rounded-xl bg-slate-50/80 p-3">
										<dt className="text-slate-600 font-medium">
											Daily ATR(14)
										</dt>
										<dd className="font-semibold text-slate-900 mt-0.5 text-sm">
											{fmtUsdPrice(verdict.referenceLevels.atr14)}
										</dd>
									</div>
								</dl>
							</div>
						) : (
							<div className="space-y-3">
								<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
									<div className="p-3.5 rounded-xl bg-slate-50/80">
										<span className="text-xs font-medium text-slate-600 block">
											{verdict.entryLabel}
										</span>
										<span className="text-sm font-bold text-slate-900 mt-1 block">
											{verdict.entryLow === verdict.entryHigh
												? fmtUsdPrice(verdict.entryHigh)
												: `${fmtUsdPrice(verdict.entryLow)} to ${fmtUsdPrice(verdict.entryHigh)}`}
										</span>
										<span className="text-xs text-slate-600 mt-0.5 block">
											Spot {fmtUsdPrice(asset.price)}
										</span>
									</div>

									<div className="p-3.5 rounded-xl bg-rose-50/45">
										<div className="flex items-center gap-1 text-xs font-medium text-rose-800">
											<ShieldAlert aria-hidden="true" className="size-3.5" />
											<span>ATR invalidation stop</span>
										</div>
										<span className="text-sm font-bold text-rose-950 mt-1 block">
											{fmtUsdPrice(verdict.stopPrice)}
										</span>
										<span className="text-xs font-medium text-rose-700 mt-0.5 block">
											{verdict.stopPct != null
												? `-${verdict.stopPct.toFixed(2)}% spot risk`
												: ""}
										</span>
									</div>

									<div className="p-3.5 rounded-xl bg-emerald-50/45">
										<div className="flex items-center gap-1 text-xs font-medium text-emerald-800">
											<Target aria-hidden="true" className="size-3.5" />
											<span>
												{verdict.isBlueSky
													? "Blue-sky target (2.5R / 3.5x ATR)"
													: "Structural target"}
											</span>
										</div>
										<span className="text-sm font-bold text-emerald-950 mt-1 block">
											{fmtUsdPrice(verdict.targetPrice)}
										</span>
										<span className="text-xs font-medium text-emerald-700 mt-0.5 block">
											{verdict.targetPct != null
												? `+${verdict.targetPct.toFixed(1)}% (spread-aware net)`
												: ""}
											{verdict.tp1Price != null &&
											verdict.targetPrice != null &&
											verdict.tp1Price < verdict.targetPrice
												? ` | TP1 ${fmtUsdPrice(verdict.tp1Price)} (BE stop)`
												: ""}
										</span>
									</div>
								</div>

								<p className="text-xs text-slate-700 leading-relaxed">
									{verdict.reason}
								</p>
							</div>
						)}

						<div className="pt-3 border-t border-slate-100 space-y-2.5">
							<div className="flex flex-wrap items-baseline justify-between gap-2">
								<div>
									<p className="text-xs font-semibold text-slate-900">
										5-pillar score breakdown
									</p>
									<p className="text-xs text-slate-600">
										Five checks out of 100 points: higher means stronger trend,
										cleaner setup, real spot buying, and lower leverage risk.
									</p>
								</div>
								<span className="text-sm font-bold text-slate-900 tabular-nums shrink-0">
									{verdict.pillars.total} / 100
								</span>
							</div>
							<ul className="divide-y divide-slate-100 text-xs">
								{(
									[
										{
											label:
												asset.symbol === "BTC"
													? "Trend strength"
													: "Trend vs Bitcoin",
											note:
												asset.symbol === "BTC"
													? "Price above 21D, 50D, and 200D averages (full BTC benchmark bonus)"
													: "Price above 21D, 50D, and 200D averages and beating BTC over 30D",
											score: verdict.pillars.trendAndRs,
											max: 30,
										},
										{
											label: "Tightness and close",
											note: "Calming volatility, quiet base volume, and strong close above VWAP",
											score: verdict.pillars.structureAndClose,
											max: 25,
										},
										{
											label: "Spot buying demand",
											note: "Higher trading volume vs 30D average and more aggressive buyers",
											score: verdict.pillars.spotFlowAndRvol,
											max: 20,
										},
										{
											label: "Futures crowding",
											note: "Lower funding, basis, and open interest mean less squeeze risk",
											score: verdict.pillars.perpPositioning,
											max: 15,
										},
										{
											label: "Liquidity and float",
											note: "Enough daily spot volume and circulating supply vs FDV",
											score: verdict.pillars.tokenomicsAndLiquidity,
											max: 10,
										},
									] as const
								).map((pillar) => {
									const pct = Math.round((pillar.score / pillar.max) * 100);
									const barColor =
										pct >= 75
											? "bg-emerald-600"
											: pct >= 50
												? "bg-amber-500"
												: "bg-rose-500";
									return (
										<li key={pillar.label} className="py-2 space-y-1">
											<div className="flex items-center justify-between gap-3">
												<span className="font-semibold text-slate-800">
													{pillar.label}
												</span>
												<div className="flex items-center gap-2.5 shrink-0 tabular-nums">
													<div
														aria-hidden="true"
														className="hidden sm:block h-1.5 w-20 rounded-full bg-slate-100 overflow-hidden"
													>
														<div
															style={{ width: `${pct}%` }}
															className={`h-full rounded-full ${barColor}`}
														/>
													</div>
													<span className="font-semibold text-slate-900 w-12 text-right">
														{pillar.score} / {pillar.max}
													</span>
												</div>
											</div>
											<p className="text-slate-500 leading-snug">
												{pillar.note}
											</p>
										</li>
									);
								})}
							</ul>
						</div>

						{verdict.warnings.length > 0 && (
							<div className="flex flex-wrap gap-1.5 pt-1">
								{verdict.warnings.map((w) => (
									<span
										key={w}
										className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900"
									>
										{w}
									</span>
								))}
							</div>
						)}
					</section>

					<section
						aria-label="365-day structure and institutional checklist"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="min-w-0">
								<div className="flex items-center gap-1.5">
									<Layers
										aria-hidden="true"
										className="size-4 text-slate-500 shrink-0"
									/>
									<h2 className="text-sm! font-bold text-slate-900 leading-snug">
										365-session structure, ALT/BTC RS, and replay
									</h2>
								</div>
								<p className="text-xs text-slate-600 mt-0.5">
									{research
										? `${research.sessions} UTC daily bars analyzed`
										: "Daily moving averages and contraction gates"}
								</p>
							</div>
							{criteriaEntries.length > 0 && (
								<span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
									{passedGates}/{criteriaEntries.length} gates passed
								</span>
							)}
						</div>

						{research && (
							<dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 text-xs tabular-nums">
								{(
									[
										{
											label: "EMA(21)",
											value: research.ema21,
											hint: "Short-term",
										},
										{
											label: "SMA(50)",
											value: research.sma50,
											hint: "Medium-term",
										},
										{
											label: "SMA(200)",
											value: research.sma200,
											hint:
												research.slope200Pct != null
													? `Slope ${fmtSignedPct(research.slope200Pct)}`
													: "Long-term",
										},
									] as const
								).map((ma) => {
									const dist = fmtDistancePct(research.close, ma.value);
									return (
										<div
											key={ma.label}
											className="border-b border-slate-100 pb-2"
										>
											<dt className="text-slate-500">{ma.label}</dt>
											<dd className="mt-0.5 space-y-0.5">
												<span className="font-semibold text-slate-900 block">
													{fmtUsdPrice(ma.value)}
												</span>
												<span
													className={`text-xs block ${
														dist == null
															? "text-slate-500"
															: dist.isAbove
																? "text-emerald-700"
																: "text-rose-700"
													}`}
												>
													{dist ? dist.text : ma.hint}
												</span>
											</dd>
										</div>
									);
								})}
								<div className="border-b border-slate-100 pb-2">
									<dt className="text-slate-500">30D RS vs BTC</dt>
									<dd className="mt-0.5 space-y-0.5">
										<span
											className={`font-semibold block ${
												asset.symbol === "BTC"
													? "text-slate-900"
													: (research.rsVsBtc30dPct ?? 0) >= 0
														? "text-emerald-700"
														: "text-rose-700"
											}`}
										>
											{asset.symbol === "BTC"
												? "Benchmark"
												: fmtSignedPct(research.rsVsBtc30dPct)}
										</span>
										<span className="text-slate-600 block">
											{asset.symbol === "BTC"
												? "Base reference"
												: research.rsVsBtc30dPct == null
													? "Pending data"
													: research.rsVsBtc30dPct >= 0
														? "Leading BTC"
														: "Lagging BTC"}
											{research.rsVsEth30dPct != null && asset.symbol !== "ETH"
												? ` | vs ETH ${fmtSignedPct(research.rsVsEth30dPct)}`
												: ""}
											{research.realizedVol30dAnnPct != null
												? ` | Vol ${research.realizedVol30dAnnPct}%`
												: ""}
										</span>
									</dd>
								</div>
							</dl>
						)}

						{research?.chart && research.chart.length >= 2 && (
							<StructureLevelChart
								points={research.chart}
								pivot={verdict.entryLow ?? research.pivot}
								stop={verdict.stopPrice ?? research.stop}
								target={verdict.targetPrice ?? research.target}
								avwap={research.avwapFromBase}
								symbol={asset.symbol}
							/>
						)}

						{research && research.contractions.length > 0 && (
							<div className="border-b border-slate-100 pb-3 space-y-1 text-xs tabular-nums">
								<div className="flex flex-wrap items-baseline justify-between gap-2">
									<span className="font-semibold text-slate-800">
										90D base contraction waves
									</span>
									<div className="flex flex-wrap items-baseline gap-2">
										<span className="font-semibold text-slate-900">
											{research.contractions.map((c) => `${c}%`).join(" → ")}
										</span>
										{research.atrContractionRatio != null && (
											<span className="text-slate-600">
												ATR 14/50: {research.atrContractionRatio}x
											</span>
										)}
									</div>
								</div>
								<p className="text-slate-600">
									Smaller pullbacks left-to-right mean selling pressure is
									fading (tight when ATR 14/50 ≤ 0.90x).
								</p>
							</div>
						)}

						{criteriaEntries.length > 0 && (
							<ul className="divide-y divide-slate-100 text-xs">
								{criteriaEntries.map(([key, status]) => {
									const meta = GATE_META[key];
									return (
										<li
											key={key}
											className="flex items-start justify-between gap-3 py-2.5"
										>
											<div className="min-w-0 space-y-0.5">
												<p className="font-semibold text-slate-800 leading-snug">
													{meta?.label ?? key}
												</p>
												{meta?.trigger && (
													<p className="text-slate-500 leading-snug">
														{meta.trigger}
													</p>
												)}
											</div>
											<span
												className={`shrink-0 rounded-md px-2 py-0.5 font-semibold capitalize mt-0.5 ${
													status === "pass"
														? "bg-emerald-50 text-emerald-800"
														: status === "fail"
															? "bg-rose-50 text-rose-800"
															: "bg-amber-50 text-amber-900"
												}`}
											>
												{key === "perpFundingHealth" && status === "unavailable"
													? "Spot only"
													: status}
											</span>
										</li>
									);
								})}
							</ul>
						)}

						{replayOutcomes.length > 0 && (
							<div className="pt-3 border-t border-slate-100 space-y-2">
								<h3 className="text-xs font-bold text-slate-800">
									Recent 30D historical signal outcomes ({asset.symbol})
								</h3>
								<ul className="divide-y divide-slate-100 text-xs tabular-nums">
									{replayOutcomes.slice(-4).map((out) => (
										<li
											key={`${out.entrySession}-${out.playbook}`}
											className="flex flex-wrap items-baseline justify-between gap-2 py-2"
										>
											<span className="text-slate-700">
												<span className="font-semibold text-slate-900">
													{out.entrySession}
												</span>{" "}
												<span className="text-slate-500">
													{out.playbook === "vcp_breakout"
														? "VCP Breakout"
														: "Support Reclaim"}
												</span>
											</span>
											<span
												className={`font-semibold ${
													out.netR > 0 ? "text-emerald-700" : "text-rose-700"
												}`}
											>
												{out.netR > 0 ? "+" : ""}
												{out.netR}R{" "}
												<span className="text-slate-500 font-normal">
													({out.exitOutcome})
												</span>
											</span>
										</li>
									))}
								</ul>
							</div>
						)}
					</section>
				</div>

				<div className="lg:col-span-5 space-y-5">
					<section
						aria-label="10-session spot taker CVD and perpetual microstructure"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-5"
					>
						<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
							<div className="min-w-0">
								<div className="flex items-center gap-1.5">
									<BarChart3
										aria-hidden="true"
										className="size-4 text-slate-500 shrink-0"
									/>
									<h2 className="text-sm! font-bold text-slate-900 leading-snug">
										Spot taker CVD and perp positioning
									</h2>
								</div>
								<p className="text-xs text-slate-600 mt-0.5">
									10D spot absorption vs perpetual funding crowd
								</p>
							</div>
							{asset.rvol30d != null && (
								<span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 tabular-nums">
									RVOL {asset.rvol30d.toFixed(2)}x
								</span>
							)}
						</div>

						{history.length > 0 && (
							<div className="space-y-5">
								<div className="space-y-2">
									<div className="flex items-baseline justify-between gap-2 text-xs">
										<span className="font-semibold text-slate-800">
											Spot net taker delta
										</span>
										<div className="flex items-baseline gap-2.5 tabular-nums">
											{maxAbsDelta > 1 && (
												<span className="text-slate-500">
													Peak ±{fmtCompactUsd(maxAbsDelta)}
												</span>
											)}
											{asset.spotNetDelta5dUsd != null && (
												<span
													className={
														asset.spotNetDelta5dUsd >= 0
															? "text-emerald-700 font-semibold"
															: "text-rose-700 font-semibold"
													}
												>
													5D {fmtCompactUsd(asset.spotNetDelta5dUsd, true)}
												</span>
											)}
										</div>
									</div>
									<div
										role="img"
										aria-label="10-day zero-centered spot net taker delta"
										className="relative flex items-center gap-1.5 h-20 py-1"
									>
										<div
											aria-hidden="true"
											className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-200"
										/>
										{history.map((sess) => {
											const pct =
												sess.netDeltaUsd === 0
													? 0
													: Math.max(
															6,
															Math.round(
																(Math.abs(sess.netDeltaUsd) / maxAbsDelta) *
																	100,
															),
														);
											const isPos = sess.netDeltaUsd > 0;
											const isNeg = sess.netDeltaUsd < 0;
											return (
												<div
													key={sess.d}
													className="relative z-10 flex-1 h-full flex flex-col"
													title={`${sess.d}: ${fmtCompactUsd(sess.netDeltaUsd, true)} (${sess.takerBuyPct}% buy)`}
												>
													<div className="h-1/2 flex items-end">
														{isPos && (
															<div
																style={{ height: `${pct}%` }}
																className="w-full rounded-t-xs bg-emerald-600"
															/>
														)}
													</div>
													<div className="h-1/2 flex items-start">
														{isNeg && (
															<div
																style={{ height: `${pct}%` }}
																className="w-full rounded-b-xs bg-rose-500"
															/>
														)}
													</div>
												</div>
											);
										})}
									</div>
								</div>

								<div className="space-y-2">
									<div className="flex items-baseline justify-between gap-2 text-xs">
										<span className="font-semibold text-slate-800">
											Daily spot turnover
										</span>
										<div className="flex items-baseline gap-2.5 tabular-nums">
											{maxVol > 1 && (
												<span className="text-slate-500">
													Peak {fmtCompactUsd(maxVol)}
												</span>
											)}
											<span className="font-semibold text-slate-800">
												24H {fmtCompactUsd(asset.quoteVolume24hUsd)}
											</span>
										</div>
									</div>
									<div className="flex items-end gap-1.5 h-16 border-b border-slate-200">
										{history.map((sess, idx) => {
											const isLatest = idx === history.length - 1;
											const heightPct =
												sess.volUsd <= 0
													? 0
													: Math.max(
															6,
															Math.round((sess.volUsd / maxVol) * 100),
														);
											return (
												<div
													key={sess.d}
													className="flex-1 h-full flex flex-col justify-end items-center"
													title={`${sess.d}: ${fmtCompactUsd(sess.volUsd)} | Close ${fmtUsdPrice(sess.c)}`}
												>
													{heightPct > 0 && (
														<div
															style={{ height: `${heightPct}%` }}
															className={`w-full rounded-t-xs ${
																isLatest ? "bg-slate-800" : "bg-slate-300"
															}`}
														/>
													)}
												</div>
											);
										})}
									</div>
								</div>

								<p className="text-xs text-slate-500 tabular-nums">
									Sessions: {history[0].d} to {history[history.length - 1].d}
								</p>
							</div>
						)}

						<div className="space-y-1.5 pt-2 border-t border-slate-100">
							<div className="flex flex-wrap justify-between gap-2 text-xs font-semibold tabular-nums">
								<span className="text-emerald-800">
									Best bid {fmtUsdPrice(asset.bidPrice)} (
									{asset.bidAskImbalancePct}%)
								</span>
								<span className="text-rose-800">
									Best ask {fmtUsdPrice(asset.askPrice)} (
									{100 - asset.bidAskImbalancePct}%)
								</span>
							</div>
							<div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
								<div
									style={{ width: `${asset.bidAskImbalancePct}%` }}
									className="bg-emerald-600 h-full"
								/>
								<div
									style={{ width: `${100 - asset.bidAskImbalancePct}%` }}
									className="bg-rose-500 h-full"
								/>
							</div>
						</div>

						<dl className="divide-y divide-slate-100 text-xs tabular-nums">
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">24H VWAP positioning</dt>
								<dd className="text-right">
									<span className="font-semibold text-slate-900">
										{fmtUsdPrice(asset.vwap24h)}
									</span>{" "}
									<span
										className={
											asset.closeToVwapPct > 0
												? "text-emerald-700"
												: asset.closeToVwapPct < 0
													? "text-rose-700"
													: "text-slate-500"
										}
									>
										{fmtSignedPct(asset.closeToVwapPct)}
									</span>
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">24H spot taker buy share</dt>
								<dd
									className={`font-semibold text-right ${
										(asset.spotTakerBuy24hPct ?? 50) >= 51.5
											? "text-emerald-700"
											: (asset.spotTakerBuy24hPct ?? 50) < 49
												? "text-rose-700"
												: "text-slate-900"
									}`}
								>
									{asset.spotTakerBuy24hPct != null
										? `${asset.spotTakerBuy24hPct.toFixed(1)}%`
										: "Unavailable"}
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">Perpetual 8h funding rate</dt>
								<dd
									className={`font-semibold text-right ${
										(asset.fundingRate8hPct ?? 0) > 0.04
											? "text-rose-700"
											: (asset.fundingRate8hPct ?? 0) <= 0
												? "text-emerald-700"
												: "text-slate-900"
									}`}
								>
									{asset.fundingRate8hPct != null
										? `${asset.fundingRate8hPct > 0 ? "+" : ""}${asset.fundingRate8hPct.toFixed(4)}%`
										: "Spot only"}
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">Perpetual open interest</dt>
								<dd className="text-right">
									<span className="font-semibold text-slate-900">
										{asset.openInterestUsd != null
											? fmtCompactUsd(asset.openInterestUsd)
											: asset.fundingRate8hPct == null &&
													asset.markOracleBasisPct == null
												? "Spot only"
												: "Unavailable"}
									</span>
									{asset.perpProvider && (
										<span className="text-slate-500 ml-1.5">
											{asset.perpProvider}
										</span>
									)}
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">Mark-Oracle basis</dt>
								<dd className="font-semibold text-slate-900 text-right">
									{asset.markOracleBasisPct != null
										? fmtSignedPct(asset.markOracleBasisPct, 3)
										: asset.fundingRate8hPct == null &&
												asset.openInterestUsd == null
											? "Spot only"
											: "Unavailable"}
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">MCap / FDV float ratio</dt>
								<dd className="text-right">
									{asset.mcapToFdvRatio != null ? (
										<>
											<span
												className={`font-semibold ${
													asset.hasDilutionOverhang
														? "text-amber-800"
														: "text-slate-900"
												}`}
											>
												{Math.round(asset.mcapToFdvRatio * 100)}%
											</span>
											<span className="text-slate-500 ml-1.5">
												{fmtCompactUsd(asset.marketCapUsd)} /{" "}
												{fmtCompactUsd(asset.fdvUsd)}
											</span>
										</>
									) : (
										<span className="font-semibold text-slate-900">
											Unavailable
										</span>
									)}
								</dd>
							</div>
							<div className="flex justify-between items-baseline gap-3 py-2">
								<dt className="text-slate-600">24H trade count</dt>
								<dd className="text-right">
									<span className="font-semibold text-slate-900">
										{asset.tradesCount24h.toLocaleString("en-US")} tx
									</span>
									<span className="text-slate-500 ml-1.5">
										avg {fmtCompactUsd(asset.avgTradeUsd24h)}
									</span>
								</dd>
							</div>
						</dl>
					</section>

					<section
						aria-label="External verification and sizing tools"
						className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3"
					>
						<h2 className="text-sm! font-bold text-slate-900 leading-snug">
							Verify chart, sizing, and derivatives
						</h2>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
							<Link
								href="/utils/stock-crypto-calculator"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>Position &amp; DCA Sizer</span>
								<Calculator
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</Link>
							<a
								href={`https://www.tradingview.com/chart/?symbol=BINANCE%3A${encodeURIComponent(asset.pair)}`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>TradingView BINANCE:{asset.pair}</span>
								<ExternalLink
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</a>
							<a
								href={`https://www.coinglass.com/currencies/${encodeURIComponent(asset.symbol)}`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>Coinglass {asset.symbol} OI &amp; Liquidations</span>
								<ExternalLink
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</a>
							<a
								href="https://dmcharts.com/chart/"
								target="_blank"
								rel="noreferrer"
								className="inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700 !no-underline"
							>
								<span>DMCharts</span>
								<ExternalLink
									aria-hidden="true"
									className="size-4 text-slate-600"
								/>
							</a>
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}
