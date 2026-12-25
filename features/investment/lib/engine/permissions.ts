import type {
	MarketRegimeScore,
	PermissionsMatrixData,
	MarketPermissions,
	RegimeState,
} from "../../types";
import type { InvestmentThresholds } from "../../config/thresholds";
import type { CriticalPreAlert } from "../../data/events";
import { getSizingMandate } from "./sizing";

function applyTradingPolicy(
	permissions: MarketPermissions,
	regime: MarketRegimeScore,
	global: MarketRegimeScore,
	volatilityExpanded: boolean,
): RegimeState {
	const coreRisk = permissions.mandate?.maxRiskPerTradePct ?? 0;
	const pace = permissions.mandate?.dcaPace;
	let state =
		regime.state === "insufficient"
			? "insufficient"
			: (regime.dualAxis?.trendState ?? regime.state);
	if (global.state === "stress" && state !== "insufficient") state = "stress";
	else if (
		(global.state === "defensive" || volatilityExpanded) &&
		state === "risk_on"
	)
		state = "selective";
	if (
		regime.id === "crypto" &&
		(state === "risk_on" || state === "selective") &&
		regime.factors.some(
			(factor) => factor.key === "btc_trend" && factor.direction === "bearish",
		)
	)
		state = "defensive";
	const mandate = getSizingMandate(state);
	mandate.dcaPace = pace ?? "paused";
	permissions.coreRiskPerTradePct = coreRisk;
	permissions.mandate = mandate;
	const active = state === "risk_on" || state === "selective";
	permissions.swing = {
		status: active
			? state === "risk_on"
				? "allowed"
				: "selective"
			: "not_allowed",
		label: active
			? state === "risk_on"
				? "Allowed"
				: "Selective"
			: "New swing entries paused",
		reason:
			global.state === "stress"
				? "Global liquidity stress blocks new swing entries. Exits and risk reduction remain available."
				: active
					? "The trend gate permits eligible setups. Confirm the stock or coin passes its own entry checks."
					: "Trend or data limits block new swing entries. Exits and risk reduction remain available.",
	};
	permissions.scalp = {
		...permissions.swing,
		status:
			!active || (regime.id === "crypto" && state === "selective")
				? "not_allowed"
				: permissions.swing.status,
	};
	if (permissions.scalp.status === "not_allowed") {
		permissions.scalp.label = "New scalp entries paused";
		if (active)
			permissions.scalp.reason =
				"Crypto scalping stays off in selective conditions. Swing setups still need their own entry checks.";
	}
	permissions.riskPerTrade = `${mandate.maxRiskPerTradePct}% of the allocated trading bucket per setup`;
	permissions.maxExposure = `${mandate.maxPortfolioExposurePct}% of total investable equity (tactical cap)`;
	return state;
}

