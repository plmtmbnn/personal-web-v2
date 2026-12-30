import type {
	InvestmentCompassData,
	MarketRegimeScore,
	PermissionsMatrixData,
	RegimeState,
	SizingMandateDetails,
} from "../types";
import {
	DEFAULT_THRESHOLDS,
	type InvestmentThresholds,
} from "../config/thresholds";
import {
	checkVolatilityExpansion,
	distancePct,
	resolveAlignedRealizedPrice,
	sma,
	trailingHigh,
	weeklySma,
} from "../lib/indicators";

export interface PlaybookKeyLevel {
	label: string;
	value: string;
	tone?: "positive" | "neutral" | "caution" | "negative";
}

export interface MarketPlaybookScript {
	market: "IHSG" | "Crypto";
	mandate?: SizingMandateDetails;
	entryReason?: string;
	state: RegimeState;
	posture: string;
	headline: string;
	dos: string[];
	avoids: string[];
	sizing: string;
	tranchePlan?: string;
	invalidation: string;
	focusSectors: string[];
	liveSummary?: string;
	volatilityNotice?: string;
	safeCarryNote?: string;
	keyLevels?: PlaybookKeyLevel[];
	stopEvolution?: Array<{ phase: string; rule: string }>;
}

export const PLAYBOOK_SCRIPTS: Record<
	"IHSG" | "Crypto",
	Record<RegimeState, MarketPlaybookScript>
