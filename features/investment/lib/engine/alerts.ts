import type {
	InvestmentCompassData,
	CompassAlert,
	MarketRegimeScore,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import { returnZScore } from "../indicators";

function isFreshQuote(
	lastTime?: string | null,
	referenceTime?: string | number,
	maxHours = 72,
): boolean {
	if (!lastTime || referenceTime == null) return false;
	const elapsed =
		new Date(referenceTime).getTime() - new Date(lastTime).getTime();
	return (
		Number.isFinite(elapsed) &&
		elapsed >= 0 &&
		elapsed <= maxHours * 3600 * 1000
	);
}

export function deriveAlerts(
	data: InvestmentCompassData,
	thresholds: InvestmentThresholds,
	regimes?: {
		global: MarketRegimeScore;
		ihsg: MarketRegimeScore;
		crypto: MarketRegimeScore;
	},
): CompassAlert[] {
	const alerts: CompassAlert[] = [];

	// 1. IHSG Domestic Sell-off (2-sigma or extreme hard floor)
	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	const ihsgHistory =
		data.markets.history?.["^JKSE"]?.points ??
		data.markets.history?.JKSE?.points ??
		[];
	const ihsgZ = returnZScore(ihsgHistory, 20, ihsgQuote?.changePct);
	const ihsgTriggered =
		ihsgQuote?.changePct != null &&
		ihsgQuote.changePct <= thresholds.ihsg.overnightSelloffPct &&
		(ihsgZ == null || ihsgZ <= -2.0 || ihsgQuote.changePct <= -2.0);
	if (ihsgTriggered && isFreshQuote(ihsgQuote.lastTime, data.fetchedAt)) {
		alerts.push({
			id: "ihsg-selloff",
			title: "IHSG Domestic Sell-off",
			message: `Indonesia Composite dropped ${ihsgQuote.changePct!.toFixed(2)}% in the latest session. Emerging market risk-off pressure.`,
			type: "danger",
			asOf: ihsgQuote.lastTime ?? undefined,
		});
	}

	// 2. USD/IDR Surge (2-sigma or hard surge)
	const usdIdrQuote = data.markets.quotes.USDIDR;
	const usdIdrHistory = data.markets.history?.["IDR=X"]?.points ?? [];
	const idrZ = returnZScore(usdIdrHistory, 20, usdIdrQuote?.changePct);
	const idrTriggered =
		usdIdrQuote?.changePct != null &&
		usdIdrQuote.changePct >= thresholds.usdIdr.overnightSurgePct &&
		(idrZ == null || idrZ >= 2.0 || usdIdrQuote.changePct >= 1.0);
	if (idrTriggered && isFreshQuote(usdIdrQuote.lastTime, data.fetchedAt)) {
		alerts.push({
			id: "usdidr-spike",
			title: "Rupiah Rapid Depreciation",
			message: `USD/IDR jumped +${usdIdrQuote.changePct!.toFixed(2)}% to Rp ${Math.round(usdIdrQuote.last ?? 0).toLocaleString("id-ID")}. Domestic liquidity headwind.`,
			type: "danger",
			asOf: usdIdrQuote.lastTime ?? undefined,
		});
	}

	// 3. VIX Volatility Shock (fixed severity order: panic >= 28 is danger, >= 25 is warning)
	const vixQuote = data.markets.quotes.VIX;
	if (
		vixQuote?.last != null &&
		Number.isFinite(vixQuote.last) &&
		vixQuote.last >= thresholds.vix.panic &&
		isFreshQuote(vixQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "vix-panic",
			title: "VIX panic threshold reached",
			message: `VIX is ${vixQuote.last.toFixed(1)} (>= ${thresholds.vix.panic}). High systemic volatility; verify entry restrictions in Trading limits.`,
			type: "danger",
			asOf: vixQuote.lastTime ?? undefined,
		});
	} else if (
		vixQuote?.changePct != null &&
		vixQuote.changePct >= 10.0 &&
		isFreshQuote(vixQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "vix-shock",
			title: "Volatility Shock",
			message: `CBOE VIX spiked +${vixQuote.changePct.toFixed(1)}% to ${vixQuote.last?.toFixed(1)}. Global equity risk repricing underway.`,
			type: "danger",
			asOf: vixQuote.lastTime ?? undefined,
		});
	} else if (
		vixQuote?.last != null &&
		vixQuote.last >= 25.0 &&
		isFreshQuote(vixQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "vix-elevated",
			title: "Elevated VIX Volatility Regime",
			message: `CBOE VIX sits in elevated territory at ${vixQuote.last.toFixed(1)} (>= 25.0). Tighten stops and check Trading limits.`,
			type: "warning",
			asOf: vixQuote.lastTime ?? undefined,
		});
	} else if (
		vixQuote?.changePct != null &&
		vixQuote.changePct <= -10.0 &&
		isFreshQuote(vixQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "vix-crush",
			title: "Volatility Crush",
			message: `VIX compressed ${vixQuote.changePct.toFixed(1)}%. Orderly market pricing.`,
			type: "positive",
			asOf: vixQuote.lastTime ?? undefined,
		});
	}

	// 4. US Dollar Surge (2-sigma or >= +1.0%)
	const dxyQuote = data.markets.quotes.DXY;
	const dxyHistory = data.markets.history?.["DX-Y.NYB"]?.points ?? [];
	const dxyZ = returnZScore(dxyHistory, 20, dxyQuote?.changePct);
	const dxyTriggered =
		dxyQuote?.changePct != null &&
		dxyQuote.changePct >= (thresholds.dxy.overnightRallyPct ?? 0.7) &&
		(dxyZ == null || dxyZ >= 2.0 || dxyQuote.changePct >= 1.0);
	if (dxyTriggered && isFreshQuote(dxyQuote.lastTime, data.fetchedAt)) {
		alerts.push({
			id: "dxy-rally",
			title: "US Dollar Surge",
			message: `US Dollar Index (DXY) rallied +${dxyQuote.changePct!.toFixed(2)}%. High cross-border liquidity pressure on Crypto and IDX.`,
			type: "warning",
			asOf: dxyQuote.lastTime ?? undefined,
		});
	}

	// 5. Bitcoin Major Overnight Move (2-sigma or >= 7%)
	const btcQuote = data.markets.quotes.BTC;
	const btcHistory = data.markets.history?.["BTC-USD"]?.points ?? [];
	const btcZ = returnZScore(btcHistory, 20, btcQuote?.changePct);
	const btcTriggered =
		btcQuote?.changePct != null &&
		Math.abs(btcQuote.changePct) >= thresholds.crypto.overnightShockPct &&
		(btcZ == null ||
			Math.abs(btcZ) >= 2.0 ||
			Math.abs(btcQuote.changePct) >= 7.0);
	if (btcTriggered && isFreshQuote(btcQuote.lastTime, data.fetchedAt)) {
		const isPump = btcQuote.changePct! > 0;
		alerts.push({
			id: "btc-shock",
			title: isPump ? "Bitcoin Strong Momentum" : "Bitcoin Sharp Drawdown",
			message: `BTC ${isPump ? "surged +" : "dropped "}${btcQuote.changePct!.toFixed(1)}% in the session ($${Math.round(btcQuote.last ?? 0).toLocaleString("en-US")}).`,
			type: isPump ? "positive" : "danger",
			asOf: btcQuote.lastTime ?? undefined,
		});
	}

	// 6. Systemic Regional & Global Contagion Alert (deduplicates standalone SPX sell-off)
	const contagionAnchors = [
		{ name: "S&P 500", quote: data.markets.quotes.SPX },
		{ name: "Nasdaq", quote: data.markets.quotes.IXIC },
		{ name: "Hang Seng", quote: data.markets.quotes.HSI },
		{ name: "Nikkei 225", quote: data.markets.quotes.N225 },
	];

	const severeDrops = contagionAnchors.filter(
		(a) =>
			a.quote?.changePct != null &&
			a.quote.changePct <= -1.5 &&
			isFreshQuote(a.quote.lastTime, data.fetchedAt),
	);

	const contagionFired =
		severeDrops.length >= 2 ||
		severeDrops.some((a) => (a.quote?.changePct ?? 0) <= -2.5);

	if (contagionFired) {
		const details = severeDrops
			.map((a) => `${a.name} (${a.quote?.changePct?.toFixed(1)}%)`)
			.join(", ");
		alerts.push({
			id: "systemic-contagion",
			title: "Systemic Contagion Alert",
			message: `Broad regional & global sell-off detected across ${details}. Elevated spillover pressure on IHSG and Crypto liquidity. Tighten stop-losses and avoid aggressive opening bids.`,
			type: "danger",
		});
	} else {
		const spxQuote = data.markets.quotes.SPX;
		if (
			spxQuote?.changePct != null &&
			spxQuote.changePct <= -2.0 &&
			isFreshQuote(spxQuote.lastTime, data.fetchedAt)
		) {
			alerts.push({
				id: "spx-selloff",
				title: "US Equities Sell-Off",
				message: `S&P 500 dropped ${spxQuote.changePct.toFixed(2)}% in the session. Global equity risk-off pressure.`,
				type: "danger",
				asOf: spxQuote.lastTime ?? undefined,
			});
		}
	}

	// 8. Crude Oil Shock Alert (Energy Inflation & Trade Balance Pressure)
	const oilQuote = data.markets.quotes.OIL_BRENT;
	if (
		oilQuote?.changePct != null &&
		oilQuote.changePct >= 3.0 &&
		isFreshQuote(oilQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "oil-surge",
			title: "Crude Oil Price Surge",
			message: `Brent Crude spiked +${oilQuote.changePct.toFixed(1)}% to $${oilQuote.last?.toFixed(2)}. Rising imported inflation & energy subsidy risks for Indonesia.`,
			type: "warning",
			asOf: oilQuote.lastTime ?? undefined,
		});
	}

	// 8b. Yen Carry-Trade Unwind Alert (USD/JPY sharp drop)
	const usdJpyQuote = data.markets.quotes.USDJPY;
	if (
		usdJpyQuote?.changePct != null &&
		usdJpyQuote.changePct <= -1.2 &&
		isFreshQuote(usdJpyQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "usdjpy-unwind",
			title: "Yen Carry-Trade Unwind Warning",
			message: `USD/JPY dropped ${usdJpyQuote.changePct.toFixed(2)}% to ${usdJpyQuote.last?.toFixed(2)}. Rapid Yen appreciation signals global carry-trade deleveraging across Asian equities and Crypto.`,
			type: "warning",
			asOf: usdJpyQuote.lastTime ?? undefined,
		});
	}

	// 9. Early Regime Inflection Alerts (Advisory Only)
	if (regimes) {
		for (const [regime, label] of [
			[regimes.ihsg, "IHSG"],
			[regimes.crypto, "Crypto"],
		] as const) {
			if (regime.leading?.bias === "early_recovery") {
				alerts.push({
					id: `${regime.id}-leading-inflection`,
					title: `${label} Early Recovery Watch`,
					message: regime.leading.summary,
					type: "positive",
				});
			} else if (regime.leading?.bias === "early_warning") {
				alerts.push({
					id: `${regime.id}-leading-inflection`,
					title: `${label} Early Inflection Warning`,
					message: regime.leading.summary,
					type: "warning",
				});
			}
		}
	}

	// 10. Data Telemetry Stale / Offline Check
	if (data.sources) {
		const degraded = Object.entries(data.sources)
			.filter(([_, s]) => s.stale || !s.ok)
			.map(([_, s]) => s.label);
		if (degraded.length > 0) {
			alerts.push({
				id: "telemetry-degraded",
				title: "Data Stream Notice",
				message: `Operating on cached backup data for ${degraded.join(", ")}. Verify live broker prices before trading.`,
				type: "warning",
			});
		}
	}

	return alerts;
}