export function derivePermissions(
	globalRegime: MarketRegimeScore,
	ihsgRegime: MarketRegimeScore,
	cryptoRegime: MarketRegimeScore,
	thresholds: InvestmentThresholds,
	options?: {
		ihsgRealizedVol?: number | null;
		btcRealizedVol?: number | null;
		btcDominance?: number | null;
		adjustedBtcDominance?: number | null;
		btcAbove200Ma?: boolean;
		ethBtcAbove50Ma?: boolean | null;
		ihsgDrawdownPct?: number | null;
		imminentCriticalEvents?: CriticalPreAlert[];
		correlation30d?: {
			ihsgBtc: number | null;
			btcSpx: number | null;
		};
		commodityQuotes?: {
			oilBrentChangePct?: number | null;
			goldChangePct?: number | null;
			copperChangePct?: number | null;
		};
		safeBucketCarry?: {
			netCarryPct?: number | null;
			carrySource?: string | null;
		};
	},
): PermissionsMatrixData {
	const globalStressActive =
		globalRegime.state === "stress" || globalRegime.state === "defensive";

	const summaryNotes: string[] = [];
	if (globalRegime.state === "stress") {
		summaryNotes.push(
			"Global Macro Liquidity in stress state: cross-asset risk downgraded to capital defense.",
		);
	} else if (globalRegime.state === "defensive") {
		summaryNotes.push(
			"Global Liquidity is defensive: tactical position sizing across all markets capped.",
		);
	}

	// 1. IHSG Permissions
	let ihsgEffectiveState = ihsgRegime.state;
	if (globalStressActive && ihsgEffectiveState === "risk_on") {
		ihsgEffectiveState = "selective";
	}

	const isIhsgVolExpanded =
		options?.ihsgRealizedVol != null &&
		options.ihsgRealizedVol > thresholds.ihsg.downsideVolCapPct;
	if (isIhsgVolExpanded && ihsgEffectiveState === "risk_on") {
		ihsgEffectiveState = "selective";
		summaryNotes.push(
			`IHSG downside realized volatility expanded (> ${thresholds.ihsg.downsideVolCapPct}%): swing exposure capped.`,
		);
	}

	let ihsgPerms: MarketPermissions;
	const ihsgMandate = getSizingMandate(ihsgEffectiveState);

	switch (ihsgEffectiveState) {
		case "risk_on":
			ihsgPerms = {
				scalp: {
					status: "allowed",
					label: "Allowed",
					reason:
						"Favorable volatility and trend structure allow active intraday setups.",
				},
				swing: {
					status: "allowed",
					label: "Allowed",
					reason:
						"Strong upward momentum above 50D and 200D MA; ride leaders with trailing stops.",
				},
				dca: {
					status: "allowed",
					label: "Normal Pace",
					reason: "Accumulate core blue-chip tranches on regular schedule.",
				},
				maxExposure:
					"15% Tactical Swing Cap (100% Active) | 45% Core Compounding",
				riskPerTrade: "Risk max 1.0% per setup",
				mandate: ihsgMandate,
			};
			break;

		case "selective":
			ihsgPerms = {
				scalp: {
					status: "selective",
					label: "Selective",
					reason: "Sideways chop risk. Scalp only high-volume liquid leaders.",
				},
				swing: {
					status: "selective",
					label: "Selective",
					reason:
						"A+ setups only above 200D MA. Reduce sizing to 0.5% risk per trade.",
				},
				dca: {
					status: "allowed",
					label: "Normal Pace",
					reason: "Continue scheduled blue-chip DCA near key support levels.",
				},
				maxExposure:
					"10% Tactical Swing Cap (Selective) | 45% Core Compounding",
				riskPerTrade: "Risk max 0.5% per setup",
				mandate: ihsgMandate,
			};
			break;

		case "defensive":
			ihsgPerms = {
				scalp: {
					status: "not_allowed",
					label: "Not Allowed",
					reason: "High chop and downside risk. Do not attempt intraday longs.",
				},
				swing: {
					status: "not_allowed",
					label: "Not Allowed",
					reason:
						"Downtrend or Rupiah pressure. Close active swings; zero new trade entries.",
				},
				dca: {
					status: "selective",
					label: "Slow (Half Pace)",
					reason:
						"Halve monthly DCA pace to preserve dry powder in SBN / cash.",
				},
				maxExposure: "0% Tactical Swings (Closed) | 55%+ Safe Preservation",
				riskPerTrade: "0% (Trading Closed)",
				mandate: ihsgMandate,
			};
			break;

		case "insufficient":
			ihsgPerms = {
				scalp: {
					status: "not_allowed",
					label: "Data Degraded",
					reason: "Data telemetry incomplete. Pause active trade entries.",
				},
				swing: {
					status: "not_allowed",
					label: "Data Degraded",
					reason: "Coverage below verification threshold. Stand aside.",
				},
				dca: {
					status: "selective",
					label: "Scheduled Only",
					reason: "Maintain pre-existing automated DCA schedules.",
				},
				maxExposure: "0% Active Risk (Data Offline)",
				riskPerTrade: "0% (Data Offline)",
				mandate: ihsgMandate,
			};
			break;

		default:
			ihsgPerms = {
				scalp: {
					status: "not_allowed",
					label: "Not Allowed",
					reason: "Systemic volatility and severe selling pressure.",
				},
				swing: {
					status: "not_allowed",
					label: "Not Allowed",
					reason:
						"Severe breakdown. Standing aside is mandatory. Cash is an active position.",
				},
				dca: {
					status: "paused",
					label: "Tranche Plan Only",
					reason:
						"Pause market orders. Deploy only predetermined tranches on multi-year support.",
				},
				maxExposure: "Trading Bucket Frozen (0% active risk)",
				riskPerTrade: "0% (Trading Frozen)",
				mandate: ihsgMandate,
			};
			break;
	}

	const ihsgValState = ihsgRegime.dualAxis?.valuationState;
	if (ihsgValState === "distribution") {
		if (
			ihsgEffectiveState === "risk_on" ||
			ihsgEffectiveState === "selective"
		) {
			ihsgPerms.dca.label = "Value Caution (Trim Highs)";
			ihsgPerms.dca.reason =
				"Valuation stretched near 52W highs (Distribution Zone). Slow fresh market DCA and rotate partial swing profits into SBN/cash.";
		}
	} else if (ihsgValState === "accumulation") {
		if (ihsgEffectiveState === "stress") {
			ihsgPerms.dca.label = "Tranche Plan (Deep Value)";
			ihsgPerms.dca.reason =
				"Pause market orders during breakdown, but valuation is in deep discount (Accumulation Zone): deploy limit tranches at predetermined support.";
		} else if (ihsgEffectiveState === "defensive") {
			ihsgPerms.dca.label = "Value Tranches (Discount)";
			ihsgPerms.dca.reason =
				"Trend is defensive while valuation is in Accumulation Zone. Scale into Tier-1 dividend blue-chips via limit tranches.";
		} else if (
			ihsgEffectiveState === "risk_on" ||
			ihsgEffectiveState === "selective"
		) {
			ihsgPerms.dca.label = "Active Value Pace";
			ihsgPerms.dca.reason =
				"Favorable valuation discount aligns with constructive trend. Accumulate core blue-chip tranches.";
		}
	}

	if (
		globalRegime.state === "stress" ||
		(globalStressActive && ihsgEffectiveState === "defensive")
	) {
		ihsgPerms.dca = {
			status: "paused",
			label: "Tranche Plan Only",
			reason: "Pause market orders and use only predetermined limit tranches.",
		};
		ihsgMandate.dcaPace = "tranche_only";
	}
	applyTradingPolicy(ihsgPerms, ihsgRegime, globalRegime, isIhsgVolExpanded);

	// 2. Crypto (BTC / ETH Majors) Permissions
	let cryptoEffectiveState = cryptoRegime.state;
	if (globalStressActive && cryptoEffectiveState === "risk_on") {
		cryptoEffectiveState = "selective";
	}

	const isBtcVolExpanded =
		options?.btcRealizedVol != null &&
		options.btcRealizedVol > thresholds.crypto.downsideVolCapPct;
	if (isBtcVolExpanded && cryptoEffectiveState === "risk_on") {
		cryptoEffectiveState = "selective";
		summaryNotes.push(
			`Bitcoin downside realized volatility elevated (> ${thresholds.crypto.downsideVolCapPct}%): swing sizing constrained.`,
		);
	}

	let cryptoPerms: MarketPermissions;
	const cryptoMandate = getSizingMandate(cryptoEffectiveState);

	switch (cryptoEffectiveState) {
		case "risk_on":
			cryptoPerms = {
				scalp: {
					status: "allowed",
					label: "Allowed (Spot)",
					reason: "High volume and clear directional trend. Spot trading only.",
				},
				swing: {
					status: "allowed",
					label: "Allowed",
					reason:
						"BTC/ETH trending above 200D MA with stablecoin inflows. Trail stops.",
				},
				dca: {
					status: "allowed",
					label: "Normal Pace",
					reason: "Regular DCA into BTC/ETH cold storage.",
				},
				maxExposure: "15% Swing Allocation | 45% Core Wealth Allocation",
				riskPerTrade: "Risk max 1.0% per setup (Spot only)",
				mandate: cryptoMandate,
			};
			break;

		case "selective":
			cryptoPerms = {
				scalp: {
					status: "not_allowed",
					label: "Not Advised",
					reason:
						"Range chop and sudden leverage flushes. High risk of getting chopped out.",
				},
				swing: {
					status: "selective",
					label: "Selective (Spot Only)",
					reason:
						"Spot swing setups on BTC/ETH retests of 50D MA. Zero leverage.",
				},
				dca: {
					status: "allowed",
					label: "Normal Pace",
					reason: "Disciplined accumulation near range support.",
				},
				maxExposure: "10% Swing Allocation (Selective) | Hold Stablecoins",
				riskPerTrade: "Risk max 0.5% per setup (Strict stop)",
				mandate: cryptoMandate,
			};
			break;

		case "defensive":
			cryptoPerms = {
				scalp: {
					status: "not_allowed",
					label: "Not Allowed",
					reason: "Macro liquidity tightening or BTC losing 200D MA.",
				},
				swing: {
					status: "not_allowed",
					label: "Not Allowed",
					reason:
						"Zero active swing longs. Move dry powder to stablecoins / cash.",
				},
				dca: {
					status: "selective",
					label: "Slow (Half Pace)",
					reason: "Accumulate Bitcoin spot only at 50% normal pace.",
				},
				maxExposure: "0% Tactical Swings | Hold Stablecoins",
				riskPerTrade: "0% (Spot DCA only at deep cycle)",
				mandate: cryptoMandate,
			};
			break;

		case "insufficient":
			cryptoPerms = {
				scalp: {
					status: "not_allowed",
					label: "Data Degraded",
					reason: "Crypto flow telemetry incomplete.",
				},
				swing: {
					status: "not_allowed",
					label: "Data Degraded",
					reason: "Incomplete on-chain coverage. Stand aside.",
				},
				dca: {
					status: "selective",
					label: "Scheduled Only",
					reason: "Scheduled cold-storage spot DCA continues.",
				},
				maxExposure: "0% Active Risk (Data Offline)",
				riskPerTrade: "0% (Data Offline)",
				mandate: cryptoMandate,
			};
			break;

		default:
			cryptoPerms = {
				scalp: {
					status: "not_allowed",
					label: "Not Allowed",
					reason: "Cascading liquidation phase.",
				},
				swing: {
					status: "not_allowed",
					label: "Not Allowed",
					reason: "Do not attempt to catch falling knives.",
				},
				dca: {
					status: "paused",
					label: "Tranche Plan Only",
					reason:
						"Spot accumulation restricted to 200-week MA deep value zones.",
				},
				maxExposure: "Trading Frozen: Maximum Stablecoin Defense",
				riskPerTrade: "0% (Trading Frozen)",
				mandate: cryptoMandate,
			};
			break;
	}

	const cryptoValState = cryptoRegime.dualAxis?.valuationState;
	if (cryptoValState === "distribution") {
		if (
			cryptoEffectiveState === "risk_on" ||
			cryptoEffectiveState === "selective"
		) {
			cryptoPerms.dca.label = "Cycle Overheat (Trim)";
			cryptoPerms.dca.reason =
				"Bitcoin MVRV is in Distribution Zone. Pause top-chasing DCA and scale partial profits into USDC/USDT.";
		}
	} else if (cryptoValState === "accumulation") {
		if (cryptoEffectiveState === "stress") {
			cryptoPerms.dca.label = "Tranche Plan (Deep Floor)";
			cryptoPerms.dca.reason =
				"Spot accumulation restricted to predetermined limit tranches near on-chain realized price floor (MVRV <= 1.0x).";
		} else if (cryptoEffectiveState === "defensive") {
			cryptoPerms.dca.label = "Asymmetric Value DCA";
			cryptoPerms.dca.reason =
				"Trend is risk-off, but Bitcoin MVRV indicates an accumulation band. Accumulate spot BTC tranches into cold storage.";
		}
	}

	cryptoEffectiveState = applyTradingPolicy(
		cryptoPerms,
		cryptoRegime,
		globalRegime,
		isBtcVolExpanded,
	);
	const altcoinEligibleState =
		cryptoEffectiveState === "risk_on" && options?.ethBtcAbove50Ma === false
			? "selective"
			: cryptoEffectiveState;

	// 3. Altcoin Gating Protocol
	// Hard Gate: Altcoins are locked unless BTC is above 200D MA and Dominance is below cap
	const adjDom = options?.adjustedBtcDominance ?? null;
	const rawDom = options?.btcDominance ?? null;
	const btcDom = adjDom ?? rawDom;
	const domCeiling =
		adjDom != null
			? thresholds.crypto.altcoinAdjustedBtcDominanceMax
			: thresholds.crypto.altcoinBtcDominanceMax;
	const domLabel = adjDom != null ? "Adjusted BTC Dominance" : "BTC Dominance";
	const btcAbove200 = options?.btcAbove200Ma ?? false;

	let altcoinPerms: MarketPermissions;

	if (!btcAbove200 || btcDom == null) {
		altcoinPerms = {
			scalp: {
				status: "not_allowed",
				label: "Locked Out",
				reason:
					btcDom == null
						? "Current Bitcoin dominance is unavailable."
						: "Bitcoin is below its 200-day average or trend data is unavailable.",
			},
			swing: {
				status: "not_allowed",
				label: "Locked Out",
				reason:
					"Macro crypto structure is bearish; altcoins face severe drawdown risk.",
			},
			dca: {
				status: "not_allowed",
				label: "Forbidden",
				reason: "Never DCA into downtrending altcoins.",
			},
			maxExposure: "0% (Hard Locked Below BTC 200D MA)",
			riskPerTrade: "0% (Hard Locked)",
			mandate: getSizingMandate("defensive"),
		};
	} else if (btcDom > domCeiling) {
		altcoinPerms = {
			scalp: {
				status: "not_allowed",
				label: "Locked Out",
				reason: `${domLabel} is high (${btcDom.toFixed(1)}% > ${domCeiling}%). Capital is concentrating in Bitcoin.`,
			},
			swing: {
				status: "not_allowed",
				label: "Locked Out",
				reason: `${domLabel} is high (${btcDom.toFixed(1)}%). Bitcoin absorbing market liquidity; altcoins underperforming BTC.`,
			},
			dca: {
				status: "not_allowed",
				label: "Forbidden",
				reason: "Altcoins strictly non-DCA assets.",
			},
			maxExposure: "0% (Capital Concentrating in BTC)",
			riskPerTrade: "0% (Concentrated in BTC)",
			mandate: getSizingMandate("defensive"),
		};
	} else if (altcoinEligibleState === "risk_on") {
		// Full Alt-Season expansion conditions met (respecting global downgrade)
		altcoinPerms = {
			scalp: {
				status: "selective",
				label: "Selective (Major L1s)",
				reason:
					"Alt-season liquidity rotation active. High-beta ecosystem majors only.",
			},
			swing: {
				status: "selective",
				label: "Selective (Strict Stops)",
				reason:
					"Ride confirmed relative-strength leaders. Must exit immediately if BTC wavers.",
			},
			dca: {
				status: "not_allowed",
				label: "Not Recommended",
				reason:
					"Altcoins are momentum trading vehicles, not multi-cycle DCA assets.",
			},
			maxExposure: "Hard Cap <= 3.0% of Total Wealth",
			riskPerTrade: "Risk max 0.5% of the allocated trading bucket per setup",
			mandate: {
				riskCapitalBase: "allocated_trading_bucket",
				tradingAllocationPct: 15,
				maxRiskPerTradePct: 0.5,
				maxPortfolioExposurePct: 3.0,
				cashTargetPct: 40.0,
				isTradingLocked: false,
				label: "Alt-Season Expansion (Max 3.0% Wealth Cap)",
				state: "risk_on",
				dcaPace: "paused",
			},
		};
	} else if (altcoinEligibleState === "selective") {
		// BTC range consolidation or ETH/BTC < 50D MA -> tactical major rotation
		altcoinPerms = {
			scalp: {
				status: "selective",
				label: "Selective (Top 10)",
				reason:
					cryptoEffectiveState === "risk_on" &&
					options?.ethBtcAbove50Ma === false
						? "ETH/BTC remains below its 50D MA; altcoin expansion capped at 1.5% until breadth confirms."
						: "BTC consolidating with softening dominance. Intraday setups on liquid majors only.",
			},
			swing: {
				status: "selective",
				label: "Selective (Tight Trailing)",
				reason:
					"Tactical swings on Top-10 majors with strict breakeven stops at +1.5R.",
			},
			dca: {
				status: "not_allowed",
				label: "Forbidden",
				reason: "Never DCA into altcoins during consolidation.",
			},
			maxExposure: "Hard Cap <= 1.5% of Total Wealth (Top 10 Majors Spot Only)",
			riskPerTrade: "Risk max 0.25% of the allocated trading bucket per setup",
			mandate: {
				riskCapitalBase: "allocated_trading_bucket",
				tradingAllocationPct: 15,
				maxRiskPerTradePct: 0.25,
				maxPortfolioExposurePct: 1.5,
				cashTargetPct: 45.0,
				isTradingLocked: false,
				label: "Selective Alt-Rotation (Max 1.5% Wealth Cap)",
				state: "selective",
				dcaPace: "paused",
			},
		};
	} else {
		altcoinPerms = {
			scalp: {
				status: "not_allowed",
				label: "Locked Out",
				reason: "Crypto macro regime is defensive/stress.",
			},
			swing: {
				status: "not_allowed",
				label: "Locked Out",
				reason: "Risk-off regime; preserve capital in BTC or stablecoins.",
			},
			dca: {
				status: "not_allowed",
				label: "Forbidden",
				reason: "Zero altcoin accumulation allowed in risk-off.",
			},
			maxExposure: "0% (Locked in Risk-Off)",
			riskPerTrade: "0% (Locked in Risk-Off)",
			mandate: getSizingMandate("defensive"),
		};
	}

	const ihsgSectorGates: string[] = [];
	const usdidrFactor = ihsgRegime.factors.find((f) => f.key === "usdidr_trend");
	if (usdidrFactor && usdidrFactor.direction === "bearish") {
		ihsgSectorGates.push(
			"STRICT AVOID: Heavy Importers & Consumer Retail (Weak IDR Pressure)",
		);
	} else if (usdidrFactor && usdidrFactor.direction === "bullish") {
		ihsgSectorGates.push(
			"FAVORED: Banking & Consumer Staples (Favorable IDR Liquidity)",
		);
	}

	if (
		ihsgRegime.contextFlags.some((f) =>
			f.includes("Compressed BI-Fed Policy Spread"),
		)
	) {
		ihsgSectorGates.push(
			"CAUTION: Rate-Sensitive Property & High-Debt Issuers (Compressed BI-Fed Policy Spread)",
		);
	}

	if (
		ihsgRegime.contextFlags.some((f) => f.includes("Conglomerate Divergence"))
	) {
		ihsgSectorGates.push(
			"DIVERGENCE: ^JKSE and EIDO diverging; confirm Big-4 bank and LQ45 participation before sizing",
		);
	}

	const rotationFlag = ihsgRegime.contextFlags.find(
		(f) => f.startsWith("Rotation:") || f.startsWith("Sector Leadership:"),
	);
	if (rotationFlag) {
		ihsgSectorGates.push(
			`LIVE ROTATION: ${rotationFlag.replace(/^(Rotation|Sector Leadership):\s*/, "")}`,
		);
	}

	const breadthFactor = ihsgRegime.factors.find(
		(f) => f.key === "ihsg_breadth",
	);
	if (breadthFactor) {
		const breadthTone =
			breadthFactor.direction === "bullish"
				? "Broad Participation"
				: breadthFactor.direction === "bearish"
					? "Narrow Index Leadership"
					: "Selective Rotation";
		ihsgSectorGates.push(
			`BREADTH GATE: ${breadthFactor.valueStr} (${breadthTone})`,
		);
	}

	const oilChg = options?.commodityQuotes?.oilBrentChangePct ?? null;
	const goldChg = options?.commodityQuotes?.goldChangePct ?? null;
	const copperChg = options?.commodityQuotes?.copperChangePct ?? null;
	if (oilChg != null && oilChg >= 3.0) {
		ihsgSectorGates.push(
			`COMMODITY HEADWIND: Energy import and APBN subsidy pressure on Brent +${oilChg.toFixed(1)}%`,
		);
	}
	if (goldChg != null && goldChg >= 1.2) {
		ihsgSectorGates.push(
			`SAFE-HAVEN BID: Precious Metals Miners (ANTM) Supported by Gold +${goldChg.toFixed(1)}%`,
		);
	} else if (copperChg != null && copperChg <= -2.0) {
		ihsgSectorGates.push(
			`COMMODITY HEADWIND: Base Metals (ANTM) Pressured by Copper ${copperChg.toFixed(1)}%`,
		);
	}

	for (const [regime, permission] of [
		[ihsgRegime, ihsgPerms],
		[cryptoRegime, cryptoPerms],
	] as const) {
		if (regime.state === "insufficient") {
			permission.dca = {
				status: "paused",
				label: "Paused",
				reason: "Current market evidence is insufficient.",
			};
			if (permission.mandate) permission.mandate.dcaPace = "paused";
		} else if (regime.dualAxis?.valuationState === "distribution") {
			permission.dca = {
				status: "paused",
				label: "Valuation caution",
				reason:
					"Pause fresh discretionary accumulation while valuation is stretched. Review the investment thesis separately.",
			};
			if (permission.mandate) permission.mandate.dcaPace = "paused";
		}
		if (
			regime.id === "crypto" &&
			regime.state !== "insufficient" &&
			regime.dualAxis?.valuationAvailable === false
		) {
			permission.dca = {
				status: "selective",
				label: "Existing schedule only",
				reason:
					"Bitcoin valuation is unavailable. Follow only an independently authorized core schedule at the existing pace. No valuation-based buy or acceleration.",
			};
		}
		if (
			permission.mandate &&
			permission.dca.status !== "paused" &&
			(permission.dca.label === "Value Tranches (Discount)" ||
				permission.dca.label === "Asymmetric Value DCA")
		)
			permission.mandate.dcaPace = "tranche_only";
		if (permission.mandate?.dcaPace === "tranche_only")
			permission.dca = {
				status: "selective",
				label: "Tranche plan only",
				reason:
					"Use only predetermined investment tranches. New swing permissions are assessed separately.",
			};
	}

	if (
		ihsgPerms.mandate &&
		!ihsgPerms.mandate.isTradingLocked &&
		ihsgPerms.mandate.state === "risk_on" &&
		ihsgRegime.dualAxis?.valuationState !== "distribution" &&
		ihsgPerms.dca.status !== "paused" &&
		(ihsgRegime.dualAxis?.trendScore ?? ihsgRegime.score) >= 75 &&
		options?.ihsgDrawdownPct != null &&
		options.ihsgDrawdownPct >= -3.5
	) {
		ihsgPerms.dca = {
			status: "allowed",
			label: "Measured pace (near 52W high)",
			reason:
				"Index sits near 52-week highs with elevated trend score. Keep scheduled core DCA disciplined and avoid lump-sum chasing.",
		};
	}

	const imminentEvents = (options?.imminentCriticalEvents ?? []).filter(
		(pa) => pa.urgency === "imminent",
	);

	// Continuous inverse-volatility risk scaling + H-0/H-1 verified critical catalyst haircut
	const applyEffectiveRisk = (
		perms: MarketPermissions,
		realizedVol: number | null | undefined,
		volCap: number,
		label: string,
	) => {
		const mandate = perms.mandate;
		if (
			!mandate ||
			mandate.isTradingLocked ||
			mandate.maxRiskPerTradePct <= 0
		) {
			return;
		}
		let eff = mandate.maxRiskPerTradePct;
		if (realizedVol != null && realizedVol > volCap * 0.75) {
			const scalar = Math.min(1, volCap / realizedVol);
			eff = Math.max(0.25, Math.floor(eff * scalar * 20) / 20);
		}
		if (imminentEvents.length > 0 && eff > 0.5) {
			eff = Math.min(eff, 0.5);
			mandate.eventRiskHaircut = true;
			summaryNotes.push(
				`${label}: imminent verified catalyst (${imminentEvents[0].badgeText}) caps swing risk at ${eff}%.`,
			);
		}
		mandate.effectiveRiskPerTradePct = Number(eff.toFixed(2));
	};

	applyEffectiveRisk(
		ihsgPerms,
		options?.ihsgRealizedVol,
		thresholds.ihsg.downsideVolCapPct,
		"IHSG",
	);
	applyEffectiveRisk(
		cryptoPerms,
		options?.btcRealizedVol,
		thresholds.crypto.downsideVolCapPct,
		"Crypto",
	);

	if (altcoinPerms.mandate) altcoinPerms.mandate.dcaPace = "paused";
	const corrIhsgBtc = options?.correlation30d?.ihsgBtc ?? null;
	const corrBtcSpx = options?.correlation30d?.btcSpx ?? null;
	const highMeasuredCorr = corrIhsgBtc != null && corrIhsgBtc >= 0.45;
	const correlationWarning =
		ihsgPerms.mandate?.state === "risk_on" &&
		cryptoPerms.mandate?.state === "risk_on"
			? `Both IHSG and Crypto are Risk-On${corrIhsgBtc != null ? ` (30D IHSG/BTC ${corrIhsgBtc.toFixed(2)}` : ""}${corrIhsgBtc != null && corrBtcSpx != null ? `, BTC/SPX ${corrBtcSpx.toFixed(2)})` : corrIhsgBtc != null ? ")" : ""}. Because both share global dollar liquidity risk, keep combined tactical swing exposure within 15-20% of total equity.`
			: highMeasuredCorr
				? `Elevated 30D IHSG/BTC return correlation (${corrIhsgBtc.toFixed(2)}). Avoid sizing correlated swings as independent bets.`
				: corrBtcSpx != null && corrBtcSpx >= 0.55
					? `Elevated 30D BTC/SPX return correlation (${corrBtcSpx.toFixed(2)}). Treat crypto swings as equity-beta risk.`
					: null;

	const safeTargetPct = Math.max(
		ihsgPerms.mandate?.cashTargetPct ?? 40,
		cryptoPerms.mandate?.cashTargetPct ?? 40,
	);
	const safeBucket = {
		targetPct: safeTargetPct,
		postureLabel:
			safeTargetPct >= 65
				? "Maximum Defense"
				: safeTargetPct >= 50
					? "Elevated Dry Powder"
					: "Baseline Anchor",
		netCarryPct: options?.safeBucketCarry?.netCarryPct ?? null,
		carrySource: options?.safeBucketCarry?.carrySource ?? null,
	};

	return {
		ihsg: ihsgPerms,
		crypto: cryptoPerms,
		altcoins: altcoinPerms,
		ihsgSectorGates,
		globalStressActive,
		correlationWarning,
		correlation30d: options?.correlation30d,
		safeBucket,
		summaryNotes,
	};
}
