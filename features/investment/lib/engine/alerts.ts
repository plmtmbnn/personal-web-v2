import type { InvestmentCompassData, CompassAlert } from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";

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
): CompassAlert[] {
	const alerts: CompassAlert[] = [];

	// 1. IHSG Domestic Sell-off Alert (checks both JKSE and IHSG keys)
	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	if (
		ihsgQuote?.changePct != null &&
		ihsgQuote.changePct <= thresholds.ihsg.overnightSelloffPct &&
		isFreshQuote(ihsgQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "ihsg-selloff",
			title: "IHSG Domestic Sell-off",
			message: `Indonesia Composite dropped ${ihsgQuote.changePct.toFixed(2)}% in the latest session. Emerging market risk-off pressure.`,
			type: "danger",
			asOf: ihsgQuote.lastTime ?? undefined,
		});
	}

	// 2. USD/IDR Surge (Rupiah Pressure)
	const usdIdrQuote = data.markets.quotes.USDIDR;
	if (
		usdIdrQuote?.changePct != null &&
		usdIdrQuote.changePct >= thresholds.usdIdr.overnightSurgePct &&
		isFreshQuote(usdIdrQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "usdidr-spike",
			title: "Rupiah Rapid Depreciation",
			message: `USD/IDR jumped +${usdIdrQuote.changePct.toFixed(2)}% to Rp ${Math.round(usdIdrQuote.last ?? 0).toLocaleString("id-ID")}. Domestic liquidity headwind.`,
			type: "danger",
			asOf: usdIdrQuote.lastTime ?? undefined,
		});
	}

	// 3. VIX Volatility Shock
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
			message: `VIX is ${vixQuote.last.toFixed(1)}. Warning only; check the final trading permission for entry restrictions.`,
			type: "warning",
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
			message: `CBOE VIX remains in high-stress territory at ${vixQuote.last.toFixed(1)} (>= 25.0 threshold). Warning only; check the final trading permission for entry restrictions.`,
			type: "danger",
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

	// 4. US Dollar Surge (DXY)
	const dxyQuote = data.markets.quotes.DXY;
	if (
		dxyQuote?.changePct != null &&
		dxyQuote.changePct >= (thresholds.dxy.overnightRallyPct ?? 0.7) &&
		isFreshQuote(dxyQuote.lastTime, data.fetchedAt)
	) {
		alerts.push({
			id: "dxy-rally",
			title: "US Dollar Surge",
			message: `US Dollar Index (DXY) rallied +${dxyQuote.changePct.toFixed(2)}%. High cross-border liquidity pressure on Crypto and IDX.`,
			type: "warning",
			asOf: dxyQuote.lastTime ?? undefined,
		});
	}

	// 5. Bitcoin Major Overnight Move
	const btcQuote = data.markets.quotes.BTC;
	if (
		btcQuote?.changePct != null &&
		Math.abs(btcQuote.changePct) >= thresholds.crypto.overnightShockPct &&
		isFreshQuote(btcQuote.lastTime, data.fetchedAt)
	) {
		const isPump = btcQuote.changePct > 0;
		alerts.push({
			id: "btc-shock",
			title: isPump ? "Bitcoin Strong Momentum" : "Bitcoin Sharp Drawdown",
			message: `BTC ${isPump ? "surged +" : "dropped "}${btcQuote.changePct.toFixed(1)}% in the session ($${Math.round(btcQuote.last ?? 0).toLocaleString("en-US")}).`,
			type: isPump ? "positive" : "danger",
			asOf: btcQuote.lastTime ?? undefined,
		});
	}

	// 6. Systemic Regional & Global Contagion Alert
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

	if (
		severeDrops.length >= 2 ||
		severeDrops.some((a) => (a.quote?.changePct ?? 0) <= -2.5)
	) {
		const details = severeDrops
			.map((a) => `${a.name} (${a.quote?.changePct?.toFixed(1)}%)`)
			.join(", ");
		alerts.push({
			id: "systemic-contagion",
			title: "Systemic Contagion Alert",
			message: `Broad regional & global sell-off detected across ${details}. Elevated spillover pressure on IHSG and Crypto liquidity. Tighten stop-losses and avoid aggressive opening bids.`,
			type: "danger",
		});
	}

	// 7. US Large Cap Equities Shock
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

	// 9. Data Telemetry Stale / Offline Check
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
