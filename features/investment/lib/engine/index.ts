import { currentMarketInputs } from "../provenance";
import type { InvestmentCompassData, CompassOutput } from "../../types";
import {
	DEFAULT_THRESHOLDS,
	type InvestmentThresholds,
} from "../../config/thresholds";
import { scoreGlobalLiquidity } from "./global";
import { scoreIhsg } from "./ihsg";
import { scoreCrypto } from "./crypto";
import { derivePermissions } from "./permissions";
import { deriveAlerts } from "./alerts";
import { buildDynamicPlaybooks } from "../../data/playbooks";
import { getActiveSeasonality } from "../../data/seasonality";
import {
	CALENDAR_VERSION,
	getUpcomingEvents,
	getCriticalPreAlerts,
} from "../../data/events";
import {
	downsideRealizedVol,
	drawdownFromHigh,
	getHalvingCyclePhase,
	rollingCorrelation,
	sma,
	trailingHigh,
} from "../indicators";
import { enforceEvidence, MODEL_VERSION } from "./evidence";
import { getStateLabel } from "./states";
import {
	computeGlobalLeading,
	computeIhsgLeading,
	computeCryptoLeading,
} from "./leading";

export function computeCompass(
	input: InvestmentCompassData,
	thresholds: InvestmentThresholds = DEFAULT_THRESHOLDS,
	options?: {
		/** Quote, macro, or history keys overridden by ScenarioSandbox; bypasses stale stripping. */
		simulatedKeys?: Set<string>;
		redactNfci?: boolean;
	},
): CompassOutput {
	const asOf = new Date(input.fetchedAt);
	if (!Number.isFinite(asOf.getTime()))
		throw new Error("Compass assessment time is invalid");
	const filtered = currentMarketInputs(input);
	const simKeys = options?.simulatedKeys;
	const data: InvestmentCompassData =
		simKeys && simKeys.size > 0
			? {
					...filtered,
					markets: {
						...filtered.markets,
						quotes: {
							...filtered.markets.quotes,
							...Object.fromEntries(
								Object.entries(input.markets.quotes).filter(([k]) =>
									simKeys.has(`quote:${k}`),
								),
							),
						},
						macro: {
							...filtered.markets.macro,
							...Object.fromEntries(
								Object.entries(input.markets.macro).filter(([k]) =>
									simKeys.has(`macro:${k}`),
								),
							),
						},
						history: {
							...filtered.markets.history,
							...Object.fromEntries(
								Object.entries(input.markets.history ?? {}).filter(([k]) =>
									simKeys.has(`history:${k}`),
								),
							),
						},
					},
				}
			: filtered;
	const priorAgeMs = data.previousSnapshot?.asOf
		? asOf.getTime() - Date.parse(data.previousSnapshot.asOf)
		: Infinity;
	const hasFreshPrior =
		Number.isFinite(priorAgeMs) &&
		priorAgeMs >= 0 &&
		priorAgeMs <= 48 * 3_600_000;
	const priorIhsgState = hasFreshPrior
		? (data.previousSnapshot?.regimesRaw?.ihsg ?? data.previousSnapshot?.regime)
		: undefined;
	const priorCryptoState = hasFreshPrior
		? data.previousSnapshot?.regimesRaw?.crypto
		: undefined;
	const priorGlobalState = hasFreshPrior
		? (data.previousSnapshot?.regimesRaw?.global ??
			(data.previousSnapshot?.scores?.global != null
				? data.previousSnapshot.scores.global >= thresholds.scoring.riskOnMin
					? "risk_on"
					: "selective"
				: undefined))
		: undefined;

	// 1. Score Global Macro Liquidity
	const globalRegime = enforceEvidence(
		scoreGlobalLiquidity(data, thresholds, { redactNfci: options?.redactNfci }),
		thresholds,
	);
	if (
		priorGlobalState &&
		priorGlobalState !== "risk_on" &&
		globalRegime.state === "risk_on" &&
		globalRegime.score < thresholds.scoring.riskOnMin + 2
	) {
		globalRegime.state = "selective";
		globalRegime.tone = "neutral";
	}

	// 2. Score IHSG (takes global score as carry-in weight)
	const ihsgRegime = enforceEvidence(
		scoreIhsg(data, thresholds, globalRegime, priorIhsgState),
		thresholds,
		globalRegime,
	);

	// 3. Score Crypto (takes global score as carry-in weight)
	const cryptoRegime = enforceEvidence(
		scoreCrypto(data, thresholds, globalRegime, priorCryptoState),
		thresholds,
		globalRegime,
	);

	// 3b. Orthogonal Leading & Inflection Pulse (strictly advisory)
	globalRegime.leading = computeGlobalLeading(data, globalRegime.state, {
		redactNfci: options?.redactNfci,
	});
	ihsgRegime.leading = computeIhsgLeading(data, ihsgRegime.state);
	cryptoRegime.leading = computeCryptoLeading(data, cryptoRegime.state);

	// 4. Calculate Realized Volatilities & Indicators for Gating
	const ihsgHistory =
		data.markets.history?.["^JKSE"]?.points ??
		data.markets.history?.JKSE?.points ??
		[];
	const btcHistory = data.markets.history?.["BTC-USD"]?.points ?? [];

	const ihsgVol = downsideRealizedVol(ihsgHistory, 30, 252);
	const btcVol = downsideRealizedVol(btcHistory, 30, 365);
	const btcPrice = data.markets.quotes.BTC?.last ?? null;
	const btcMa200 = sma(btcHistory, 200);
	const btcTrendFactor = cryptoRegime.factors.find(
		(factor) => factor.key === "btc_trend",
	);
	const btcAbove200 = btcTrendFactor
		? btcTrendFactor.direction !== "bearish"
		: btcPrice != null && btcMa200 != null
			? btcPrice >= btcMa200
			: false;
	const ethHistory = data.markets.history?.["ETH-USD"]?.points ?? [];
	let ethBtcAbove50Ma: boolean | null = null;
	if (ethHistory.length >= 50 && btcHistory.length >= 50) {
		const btcByDay = new Map(
			btcHistory.map((p) => [Math.floor((p.t ?? 0) / 86400), p.c]),
		);
		const ethBtcSeries = ethHistory
			.map((p) => {
				const btcC = btcByDay.get(Math.floor((p.t ?? 0) / 86400));
				return btcC && btcC > 0 ? { c: p.c / btcC, t: p.t } : null;
			})
			.filter(Boolean) as Array<{ c: number; t?: number }>;
		const ethBtcMa50 = sma(ethBtcSeries, 50);
		const latestRatio = ethBtcSeries[ethBtcSeries.length - 1]?.c ?? null;
		if (latestRatio != null && ethBtcMa50 != null) {
			ethBtcAbove50Ma = latestRatio >= ethBtcMa50;
		}
	}
	const btcDominance = data.markets.cryptoGlobal?.btcDominance ?? null;
	const totalMcap = data.markets.cryptoGlobal?.totalMarketCapUsd ?? null;
	const stableSupply =
		data.markets.cryptoFlows?.totalStablecoinSupplyUsd ?? null;
	const adjustedBtcDominance =
		btcDominance != null &&
		totalMcap != null &&
		stableSupply != null &&
		totalMcap > stableSupply
			? (btcDominance * totalMcap) / (totalMcap - stableSupply)
			: null;

	const upcomingEvents = getUpcomingEvents(60, undefined, asOf);
	const criticalPreAlerts = getCriticalPreAlerts(upcomingEvents, asOf);
	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	const ihsgPrice = ihsgQuote?.last ?? null;
	const effectiveIhsgHigh =
		Math.max(
			ihsgQuote?.high52w ?? 0,
			trailingHigh(ihsgHistory, 252) ?? 0,
			ihsgPrice ?? 0,
		) || null;
	const ihsgDrawdownPct = drawdownFromHigh(ihsgPrice, effectiveIhsgHigh);
	const spxHistory = data.markets.history?.["^GSPC"]?.points ?? [];
	const correlation30d = {
		ihsgBtc: rollingCorrelation(ihsgHistory, btcHistory, 30),
		btcSpx:
			spxHistory.length >= 21
				? rollingCorrelation(btcHistory, spxHistory, 30)
				: null,
	};

	const id10yQuote = data.markets.quotes.ID10Y?.last ?? null;
	const biRateLatest =
		data.markets.macro?.BI_POLICY_RATE?.data?.at(-1)?.value ?? null;
	const safeBucketCarry =
		id10yQuote != null
			? {
					netCarryPct: Number((id10yQuote * 0.9).toFixed(2)),
					carrySource: `ID10Y ${id10yQuote.toFixed(2)}% net 10% tax`,
				}
			: biRateLatest != null
				? {
						netCarryPct: Number((biRateLatest * 0.9).toFixed(2)),
						carrySource: `BI Rate ${biRateLatest.toFixed(2)}% net 10% tax`,
					}
				: undefined;

	// 5. Derive Centralized Permissions Matrix
	const permissions = derivePermissions(
		globalRegime,
		ihsgRegime,
		cryptoRegime,
		thresholds,
		{
			ihsgRealizedVol: ihsgVol,
			btcRealizedVol: btcVol,
			btcDominance,
			adjustedBtcDominance,
			btcAbove200Ma: btcAbove200,
			ethBtcAbove50Ma,
			ihsgDrawdownPct,
			imminentCriticalEvents: criticalPreAlerts,
			correlation30d,
			commodityQuotes: {
				oilBrentChangePct: data.markets.quotes.OIL_BRENT?.changePct ?? null,
				goldChangePct: data.markets.quotes.GOLD?.changePct ?? null,
				copperChangePct: data.markets.quotes.COPPER?.changePct ?? null,
			},
			safeBucketCarry,
		},
	);
	for (const regime of [globalRegime, ihsgRegime, cryptoRegime]) {
		if (regime.missingFactors?.length)
			permissions.summaryNotes.push(
				`${regime.marketName}: missing ${regime.missingFactors.join(", ")}. Coverage ${Math.round(regime.coverage * 100)}%.`,
			);
		if (regime.state === "insufficient" && regime.id !== "global") {
			permissions[regime.id].dca = {
				status: "paused",
				label: "Paused",
				reason: regime.diagnosis,
			};
			const mandate = permissions[regime.id].mandate;
			if (mandate) mandate.dcaPace = "paused";
		}
	}

	// 6. Actionable Playbook Scripts (Interpolating live telemetry and effective states)
	const playbooks = buildDynamicPlaybooks(
		data,
		{
			global: globalRegime,
			ihsg: ihsgRegime,
			crypto: cryptoRegime,
		},
		permissions,
		thresholds,
	);

	// 7. Delta and Volatility Alerts
	const alerts = deriveAlerts(data, thresholds, {
		global: globalRegime,
		ihsg: ihsgRegime,
		crypto: cryptoRegime,
	});

	// 8. Static & Cycle Context
	const activeSeasonality = getActiveSeasonality(asOf);
	const halvingCycle = getHalvingCyclePhase(asOf);

	const dailyBrief = {
		global: `${getStateLabel(globalRegime.state)} (${globalRegime.score}/100): ${globalRegime.headline}.`,
		ihsg: `${getStateLabel(permissions.ihsg.mandate?.state ?? ihsgRegime.state)} (${ihsgRegime.score}/100): Swing ${permissions.ihsg.swing.label}, Core ${permissions.ihsg.dca.label}.`,
		crypto: `${getStateLabel(permissions.crypto.mandate?.state ?? cryptoRegime.state)} (${cryptoRegime.score}/100): Swing ${permissions.crypto.swing.label}, Altcoins ${permissions.altcoins.swing.label}.`,
	};

	return {
		modelVersion: MODEL_VERSION,
		calendarVersion: CALENDAR_VERSION,
		calendarNote:
			input.fetchedAt.slice(0, 10) < CALENDAR_VERSION
				? `Recomputed with calendar revision ${CALENDAR_VERSION}. The historical schedule revision is unavailable; use the saved output for original event evidence.`
				: !upcomingEvents.some(
							(event) =>
								event.verified && event.date >= input.fetchedAt.slice(0, 10),
						)
					? "No verified FOMC dates are available in this window. Recurrence estimates are context only."
					: undefined,
		evaluatedAt: input.fetchedAt,
		dailyBrief,
		regimes: {
			global: globalRegime,
			ihsg: ihsgRegime,
			crypto: cryptoRegime,
		},
		permissions,
		playbooks,
		alerts,
		activeSeasonality,
		upcomingEvents,
		criticalPreAlerts,
		halvingCycle,
	};
}

export * from "./global";
export * from "./ihsg";
export * from "./crypto";
export * from "./permissions";
export * from "./alerts";
export * from "./states";
export * from "./leading";
