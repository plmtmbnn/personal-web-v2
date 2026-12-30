"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
	Sliders,
	RotateCcw,
	Building,
	Coins,
	Globe,
	Lock,
	Unlock,
} from "lucide-react";
import type { InvestmentCompassData, CompassOutput } from "../types";
import { computeCompass } from "../lib/engine/index";
import { getStateBadge, getStateShortLabel } from "../lib/engine/states";
import { currentMarketInputs } from "../lib/provenance";

interface ScenarioSandboxProps {
	data: InvestmentCompassData;
	liveOutput: CompassOutput;
	initialOpen?: boolean;
	redactNfci?: boolean;
}

export default function ScenarioSandbox({
	data,
	liveOutput,
	initialOpen = false,
	redactNfci = false,
}: ScenarioSandboxProps) {
	const currentData = useMemo(() => currentMarketInputs(data), [data]);

	// Extract initial default values from current (non-stale) live data
	const defaultDxy = currentData.markets.quotes.DXY?.last ?? 103.5;
	const defaultUsdIdr = currentData.markets.quotes.USDIDR?.last ?? 15850;
	const defaultBtcPrice = currentData.markets.quotes.BTC?.last ?? 88000;
	const defaultIhsgPrice =
		currentData.markets.quotes.JKSE?.last ??
		currentData.markets.quotes.IHSG?.last ??
		7200;
	const defaultVix = currentData.markets.quotes.VIX?.last ?? 16.0;
	const defaultHySpread =
		currentData.markets.macro?.BAMLH0A0HYM2?.data?.at(-1)?.value ?? 3.5;
	const defaultRealYield =
		currentData.markets.macro?.DFII10?.data?.at(-1)?.value ?? 1.5;

	// Simulation states
	const [dxy, setDxy] = useState<number>(defaultDxy);
	const [usdIdr, setUsdIdr] = useState<number>(defaultUsdIdr);
	const [btcPrice, setBtcPrice] = useState<number>(defaultBtcPrice);
	const [ihsgPrice, setIhsgPrice] = useState<number>(defaultIhsgPrice);
	const [vix, setVix] = useState<number>(defaultVix);
	const [hySpread, setHySpread] = useState<number>(defaultHySpread);
	const [realYield, setRealYield] = useState<number>(defaultRealYield);
	const [isOpen, setIsOpen] = useState<boolean>(initialOpen);

	const prevDefaultsRef = useRef({
		dxy: defaultDxy,
		usdIdr: defaultUsdIdr,
		btcPrice: defaultBtcPrice,
		ihsgPrice: defaultIhsgPrice,
		vix: defaultVix,
		hySpread: defaultHySpread,
		realYield: defaultRealYield,
	});

	useEffect(() => {
		const prev = prevDefaultsRef.current;
		if (dxy === prev.dxy && defaultDxy !== prev.dxy) setDxy(defaultDxy);
		if (usdIdr === prev.usdIdr && defaultUsdIdr !== prev.usdIdr) {
			setUsdIdr(defaultUsdIdr);
		}
		if (btcPrice === prev.btcPrice && defaultBtcPrice !== prev.btcPrice) {
			setBtcPrice(defaultBtcPrice);
		}
		if (ihsgPrice === prev.ihsgPrice && defaultIhsgPrice !== prev.ihsgPrice) {
			setIhsgPrice(defaultIhsgPrice);
		}
		if (vix === prev.vix && defaultVix !== prev.vix) setVix(defaultVix);
		if (hySpread === prev.hySpread && defaultHySpread !== prev.hySpread) {
			setHySpread(defaultHySpread);
		}
		if (realYield === prev.realYield && defaultRealYield !== prev.realYield) {
			setRealYield(defaultRealYield);
		}
		prevDefaultsRef.current = {
			dxy: defaultDxy,
			usdIdr: defaultUsdIdr,
			btcPrice: defaultBtcPrice,
			ihsgPrice: defaultIhsgPrice,
			vix: defaultVix,
			hySpread: defaultHySpread,
			realYield: defaultRealYield,
		};
	}, [
		defaultDxy,
		defaultUsdIdr,
		defaultBtcPrice,
		defaultIhsgPrice,
		defaultVix,
		defaultHySpread,
		defaultRealYield,
		dxy,
		usdIdr,
		btcPrice,
		ihsgPrice,
		vix,
		hySpread,
		realYield,
	]);

	// Check if simulated parameters have deviated from live data
	const isModified =
		dxy !== defaultDxy ||
		usdIdr !== defaultUsdIdr ||
		btcPrice !== defaultBtcPrice ||
		ihsgPrice !== defaultIhsgPrice ||
		vix !== defaultVix ||
		hySpread !== defaultHySpread ||
		realYield !== defaultRealYield;

	// Reset all sliders back to live telemetry
	const handleReset = () => {
		setDxy(defaultDxy);
		setUsdIdr(defaultUsdIdr);
		setBtcPrice(defaultBtcPrice);
		setIhsgPrice(defaultIhsgPrice);
		setVix(defaultVix);
		setHySpread(defaultHySpread);
		setRealYield(defaultRealYield);
	};

	// Presets for rapid stress-testing
	const applyPreset = (preset: "easing" | "hawkish" | "floor") => {
		if (preset === "easing") {
			setDxy(98.5);
			setUsdIdr(15100);
			setBtcPrice(105000);
			setIhsgPrice(7800);
			setVix(13.5);
			setHySpread(3.0);
			setRealYield(0.8);
		} else if (preset === "hawkish") {
			setDxy(108.0);
			setUsdIdr(17200);
			setBtcPrice(54000);
			setIhsgPrice(6600);
			setVix(32.0);
			setHySpread(5.6);
			setRealYield(2.5);
		} else if (preset === "floor") {
			setDxy(103.0);
			setUsdIdr(15900);
			setBtcPrice(42000);
			setIhsgPrice(6100);
			setVix(24.0);
			setHySpread(4.4);
			setRealYield(1.8);
		}
	};

	// Compute simulated output dynamically in real-time
	const simulatedOutput = useMemo(() => {
		const nowSec = Math.floor(Date.now() / 1000);
		// Clone and update history series for moving averages and altcoin gating
		const simulatedHistory = currentData.markets.history
			? { ...currentData.markets.history }
			: {};

		if (simulatedHistory["BTC-USD"]?.points) {
			const btcPoints = [...simulatedHistory["BTC-USD"].points];
			if (btcPoints.length > 0) {
				const lastPoint = btcPoints[btcPoints.length - 1];
				btcPoints[btcPoints.length - 1] = { ...lastPoint, c: btcPrice };
			} else {
				btcPoints.push({ t: nowSec, c: btcPrice });
			}
			simulatedHistory["BTC-USD"] = {
				...simulatedHistory["BTC-USD"],
				points: btcPoints,
			};
		}

		const idrKey = simulatedHistory["IDR=X"]
			? "IDR=X"
			: simulatedHistory.USDIDR
				? "USDIDR"
				: "IDR=X";
		if (simulatedHistory[idrKey]?.points) {
			const idrPoints = [...simulatedHistory[idrKey].points];
			if (idrPoints.length > 0) {
				const lastPoint = idrPoints[idrPoints.length - 1];
				idrPoints[idrPoints.length - 1] = { ...lastPoint, c: usdIdr };
			} else {
				idrPoints.push({ t: nowSec, c: usdIdr });
			}
			simulatedHistory[idrKey] = {
				...simulatedHistory[idrKey],
				points: idrPoints,
			};
		}

		const jkseKey = simulatedHistory["^JKSE"]
			? "^JKSE"
			: simulatedHistory.JKSE
				? "JKSE"
				: "^JKSE";
		if (simulatedHistory[jkseKey]?.points) {
			const jksePoints = [...simulatedHistory[jkseKey].points];
			if (jksePoints.length > 0) {
				const lastPoint = jksePoints[jksePoints.length - 1];
				jksePoints[jksePoints.length - 1] = { ...lastPoint, c: ihsgPrice };
			} else {
				jksePoints.push({ t: nowSec, c: ihsgPrice });
			}
			simulatedHistory[jkseKey] = {
				...simulatedHistory[jkseKey],
				points: jksePoints,
			};
		}

		if (simulatedHistory["DX-Y.NYB"]?.points) {
			const dxyPoints = [...simulatedHistory["DX-Y.NYB"].points];
			if (dxyPoints.length > 0) {
				const lastPoint = dxyPoints[dxyPoints.length - 1];
				dxyPoints[dxyPoints.length - 1] = { ...lastPoint, c: dxy };
			} else {
				dxyPoints.push({ t: nowSec, c: dxy });
			}
			simulatedHistory["DX-Y.NYB"] = {
				...simulatedHistory["DX-Y.NYB"],
				points: dxyPoints,
			};
		}

		const liveEido = currentData.markets.quotes.EIDO?.last ?? null;
		const eidoFactor =
			liveEido != null && defaultIhsgPrice > 0 && defaultUsdIdr > 0
				? (ihsgPrice / defaultIhsgPrice) * (defaultUsdIdr / usdIdr)
				: 1;
		const simEido = liveEido != null ? liveEido * eidoFactor : null;
		if (simEido != null && simulatedHistory.EIDO?.points) {
			const eidoPoints = [...simulatedHistory.EIDO.points];
			if (eidoPoints.length > 0) {
				eidoPoints[eidoPoints.length - 1] = {
					...eidoPoints[eidoPoints.length - 1],
					c: simEido,
				};
			}
			simulatedHistory.EIDO = {
				...simulatedHistory.EIDO,
				points: eidoPoints,
			};
		}

		const liveMvrv = currentData.markets.cryptoOnChain?.mvrvRatio;
		const simMvrv =
			liveMvrv != null && defaultBtcPrice > 0
				? Number(((liveMvrv * btcPrice) / defaultBtcPrice).toFixed(2))
				: liveMvrv;

		const simMacro = { ...currentData.markets.macro };
		if (simMacro.BAMLH0A0HYM2?.data?.length) {
			const rows = [...simMacro.BAMLH0A0HYM2.data];
			rows[rows.length - 1] = { ...rows[rows.length - 1], value: hySpread };
			simMacro.BAMLH0A0HYM2 = { ...simMacro.BAMLH0A0HYM2, data: rows };
		}
		if (simMacro.DFII10?.data?.length) {
			const rows = [...simMacro.DFII10.data];
			rows[rows.length - 1] = { ...rows[rows.length - 1], value: realYield };
			simMacro.DFII10 = { ...simMacro.DFII10, data: rows };
		}

		// Deep clone data structures for simulation
		const simulatedData: InvestmentCompassData = {
			...currentData,
			markets: {
				...currentData.markets,
				macro: simMacro,
				history: simulatedHistory,
				cryptoOnChain: currentData.markets.cryptoOnChain
					? {
							...currentData.markets.cryptoOnChain,
							mvrvRatio: simMvrv,
						}
					: currentData.markets.cryptoOnChain,
				quotes: {
					...currentData.markets.quotes,
					...(currentData.markets.quotes.VIX
						? {
								VIX: {
									...currentData.markets.quotes.VIX,
									last: vix,
									changePct:
										defaultVix > 0
											? ((vix - defaultVix) / defaultVix) * 100
											: 0,
								},
							}
						: {}),
					...(simEido != null && currentData.markets.quotes.EIDO
						? {
								EIDO: {
									...currentData.markets.quotes.EIDO,
									last: simEido,
									changePct:
										liveEido && liveEido > 0
											? ((simEido - liveEido) / liveEido) * 100
											: currentData.markets.quotes.EIDO.changePct,
								},
							}
						: {}),
					...(currentData.markets.quotes.DXY
						? {
								DXY: {
									...currentData.markets.quotes.DXY,
									last: dxy,
									changePct:
										defaultDxy > 0
											? ((dxy - defaultDxy) / defaultDxy) * 100
											: 0,
								},
							}
						: {}),
					...(currentData.markets.quotes.USDIDR
						? {
								USDIDR: {
									...currentData.markets.quotes.USDIDR,
									last: usdIdr,
									changePct:
										defaultUsdIdr > 0
											? ((usdIdr - defaultUsdIdr) / defaultUsdIdr) * 100
											: 0,
								},
							}
						: {}),
					...(currentData.markets.quotes.BTC
						? {
								BTC: {
									...currentData.markets.quotes.BTC,
									last: btcPrice,
									changePct:
										defaultBtcPrice > 0
											? ((btcPrice - defaultBtcPrice) / defaultBtcPrice) * 100
											: 0,
								},
							}
						: {}),
					...(currentData.markets.quotes.JKSE
						? {
								JKSE: {
									...currentData.markets.quotes.JKSE,
									last: ihsgPrice,
									high52w: Math.max(
										currentData.markets.quotes.JKSE.high52w ?? 0,
										ihsgPrice,
									),
									changePct:
										defaultIhsgPrice > 0
											? ((ihsgPrice - defaultIhsgPrice) / defaultIhsgPrice) *
												100
											: 0,
								},
							}
						: {}),
					...(currentData.markets.quotes.IHSG
						? {
								IHSG: {
									...currentData.markets.quotes.IHSG,
									last: ihsgPrice,
									high52w: Math.max(
										currentData.markets.quotes.IHSG.high52w ?? 0,
										ihsgPrice,
									),
									changePct:
										defaultIhsgPrice > 0
											? ((ihsgPrice - defaultIhsgPrice) / defaultIhsgPrice) *
												100
											: 0,
								},
							}
						: {}),
				},
			},
		};

		const simulatedKeys = new Set<string>();
		if (dxy !== defaultDxy) {
			simulatedKeys.add("quote:DXY");
			simulatedKeys.add("history:DX-Y.NYB");
		}
		if (usdIdr !== defaultUsdIdr) {
			simulatedKeys.add("quote:USDIDR");
			simulatedKeys.add(`history:${idrKey}`);
		}
		if (btcPrice !== defaultBtcPrice) {
			simulatedKeys.add("quote:BTC");
			simulatedKeys.add("history:BTC-USD");
		}
		if (ihsgPrice !== defaultIhsgPrice) {
			simulatedKeys.add("quote:JKSE");
			simulatedKeys.add("quote:IHSG");
			simulatedKeys.add(`history:${jkseKey}`);
			if (simEido != null) {
				simulatedKeys.add("quote:EIDO");
				simulatedKeys.add("history:EIDO");
			}
		}
		if (vix !== defaultVix) simulatedKeys.add("quote:VIX");
		if (hySpread !== defaultHySpread) simulatedKeys.add("macro:BAMLH0A0HYM2");
		if (realYield !== defaultRealYield) simulatedKeys.add("macro:DFII10");

		return computeCompass(simulatedData, undefined, {
			simulatedKeys,
			redactNfci,
			disableHysteresis: true,
		});
	}, [
		currentData,
		dxy,
		usdIdr,
		btcPrice,
		ihsgPrice,
		vix,
		hySpread,
		realYield,
		defaultDxy,
		defaultUsdIdr,
		defaultBtcPrice,
		defaultIhsgPrice,
		defaultVix,
		defaultHySpread,
		defaultRealYield,
		redactNfci,
	]);

	const liveGlobal = liveOutput.regimes.global;
	const liveIhsg = liveOutput.regimes.ihsg;
	const liveCrypto = liveOutput.regimes.crypto;

	const simGlobal = simulatedOutput.regimes.global;
	const simIhsg = simulatedOutput.regimes.ihsg;
	const simCrypto = simulatedOutput.regimes.crypto;
	const simIhsgState =
		simulatedOutput.permissions.ihsg.mandate?.state ?? simIhsg.state;
	const simCryptoState =
		simulatedOutput.permissions.crypto.mandate?.state ?? simCrypto.state;

	return (
		<div className="space-y-4">
			{/* Section Header */}
			<div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="text-xl font-bold text-slate-900 tracking-tight">
							Scenario test
						</h2>
						{isModified ? (
							<span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
								Simulation
							</span>
						) : (
							<span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
								Current data
							</span>
						)}
					</div>
					<p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
						Test how market regimes change under hypothetical dollar, FX, price,
						credit spread, and volatility shocks.
					</p>
				</div>

				<div className="flex items-center gap-2 self-start sm:self-auto">
					{isModified && (
						<button
							type="button"
							onClick={handleReset}
							className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
						>
							<RotateCcw className="w-3.5 h-3.5" />
							Reset
						</button>
					)}
					<button
						type="button"
						aria-expanded={isOpen}
						aria-controls="investment-scenarios"
						onClick={() => setIsOpen(!isOpen)}
						className={`inline-flex min-h-11 items-center gap-2 shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs ${
							isOpen
								? "bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-800"
								: "bg-slate-900 hover:bg-slate-800 text-white"
						}`}
					>
						<Sliders className="w-3.5 h-3.5" />
						<span>{isOpen ? "Close scenarios" : "Test a scenario"}</span>
					</button>
				</div>
			</div>

			{isOpen && (
				<div
					id="investment-scenarios"
					className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs space-y-6"
				>
					{/* Scenario Presets Strip */}
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-xs font-bold text-slate-500 mr-1">
							Presets:
						</span>
						<button
							type="button"
							onClick={() => applyPreset("easing")}
							className="min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100/70 transition-colors cursor-pointer"
						>
							Liquidity easing (DXY 98.5)
						</button>
						<button
							type="button"
							onClick={() => applyPreset("hawkish")}
							className="min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200/80 hover:bg-rose-100/70 transition-colors cursor-pointer"
						>
							Dollar squeeze (DXY 108)
						</button>
						<button
							type="button"
							onClick={() => applyPreset("floor")}
							className="min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100/70 transition-colors cursor-pointer"
						>
							BTC at $42,000
						</button>
					</div>

					{/* Sliders Grid */}
					<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
						{/* 1. DXY Slider */}
						<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-xs font-bold text-slate-700">
									US Dollar Index (DXY)
								</span>
								<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
									{dxy.toFixed(1)}
								</span>
							</div>
							<input
								type="range"
								aria-label="Simulated US Dollar Index (DXY)"
								min="95.0"
								max="112.0"
								step="0.5"
								value={dxy}
								onChange={(e) => setDxy(parseFloat(e.target.value))}
								className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
							/>
							<div className="flex justify-between gap-1 text-xs font-semibold text-slate-500 tabular-nums">
								<span>95.0</span>
								<span>Live: {defaultDxy.toFixed(1)}</span>
								<span>112.0</span>
							</div>
						</div>

						{/* 2. USD/IDR Slider */}
						<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-xs font-bold text-slate-700">
									USD / IDR FX Rate
								</span>
								<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
									Rp {Math.round(usdIdr).toLocaleString("id-ID")}
								</span>
							</div>
							<input
								type="range"
								aria-label="Simulated USD/IDR FX Rate"
								min="14500"
								max="18000"
								step="50"
								value={usdIdr}
								onChange={(e) => setUsdIdr(parseFloat(e.target.value))}
								className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
							/>
							<div className="flex justify-between gap-1 text-xs font-semibold text-slate-500 tabular-nums">
								<span>{(14500).toLocaleString("id-ID")}</span>
								<span>
									Live: {Math.round(defaultUsdIdr).toLocaleString("id-ID")}
								</span>
								<span>{(18000).toLocaleString("id-ID")}</span>
							</div>
						</div>

						{/* 3. Bitcoin Price Slider */}
						<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-xs font-bold text-slate-700">
									Bitcoin Price (BTC)
								</span>
								<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
									${Math.round(btcPrice).toLocaleString("en-US")}
								</span>
							</div>
							<input
								type="range"
								aria-label="Simulated Bitcoin Price"
								min="30000"
								max="150000"
								step="1000"
								value={btcPrice}
								onChange={(e) => setBtcPrice(parseFloat(e.target.value))}
								className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
							/>
							<div className="flex justify-between gap-1 text-xs font-semibold text-slate-500 tabular-nums">
								<span>$30K</span>
								<span>
									Live: ${Math.round(defaultBtcPrice).toLocaleString("en-US")}
								</span>
								<span>$150K</span>
							</div>
						</div>

						{/* 4. IHSG Index Level Slider */}
						<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="text-xs font-bold text-slate-700">
									IHSG Index Level
								</span>
								<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
									{Math.round(ihsgPrice).toLocaleString("en-US")}
								</span>
							</div>
							<input
								type="range"
								aria-label="Simulated IHSG Index Level"
								min="5500"
								max="8500"
								step="25"
								value={ihsgPrice}
								onChange={(e) => setIhsgPrice(parseFloat(e.target.value))}
								className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
							/>
							<div className="flex justify-between gap-1 text-xs font-semibold text-slate-500 tabular-nums">
								<span>{(5500).toLocaleString("en-US")}</span>
								<span>
									Live: {Math.round(defaultIhsgPrice).toLocaleString("en-US")}
								</span>
								<span>{(8500).toLocaleString("en-US")}</span>
							</div>
						</div>
					</div>

					{/* Advanced Macro Credit & Volatility Shocks */}
					<details className="group border-t border-slate-100 pt-2">
						<summary className="min-h-11 cursor-pointer py-2 text-xs font-bold text-slate-700 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900">
							Advanced credit and volatility shocks (VIX, HY spread, 10Y real
							yield)
						</summary>
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 pb-1">
							<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs font-bold text-slate-700">
										CBOE VIX
									</span>
									<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80">
										{vix.toFixed(1)}
									</span>
								</div>
								<input
									type="range"
									aria-label="Simulated CBOE VIX"
									min="10"
									max="50"
									step="0.5"
									value={vix}
									onChange={(e) => setVix(parseFloat(e.target.value))}
									className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
								/>
							</div>
							<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs font-bold text-slate-700">
										HY OAS Spread
									</span>
									<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80">
										{hySpread.toFixed(2)}%
									</span>
								</div>
								<input
									type="range"
									aria-label="Simulated High-Yield OAS Spread"
									min="2.5"
									max="8.0"
									step="0.1"
									value={hySpread}
									onChange={(e) => setHySpread(parseFloat(e.target.value))}
									className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
								/>
							</div>
							<div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 space-y-3">
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs font-bold text-slate-700">
										10Y Real Yield
									</span>
									<span className="text-sm font-bold tabular-nums text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200/80">
										{realYield.toFixed(2)}%
									</span>
								</div>
								<input
									type="range"
									aria-label="Simulated US 10Y Real Yield"
									min="-0.5"
									max="3.5"
									step="0.1"
									value={realYield}
									onChange={(e) => setRealYield(parseFloat(e.target.value))}
									className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
								/>
							</div>
						</div>
					</details>

					{/* Simulated Regime Impact Cards */}
					<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
						{/* Global Macro Delta */}
						<div className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2">
									<Globe className="w-4 h-4 text-slate-600" />
									<span className="text-xs font-bold text-slate-900">
										Global Macro
									</span>
								</div>
								<span
									className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${getStateBadge(simGlobal.state)}`}
								>
									{getStateShortLabel(simGlobal.state)}
								</span>
							</div>

							<div className="flex items-baseline justify-between">
								<div className="flex items-baseline gap-2">
									<span className="text-2xl font-bold tabular-nums text-slate-900">
										{simGlobal.score}
									</span>
									<span className="text-xs font-bold text-slate-500">
										/ 100
									</span>
								</div>
								<div className="flex items-center gap-1 tabular-nums">
									<span className="text-xs font-bold text-slate-500">
										Live: {liveGlobal.score}
									</span>
									{simGlobal.score !== liveGlobal.score && (
										<span
											className={`text-xs font-bold ml-1 ${
												simGlobal.score > liveGlobal.score
													? "text-emerald-700"
													: "text-rose-700"
											}`}
										>
											{simGlobal.score > liveGlobal.score
												? `+${simGlobal.score - liveGlobal.score}`
												: simGlobal.score - liveGlobal.score}
										</span>
									)}
								</div>
							</div>
							<p className="text-xs text-slate-500 font-medium leading-relaxed">
								{simGlobal.headline}
							</p>
						</div>

						{/* IHSG Delta */}
						<div className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2">
									<Building className="w-4 h-4 text-slate-600" />
									<span className="text-xs font-bold text-slate-900">
										IHSG (IDX)
									</span>
								</div>
								<span
									className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${getStateBadge(simIhsgState)}`}
								>
									{getStateShortLabel(simIhsgState)}
								</span>
							</div>

							<div className="flex items-baseline justify-between">
								<div className="flex items-baseline gap-2">
									<span className="text-2xl font-bold tabular-nums text-slate-900">
										{simIhsg.score}
									</span>
									<span className="text-xs font-bold text-slate-500">
										/ 100
									</span>
								</div>
								<div className="flex items-center gap-1 tabular-nums">
									<span className="text-xs font-bold text-slate-500">
										Live: {liveIhsg.score}
									</span>
									{simIhsg.score !== liveIhsg.score && (
										<span
											className={`text-xs font-bold ml-1 ${
												simIhsg.score > liveIhsg.score
													? "text-emerald-700"
													: "text-rose-700"
											}`}
										>
											{simIhsg.score > liveIhsg.score
												? `+${simIhsg.score - liveIhsg.score}`
												: simIhsg.score - liveIhsg.score}
										</span>
									)}
								</div>
							</div>
							<p className="text-xs text-slate-500 font-medium leading-relaxed">
								{simIhsg.headline}
							</p>
						</div>

						{/* Crypto Delta */}
						<div className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2">
									<Coins className="w-4 h-4 text-slate-600" />
									<span className="text-xs font-bold text-slate-900">
										Crypto (Digital Assets)
									</span>
								</div>
								<span
									className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${getStateBadge(simCryptoState)}`}
								>
									{getStateShortLabel(simCryptoState)}
								</span>
							</div>

							<div className="flex items-baseline justify-between">
								<div className="flex items-baseline gap-2">
									<span className="text-2xl font-bold tabular-nums text-slate-900">
										{simCrypto.score}
									</span>
									<span className="text-xs font-bold text-slate-500">
										/ 100
									</span>
								</div>
								<div className="flex items-center gap-1 tabular-nums">
									<span className="text-xs font-bold text-slate-500">
										Live: {liveCrypto.score}
									</span>
									{simCrypto.score !== liveCrypto.score && (
										<span
											className={`text-xs font-bold ml-1 ${
												simCrypto.score > liveCrypto.score
													? "text-emerald-700"
													: "text-rose-700"
											}`}
										>
											{simCrypto.score > liveCrypto.score
												? `+${simCrypto.score - liveCrypto.score}`
												: simCrypto.score - liveCrypto.score}
										</span>
									)}
								</div>
							</div>
							<p className="text-xs text-slate-500 font-medium leading-relaxed">
								{simCrypto.headline}
							</p>
						</div>
					</div>

					{/* Permissions & Altcoin Gating Delta Strip */}
					<div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
						<div className="flex items-center gap-2.5">
							<div className="w-7 h-7 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-2xs">
								{simulatedOutput.permissions.altcoins.swing.status ===
									"allowed" ||
								simulatedOutput.permissions.altcoins.swing.status ===
									"selective" ? (
									<Unlock className="w-3.5 h-3.5 text-emerald-700" />
								) : (
									<Lock className="w-3.5 h-3.5 text-rose-500" />
								)}
							</div>
							<div>
								<span className="font-bold text-slate-900">
									Altcoin Gating Protocol:
								</span>{" "}
								<span className="text-slate-600 font-medium">
									{simulatedOutput.permissions.altcoins.swing.reason}
								</span>
							</div>
						</div>
						<div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
							<span className="text-xs font-bold text-slate-500">Status:</span>
							<span
								className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
									simulatedOutput.permissions.altcoins.swing.status ===
									"allowed"
										? "bg-emerald-50 text-emerald-800 border-emerald-200"
										: simulatedOutput.permissions.altcoins.swing.status ===
												"selective"
											? "bg-amber-50 text-amber-800 border-amber-200"
											: "bg-rose-50 text-rose-800 border-rose-200"
								}`}
							>
								{simulatedOutput.permissions.altcoins.swing.label}
							</span>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