> = {
	IHSG: {
		risk_on: {
			market: "IHSG",
			state: "risk_on",
			posture: "Aggressive Participation",
			headline: "Broad participation is supporting the index uptrend.",
			dos: [
				"Ride momentum leaders above 20-day and 50-day moving averages.",
				"Trail stops behind the previous session low or swing structure.",
				"Hold winning blue-chips to target resistance levels.",
			],
			avoids: [
				"Do not take premature profits on trending leaders without an exit signal.",
				"Do not chase speculative non-LQ45 penny stocks.",
			],
			sizing:
				"Standard position sizing: Risk up to 1.0% per setup (Tactical Swing bucket <= 15%).",
			invalidation:
				"IHSG closes below 50-day MA or USD/IDR spikes above 50-day MA on heavy volume.",
			focusSectors: [
				"Big 4 Banks (BBCA, BMRI, BBNI, BBRI)",
				"Coal & Energy Leaders (PTBA, AMMN)",
				"Consumer & Infrastructure Leaders (ICBP, ASII, TLKM)",
			],
		},
		selective: {
			market: "IHSG",
			state: "selective",
			posture: "Selective Range-Trading",
			headline:
				"Mixed signals keep the index moving sideways around key averages.",
			dos: [
				"Wait for re-tests of confirmed 50-day MA or key horizontal support.",
				"Focus strictly on high-dividend blue-chips and cash-flow positive leaders.",
				"Lock in partial profits at +2R and move stops to breakeven.",
			],
			avoids: [
				"Do not enter breakouts that are already extended > 3 days.",
				"Avoid high-beta second-liners sensitive to rising Rupiah yields.",
			],
			sizing:
				"Reduced sizing: Risk max 0.5% per setup (Tactical Swing bucket capped at 10%).",
			invalidation:
				"Daily breakdown below 200-day MA with foreign net selling streak.",
			focusSectors: [
				"Defensive Tier-1 Banks (BBCA, BMRI)",
				"Consumer Staples (ICBP, MYOR)",
				"High-Yield Dividend Aristocrats (PTBA, ASII)",
			],
		},
		defensive: {
			market: "IHSG",
			state: "defensive",
			posture: "Capital Preservation & Cash Accumulation",
			headline:
				"A softer rupiah and foreign outflows weigh on index valuations.",
			dos: [
				"Close or tighten stops on all active swing trades.",
				"Build safe cash reserves in Retail SBN or liquid bank deposits.",
				"Accumulate long-term core blue-chips only via disciplined, small tranches.",
			],
			avoids: [
				"Zero new swing trade entries. Stand aside.",
				"Never average down on failing technical swing positions.",
			],
			sizing:
				"Active trading closed. Long-term DCA at half pace only. Maintain 55%+ Safe Bucket (SBN/Cash).",
			tranchePlan:
				"Tranche 1: 25% at 200-day MA | Tranche 2: 25% at -10% drawdown | Tranche 3: 50% only after confirmed reclaim of 50-day MA.",
			invalidation:
				"Sustained USD/IDR cooling below 50-day MA and IHSG reclaim of 200-day MA.",
			focusSectors: [
				"Cash / Retail SBN (ORI, SBR, ST)",
				"Dividend aristocrats on extreme dips",
			],
		},
		stress: {
			market: "IHSG",
			state: "stress",
			posture: "Severe Market Stress: Maximum Defense",
			headline:
				"Selling is wide and support levels are failing across sectors.",
			dos: [
				"Preserve mental and financial capital. Cash is king.",
				"Monitor historical valuation floors (P/E < 12x, P/B < 1.8x).",
				"Prepare watchlist for generational panic capitulation lows.",
			],
			avoids: [
				"Do NOT attempt to catch falling knives during high volatility.",
				"Zero new margin, zero speculative positions.",
			],
			sizing:
				"Trading bucket completely frozen. Deploy predetermined tranches only on historical valuation floors.",
			tranchePlan:
				"Reserve dry powder. Deploy core tranches only when capitulation volume spike exhausts and VIX collapses.",
			invalidation:
				"Comprehensive macro liquidity pivot: Fed rate cuts + Bank Indonesia Rupiah stabilization.",
			focusSectors: ["Liquid Cash & Bank Deposits", "Physical Gold"],
		},
		insufficient: {
			market: "IHSG",
			state: "insufficient",
			posture: "Data Telemetry Offline: Caution",
			headline:
				"Data feed coverage below threshold. Maintain baseline discipline.",
			dos: [
				"Verify live broker feeds manually.",
				"Honor pre-existing stop-losses.",
			],
			avoids: ["Do not initiate new leveraged or swing positions."],
			sizing: "No new risk.",
			invalidation: "Data stream restored.",
			focusSectors: ["Safe Assets"],
		},
	},
	Crypto: {
		risk_on: {
			market: "Crypto",
			state: "risk_on",
			posture: "Trend Participation & Major Strength",
			headline:
				"Expanding liquidity and stablecoin inflows support the crypto uptrend.",
			dos: [
				"Ride Bitcoin and Ethereum spot momentum above the 200-day MA.",
				"Keep trailing stop-loss orders active below 4-hour market structure.",
				"Take partial profits into vertical parabolic spikes.",
			],
			avoids: [
				"Do NOT trade high-leverage perpetual contracts. Spot only.",
				"Do not allocate more than 3% into speculative altcoins.",
			],
			sizing:
				"Standard sizing: Spot swing max 1.0% risk per setup (Tactical Swing bucket <= 15%, Altcoins <= 3%).",
			invalidation:
				"BTC breakdown below the 200-day MA or sudden stablecoin supply contraction.",
			focusSectors: ["Bitcoin (BTC)", "Ethereum (ETH)", "Major L1s (SOL)"],
		},
		selective: {
			market: "Crypto",
			state: "selective",
			posture: "Consolidation & Range Defense",
			headline: "Bitcoin is moving inside a wide consolidation range.",
			dos: [
				"Hold spot BTC/ETH majors.",
				"Focus dollar-cost averaging only near major technical range support.",
				"Watch funding rates: elevated positive funding warns of long liquidations.",
			],
			avoids: [
				"Do not chase breakout candles in a sideways chop market.",
				"Altcoins strictly locked out until confirmed BTC dominance breakdown.",
			],
			sizing:
				"Reduced sizing: Spot swing max 0.5% risk per setup (Tactical Swing capped at 10%). Normal DCA pace for BTC/ETH.",
			invalidation: "BTC loss of critical range low on expanding volume.",
			focusSectors: ["Bitcoin (BTC)", "Ethereum (ETH)"],
		},
		defensive: {
			market: "Crypto",
			state: "defensive",
			posture: "Risk Off & Capital Preservation",
			headline:
				"Tight liquidity or a break below the 200-day average keeps crypto risk-off.",
			dos: [
				"Hold stablecoin dry powder (USDC/USDT) in cold storage.",
				"Set disciplined accumulation orders only at deep cycle support levels.",
				"Cut losing speculative altcoins immediately.",
			],
			avoids: [
				"Zero new altcoin purchases under any circumstance.",
				"Never attempt to bottom-fish a leverage liquidation cascade.",
			],
			sizing:
				"Active trading closed. Slow DCA (50% normal pace) into Bitcoin spot only. Maintain 55%+ Safe/Stablecoin defense.",
			tranchePlan:
				"Tranche 1: 25% at 200-day MA | Tranche 2: 25% at 200-week MA | Tranche 3: 50% only after weekly close back above 200-day MA.",
			invalidation: "Sustained weekly reclaim of the 200-day moving average.",
			focusSectors: ["Bitcoin Spot (BTC)", "Cash / Stablecoins"],
		},
		stress: {
			market: "Crypto",
			state: "stress",
			posture: "Cascading Liquidations: Maximum Shelter",
			headline:
				"Heavy deleveraging and shrinking liquidity are pressuring spot bids.",
			dos: [
				"Protect principal. Move 80%+ of crypto allocation to stablecoins or cash.",
				"Watch the 200-week moving average for cyclical bottoming signs.",
				"Study on-chain realized price metrics for generational entry zones.",
			],
			avoids: [
				"Do NOT buy the first dip of a structural bear market.",
				"Zero leverage, zero altcoins.",
			],
			sizing:
				"All active trading frozen. Tranche buys only at multi-year valuation floors (MVRV <= 1.0).",
			tranchePlan:
				"Accumulate Bitcoin spot only at or below the 200-week moving average in 4 equal quarterly tranches.",
			invalidation:
				"Global liquidity cycle expansion + stablecoin supply expansion.",
			focusSectors: ["USDC / Cash", "Bitcoin Spot (at deep value)"],
		},
		insufficient: {
			market: "Crypto",
			state: "insufficient",
			posture: "Telemetry Degraded",
			headline: "Incomplete crypto flow telemetry. Stand by.",
			dos: ["Rely on high-timeframe spot charts only."],
			avoids: ["No active trading."],
			sizing: "No new risk.",
			invalidation: "Data stream restored.",
			focusSectors: ["Stablecoins"],
		},
	},
};

export function buildDynamicPlaybooks(
	data: InvestmentCompassData,
	regimes: {
		global: MarketRegimeScore;
		ihsg: MarketRegimeScore;
		crypto: MarketRegimeScore;
	},
	permissions: PermissionsMatrixData,
	thresholds: InvestmentThresholds = DEFAULT_THRESHOLDS,
): { ihsg: MarketPlaybookScript; crypto: MarketPlaybookScript } {
	const fmtIdx = (v: number) =>
		v.toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		});

	// 1. IHSG Dynamic Playbook
	const ihsgEffectiveState =
		permissions.ihsg.mandate?.state ?? regimes.ihsg.state;
	const baseIhsg =
		PLAYBOOK_SCRIPTS.IHSG[ihsgEffectiveState] ??
		PLAYBOOK_SCRIPTS.IHSG.defensive;

	const ihsgQuote = data.markets.quotes.JKSE ?? data.markets.quotes.IHSG;
	const ihsgPrice = ihsgQuote?.last ?? null;
	const ihsgHistory =
		data.markets.history?.["^JKSE"]?.points ??
		data.markets.history?.JKSE?.points ??
		[];
	const ihsgHigh52 =
		Math.max(
			ihsgQuote?.high52w ?? 0,
			trailingHigh(ihsgHistory, 252) ?? 0,
			ihsgPrice ?? 0,
		) || null;
	const ihsgVolExpansion = checkVolatilityExpansion(ihsgHistory);
	const biRateSeries = data.markets.macro?.BI_POLICY_RATE?.data;
	const latestBiRate =
		biRateSeries && biRateSeries.length > 0
			? biRateSeries[biRateSeries.length - 1].value
			: null;
	const id10yYield = data.markets.quotes.ID10Y?.last ?? null;
	const ihsgSafeCarryNote =
		(permissions.ihsg.mandate?.cashTargetPct ?? 0) >= 45
			? id10yYield != null
				? `Safe bucket benchmark: ID10Y sovereign yield ${id10yYield.toFixed(2)}% (~${(id10yYield * 0.9).toFixed(2)}% net after 10% SBN tax). Cash earns carry while waiting for high-conviction setups.`
				: latestBiRate != null
					? `Safe bucket benchmark: BI policy rate ${latestBiRate.toFixed(2)}% (~${(latestBiRate * 0.9).toFixed(2)}% net after 10% SBN tax). Cash earns carry while waiting for high-conviction setups.`
					: undefined
			: undefined;
	const ihsgMa50 = sma(ihsgHistory, 50);
	const ihsgMa200 = sma(ihsgHistory, 200);
	const usdIdrPrice = data.markets.quotes.USDIDR?.last ?? null;
	const usdIdrHistory = data.markets.history?.["IDR=X"]?.points ?? [];
	const usdIdrMa50 = sma(usdIdrHistory, 50);

	const dd10Level = ihsgHigh52 != null ? ihsgHigh52 * 0.9 : null;
	const dd20Level = ihsgHigh52 != null ? ihsgHigh52 * 0.8 : null;

	const ihsgKeyLevels: PlaybookKeyLevel[] = [];
	if (ihsgMa50 != null) {
		ihsgKeyLevels.push({
			label: "50D MA Pivot",
			value: fmtIdx(ihsgMa50),
			tone: ihsgPrice != null && ihsgPrice >= ihsgMa50 ? "positive" : "caution",
		});
	}
	if (ihsgMa200 != null) {
		ihsgKeyLevels.push({
			label: "200D MA Baseline",
			value: fmtIdx(ihsgMa200),
			tone:
				ihsgPrice != null && ihsgPrice >= ihsgMa200 ? "positive" : "negative",
		});
	}
	if (dd10Level != null) {
		ihsgKeyLevels.push({
			label: "-10% Correction Floor",
			value: fmtIdx(dd10Level),
			tone: "neutral",
		});
	}
	if (usdIdrPrice != null) {
		const idrMa50 = sma(data.markets.history?.["IDR=X"]?.points ?? [], 50);
		const idrDist50 =
			idrMa50 != null ? distancePct(usdIdrPrice, idrMa50) : null;
		ihsgKeyLevels.push({
			label: "USD/IDR Spot",
			value: `Rp ${Math.round(usdIdrPrice).toLocaleString("id-ID")}`,
			tone:
				idrDist50 != null
					? idrDist50 >= thresholds.usdIdr.ma50StressPct
						? "negative"
						: idrDist50 >= thresholds.usdIdr.ma50WatchPct
							? "caution"
							: "positive"
					: "neutral",
		});
	}
	const eidoPrice = data.markets.quotes.EIDO?.last ?? null;
	const eidoMa50 = sma(data.markets.history?.EIDO?.points ?? [], 50);
	if (eidoPrice != null) {
		ihsgKeyLevels.push({
			label: "EIDO (MSCI ID)",
			value: `$${eidoPrice.toFixed(2)}`,
			tone:
				eidoMa50 != null
					? eidoPrice >= eidoMa50
						? "positive"
						: "caution"
					: "neutral",
		});
	}

	let ihsgTranchePlan = baseIhsg.tranchePlan;
	if (
		permissions.ihsg.mandate?.dcaPace === "tranche_only" &&
		(ihsgMa200 != null || dd10Level != null || ihsgMa50 != null)
	) {
		const t1 =
			ihsgMa200 != null ? `200D MA (${fmtIdx(ihsgMa200)})` : "200-day MA";
		const t2 =
			dd10Level != null
				? `-10% Drawdown (${fmtIdx(dd10Level)})`
				: "-10% drawdown";
		const t3 =
			dd20Level != null && ihsgEffectiveState === "stress"
				? `-20% Bear Floor (${fmtIdx(dd20Level)})`
				: ihsgMa50 != null
					? `50D MA Reclaim (${fmtIdx(ihsgMa50)})`
					: "confirmed 50-day MA reclaim";
		ihsgTranchePlan = `Tranche 1 (25%): ${t1} | Tranche 2 (25%): ${t2} | Tranche 3 (50%): ${t3}.`;
	}

	let ihsgInvalidation = baseIhsg.invalidation;
	if (ihsgEffectiveState === "risk_on" && ihsgMa50 != null) {
		ihsgInvalidation = `${baseIhsg.invalidation} (50D MA: ${fmtIdx(ihsgMa50)}${usdIdrMa50 != null ? `, USD/IDR 50D MA: Rp ${Math.round(usdIdrMa50).toLocaleString("id-ID")}` : ""})`;
	} else if (
		(ihsgEffectiveState === "selective" ||
			ihsgEffectiveState === "defensive") &&
		ihsgMa200 != null
	) {
		ihsgInvalidation = `${baseIhsg.invalidation} (200D MA: ${fmtIdx(ihsgMa200)}${usdIdrMa50 != null ? `, USD/IDR 50D MA: Rp ${Math.round(usdIdrMa50).toLocaleString("id-ID")}` : ""})`;
	}

	const ihsgFocusSectors = [...baseIhsg.focusSectors];
	if (
		ihsgEffectiveState !== "stress" &&
		ihsgEffectiveState !== "insufficient"
	) {
		const bellwethers = [
			{ id: "BBCA.JK", name: "BBCA" },
			{ id: "PTBA.JK", name: "PTBA" },
			{ id: "ICBP.JK", name: "ICBP" },
			{ id: "ANTM.JK", name: "ANTM" },
			{ id: "TLKM.JK", name: "TLKM" },
			{ id: "ASII.JK", name: "ASII" },
		];
		const leadersAbove50 = bellwethers
			.map((b) => {
				const pts = data.markets.history?.[b.id]?.points ?? [];
				if (pts.length === 0) return null;
				const m50 = sma(pts, 50);
				const dist = m50 ? distancePct(pts[pts.length - 1].c, m50) : null;
				return dist != null && dist >= 0
					? `${b.name} (+${dist.toFixed(1)}%)`
					: null;
			})
			.filter(Boolean) as string[];
		if (leadersAbove50.length > 0) {
			ihsgFocusSectors.push(
				`Bellwethers > 50D MA: ${leadersAbove50.slice(0, 3).join(", ")}`,
			);
		}
		const alphaPicks = data.markets.ihsgFlows?.topAlphaPicks
			?.slice(0, 3)
			.map((p) => p.code);
		if (alphaPicks && alphaPicks.length > 0) {
			ihsgFocusSectors.push(`Foreign Flow Leaders: ${alphaPicks.join(", ")}`);
		}
	}

	const ihsgLiveSummary = `Dual-Axis Stance: Trend Gate is ${ihsgEffectiveState.replace("_", " ").toUpperCase()} (${regimes.ihsg.dualAxis?.trendScore ?? regimes.ihsg.score}/100) | Drawdown Zone is ${(regimes.ihsg.dualAxis?.valuationState ?? "neutral").toUpperCase()} (${regimes.ihsg.dualAxis?.valuationScore ?? 50}/100) | DCA Pace: ${permissions.ihsg.dca.label}.`;

	// 2. Crypto Dynamic Playbook
	const cryptoEffectiveState =
		permissions.crypto.mandate?.state ?? regimes.crypto.state;
	const baseCrypto =
		PLAYBOOK_SCRIPTS.Crypto[cryptoEffectiveState] ??
		PLAYBOOK_SCRIPTS.Crypto.defensive;

	const btcPrice = data.markets.quotes.BTC?.last ?? null;
	const btcHistory = data.markets.history?.["BTC-USD"]?.points ?? [];
	const btcVolExpansion = checkVolatilityExpansion(btcHistory);
	const ethPrice = data.markets.quotes.ETH?.last ?? null;
	const ethHistory = data.markets.history?.["ETH-USD"]?.points ?? [];
	const ethMa200 = sma(ethHistory, 200);
	const btcMa50 = sma(btcHistory, 50);
	const btcMa200 = sma(btcHistory, 200);
	const btcMa200w = weeklySma(btcHistory, 200);
	const mvrvInput =
		data.markets.cryptoOnChain?.mvrvRatio ??
		data.markets.cryptoOnChain?.mvrvZScore;
	const mvrvVal =
		mvrvInput != null && Number.isFinite(mvrvInput) && mvrvInput > 0
			? mvrvInput
			: null;
	const impliedRealizedPrice = resolveAlignedRealizedPrice(
		btcPrice,
		btcHistory,
		mvrvVal,
		data.markets.cryptoOnChain?.asOf,
	);
	const realizedFloor =
		impliedRealizedPrice != null
			? Math.round(impliedRealizedPrice * thresholds.crypto.mvrv.accumulation)
			: null;
	const overheatBand =
		impliedRealizedPrice != null
			? Math.round(impliedRealizedPrice * thresholds.crypto.mvrv.overheat)
			: null;

	const cryptoKeyLevels: PlaybookKeyLevel[] = [];
	if (btcMa50 != null) {
		cryptoKeyLevels.push({
			label: "BTC 50D MA",
			value: `$${Math.round(btcMa50).toLocaleString("en-US")}`,
			tone: btcPrice != null && btcPrice >= btcMa50 ? "positive" : "caution",
		});
	}
	if (btcMa200 != null) {
		cryptoKeyLevels.push({
			label: "BTC 200D MA",
			value: `$${Math.round(btcMa200).toLocaleString("en-US")}`,
			tone: btcPrice != null && btcPrice >= btcMa200 ? "positive" : "negative",
		});
	}
	if (btcMa200w != null) {
		cryptoKeyLevels.push({
			label: "BTC 200W MA",
			value: `$${Math.round(btcMa200w).toLocaleString("en-US")}`,
			tone: btcPrice != null && btcPrice >= btcMa200w ? "positive" : "caution",
		});
	}
	if (ethMa200 != null) {
		cryptoKeyLevels.push({
			label: "ETH 200D MA",
			value: `$${Math.round(ethMa200).toLocaleString("en-US")}`,
			tone: ethPrice != null && ethPrice >= ethMa200 ? "positive" : "negative",
		});
	}
	if (realizedFloor != null) {
		cryptoKeyLevels.push({
			label: `BTC MVRV ${thresholds.crypto.mvrv.accumulation.toFixed(1)}x Band`,
			value: `$${realizedFloor.toLocaleString("en-US")}`,
			tone: "positive",
		});
	}
	if (overheatBand != null) {
		cryptoKeyLevels.push({
			label: `BTC MVRV ${thresholds.crypto.mvrv.overheat.toFixed(1)}x Band`,
			value: `$${overheatBand.toLocaleString("en-US")}`,
			tone:
				mvrvVal != null && mvrvVal >= thresholds.crypto.mvrv.overheat
					? "negative"
					: "neutral",
		});
	}

	let cryptoTranchePlan = baseCrypto.tranchePlan;
	if (
		permissions.crypto.mandate?.dcaPace === "tranche_only" &&
		(btcMa200 != null || btcMa200w != null || realizedFloor != null)
	) {
		const c1 =
			btcMa200 != null
				? `200D MA ($${Math.round(btcMa200).toLocaleString("en-US")})`
				: "200-day MA";
		const c2 =
			btcMa200w != null
				? `200W MA ($${Math.round(btcMa200w).toLocaleString("en-US")})`
				: realizedFloor != null
					? `1.0x Realized Floor ($${realizedFloor.toLocaleString("en-US")})`
					: "independently predetermined support (200W MA / MVRV unavailable)";
		const c3 =
			btcMa200 != null
				? `Weekly Reclaim > $${Math.round(btcMa200).toLocaleString("en-US")}`
				: "weekly close back above 200-day MA";
		cryptoTranchePlan = `Tranche 1 (25%): ${c1} | Tranche 2 (25%): ${c2} | Tranche 3 (50%): ${c3}.`;
	}

	let cryptoInvalidation = baseCrypto.invalidation;
	if (
		(cryptoEffectiveState === "risk_on" ||
			cryptoEffectiveState === "defensive") &&
		btcMa200 != null
	) {
		cryptoInvalidation = `${baseCrypto.invalidation} (200D MA: $${Math.round(btcMa200).toLocaleString("en-US")})`;
	} else if (cryptoEffectiveState === "selective" && btcMa50 != null) {
		cryptoInvalidation = `${baseCrypto.invalidation} (50D MA Pivot: $${Math.round(btcMa50).toLocaleString("en-US")})`;
	}

	const cryptoValuation =
		regimes.crypto.dualAxis?.valuationAvailable === false
			? "UNAVAILABLE"
			: `${(regimes.crypto.dualAxis?.valuationState ?? "neutral").toUpperCase()} (${regimes.crypto.dualAxis?.valuationScore ?? 50}/100)`;
	const cryptoLiveSummary = `Dual-Axis Stance: Trend Gate is ${cryptoEffectiveState.replace("_", " ").toUpperCase()} (${regimes.crypto.dualAxis?.trendScore ?? regimes.crypto.score}/100) | Bitcoin MVRV valuation is ${cryptoValuation} | DCA Pace: ${permissions.crypto.dca.label}.`;

	return {
		ihsg: {
			...baseIhsg,
			mandate: permissions.ihsg.mandate,
			entryReason: permissions.ihsg.swing.reason,
			sizing: `${permissions.ihsg.riskPerTrade}. Exposure cap: ${permissions.ihsg.maxExposure}. Core accumulation: ${permissions.ihsg.dca.label}.`,
			tranchePlan:
				permissions.ihsg.mandate?.dcaPace === "tranche_only"
					? ihsgTranchePlan
					: undefined,
			invalidation: ihsgInvalidation,
			focusSectors: ihsgFocusSectors,
			liveSummary: ihsgLiveSummary,
			volatilityNotice: ihsgVolExpansion.isExpanded
				? "Expanded volatility detected (14D vol > 1.5x 90D baseline). Reduce position size; do not widen stop-losses."
				: undefined,
			safeCarryNote: ihsgSafeCarryNote,
			keyLevels: ihsgKeyLevels.length > 0 ? ihsgKeyLevels : undefined,
			stopEvolution: [
				{
					phase: "Phase 1 (Entry)",
					rule: "Initial hard stop below swing base or ATR14 invalidation (max -8% loss).",
				},
				{
					phase: "Phase 2 (+1.5R)",
					rule: "Move stop to breakeven including 0.40% round-trip IDX fees.",
				},
				{
					phase: "Phase 3 (+2.5R)",
					rule: "Trail stop beneath the 21-day EMA or prior 10-day swing low.",
				},
			],
		},
		crypto: {
			...baseCrypto,
			mandate: permissions.crypto.mandate,
			entryReason: permissions.crypto.swing.reason,
			sizing: `${permissions.crypto.riskPerTrade}. Exposure cap: ${permissions.crypto.maxExposure}. Core accumulation: ${permissions.crypto.dca.label}.`,
			tranchePlan:
				permissions.crypto.mandate?.dcaPace === "tranche_only"
					? cryptoTranchePlan
					: undefined,
			invalidation: cryptoInvalidation,
			liveSummary: cryptoLiveSummary,
			volatilityNotice: btcVolExpansion.isExpanded
				? "Expanded volatility detected (14D vol > 1.5x 90D baseline). Reduce position size; do not widen stop-losses."
				: undefined,
			keyLevels: cryptoKeyLevels.length > 0 ? cryptoKeyLevels : undefined,
			stopEvolution: [
				{
					phase: "Phase 1 (Entry)",
					rule: "Initial hard stop below structure low (max -10% spot loss, zero leverage).",
				},
				{
					phase: "Phase 2 (+1.5R)",
					rule: "Move stop to breakeven including 0.30% spot round-trip fees and slippage.",
				},
				{
					phase: "Phase 3 (+2.5R)",
					rule: "Trail stop beneath the daily 21-EMA or confirmed higher low.",
				},
			],
		},
	};
}
