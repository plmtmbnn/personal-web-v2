import type {
	CryptoAnalystVerdict,
	CryptoAsset,
	CryptoCompassCondition,
	CryptoDevelopingCandidate,
	CryptoResearch,
	CryptoSwingCandidate,
	CryptoTradePlan,
} from "../types";
import {
	DILUTION_OVERHANG_RATIO,
	resolveCryptoEntryZone,
} from "./crypto-research";
import { MIN_CRYPTO_NET_RR, netCryptoTradeRisk } from "./crypto-risk";
import { roundCryptoPrice } from "./formatters";

export function resolveCryptoAnalystVerdict(input: {
	asset: CryptoAsset;
	candidate?: CryptoSwingCandidate | CryptoDevelopingCandidate | null;
	research?: CryptoResearch | null;
	compassCondition?: CryptoCompassCondition | null;
}): CryptoAnalystVerdict {
	const { asset, candidate, research, compassCondition } = input;
	const warnings: string[] = [];

	if (compassCondition?.isTradingLocked) {
		warnings.push(
			`Investment Compass Crypto is in ${compassCondition.stateLabel} protection (0% new live swing risk)`,
		);
	}

	if (asset.hasLeverageTrap) {
		warnings.push("Perp-led leverage trap (high funding + weak spot flow)");
	} else if (asset.fundingRate8hPct != null && asset.fundingRate8hPct >= 0.03) {
		warnings.push(
			`Elevated 8h perp funding (+${asset.fundingRate8hPct.toFixed(3)}%)`,
		);
	}
	if (
		asset.hasDilutionOverhang ||
		(asset.mcapToFdvRatio != null &&
			asset.mcapToFdvRatio < DILUTION_OVERHANG_RATIO)
	) {
		warnings.push(
			`High FDV unlock overhang (${Math.round((asset.mcapToFdvRatio ?? 0) * 100)}% circulating)`,
		);
	}
	if (asset.spreadBps >= 15) {
		warnings.push(
			`Wide L1 orderbook spread (${asset.spreadBps.toFixed(1)} bps)`,
		);
	}
	if (asset.markOracleBasisPct != null && asset.markOracleBasisPct >= 0.25) {
		warnings.push(
			`Elevated perp basis (+${asset.markOracleBasisPct.toFixed(2)}%)`,
		);
	}
	if (asset.return30dPct != null && asset.return30dPct >= 45) {
		warnings.push(`Extended 30D run (+${asset.return30dPct.toFixed(1)}%)`);
	}
	if (
		asset.symbol !== "BTC" &&
		asset.rsVsBtc30dPct != null &&
		asset.rsVsBtc30dPct < 0
	) {
		warnings.push(`Lagging BTC 30D RS (${asset.rsVsBtc30dPct.toFixed(1)}%)`);
	}

	const defaultStop = roundCryptoPrice(research?.stop ?? asset.low24h * 0.97);
	const defaultTarget = roundCryptoPrice(
		research?.target ?? asset.price * 1.12,
	);
	const fallbackRisk = netCryptoTradeRisk({
		entry: asset.price,
		stop: defaultStop,
		target: defaultTarget,
	});

	const fallbackSimulatorPlan: CryptoTradePlan = {
		playbook: research?.playbook ?? "custom",
		entryLow: roundCryptoPrice(asset.price * 0.995),
		entryHigh: roundCryptoPrice(asset.price),
		stopLoss: defaultStop,
		stopLossPct: fallbackRisk.stopPct,
		target1: defaultTarget,
		target1Pct: fallbackRisk.targetPct,
		netRr: fallbackRisk.netRr,
		isTradable: false,
		note: research?.reason ?? "Custom 1x spot paper trade plan.",
	};

	const pillars = research?.pillars ?? {
		trendAndRs: 0,
		structureAndClose: 0,
		spotFlowAndRvol: 0,
		perpPositioning: 0,
		tokenomicsAndLiquidity: 0,
		total: asset.qualityScore,
	};

	const referenceLevels = {
		pivot: research?.pivot ?? null,
		supportFloor: research?.supportFloor ?? null,
		vwap24h: asset.vwap24h,
		atr14: research?.atr14 ?? null,
	};

	// Confirmed candidate or confirmed research
	if (candidate && "entryLow" in candidate) {
		let entryHigh = candidate.entryHigh;
		let riskCheck = netCryptoTradeRisk({
			entry: entryHigh,
			stop: candidate.stop,
			target: candidate.target,
		});
		if (
			(riskCheck.netRr == null || riskCheck.netRr < MIN_CRYPTO_NET_RR) &&
			candidate.entryLow < entryHigh
		) {
			const lowCheck = netCryptoTradeRisk({
				entry: candidate.entryLow,
				stop: candidate.stop,
				target: candidate.target,
			});
			if (lowCheck.netRr != null && lowCheck.netRr >= MIN_CRYPTO_NET_RR) {
				entryHigh = candidate.entryLow;
				riskCheck = lowCheck;
			}
		}

		if (riskCheck.netRr == null || riskCheck.netRr < MIN_CRYPTO_NET_RR) {
			const reason = `Fee-adjusted Net R:R (${riskCheck.netRr ?? 0}R) is below ${MIN_CRYPTO_NET_RR}R after 0.30% spot friction.`;
			return {
				posture: "no_entry",
				playbook: candidate.playbook,
				badgeLabel: "Insufficient Net R:R",
				headline: "Reward-to-risk below 2.0R threshold",
				reason,
				qualityScore: candidate.qualityScore,
				pillars,
				entryLabel: null,
				entryLow: null,
				entryHigh: null,
				stopPrice: null,
				stopPct: null,
				targetPrice: null,
				targetPct: null,
				netRr: riskCheck.netRr,
				isBlueSky: candidate.isBlueSky,
				warnings: [...new Set([...warnings, ...candidate.warnings])],
				referenceLevels,
				simulatorPlan: { ...fallbackSimulatorPlan, note: reason },
			};
		}

		const netRr = riskCheck.netRr;
		const sessionTag = research?.isIntradaySession
			? "Intraday UTC forming"
			: "Closed daily confirm";
		return {
			posture: "confirmed",
			playbook: candidate.playbook,
			badgeLabel:
				candidate.playbook === "vcp_breakout"
					? "Confirmed VCP Breakout"
					: "Confirmed Support Reclaim",
			headline: `${candidate.playbookLabel} (${sessionTag}) with ${netRr}R net reward-to-risk`,
			reason:
				research?.reason ??
				`Confirmed ${candidate.playbookLabel.toLowerCase()} backed by ${candidate.rvol30d}x 30D volume.`,
			qualityScore: candidate.qualityScore,
			pillars,
			entryLabel:
				candidate.playbook === "vcp_breakout"
					? "Pivot buy zone"
					: "Reclaim buy zone",
			entryLow: candidate.entryLow,
			entryHigh,
			stopPrice: candidate.stop,
			stopPct: riskCheck.stopPct,
			targetPrice: candidate.target,
			targetPct: riskCheck.targetPct,
			netRr,
			isBlueSky: candidate.isBlueSky,
			warnings: [...new Set([...warnings, ...candidate.warnings])],
			referenceLevels,
			simulatorPlan: {
				playbook: candidate.playbook,
				entryLow: candidate.entryLow,
				entryHigh,
				stopLoss: candidate.stop,
				stopLossPct: riskCheck.stopPct,
				target1: candidate.target,
				target1Pct: riskCheck.targetPct,
				netRr,
				isTradable: true,
				note: `${candidate.playbookLabel} (${netRr}R net after 0.30% spot friction)`,
			},
		};
	}

	if (
		research?.state === "confirmed" &&
		research.playbook &&
		research.pivot &&
		research.stop &&
		research.target
	) {
		const atr = research.atr14 ?? asset.price * 0.03;
		const zone = resolveCryptoEntryZone({
			playbook: research.playbook,
			pivot: research.pivot,
			close: asset.price,
			atr14: atr,
		});
		const entryLow = zone.entryLow;
		let entryHigh = zone.entryHigh;
		let risk = netCryptoTradeRisk({
			entry: entryHigh,
			stop: research.stop,
			target: research.target,
		});
		if (risk.netRr == null || risk.netRr < MIN_CRYPTO_NET_RR) {
			const lowRisk = netCryptoTradeRisk({
				entry: entryLow,
				stop: research.stop,
				target: research.target,
			});
			if (lowRisk.netRr != null && lowRisk.netRr >= MIN_CRYPTO_NET_RR) {
				entryHigh = entryLow;
				risk = lowRisk;
			} else {
				const reason = `Fee-adjusted Net R:R (${risk.netRr ?? 0}R) is below ${MIN_CRYPTO_NET_RR}R after 0.30% spot friction.`;
				return {
					posture: "no_entry",
					playbook: research.playbook,
					badgeLabel: "Insufficient Net R:R",
					headline: "Reward-to-risk below 2.0R threshold",
					reason,
					qualityScore: research.pillars.total,
					pillars: research.pillars,
					entryLabel: null,
					entryLow: null,
					entryHigh: null,
					stopPrice: null,
					stopPct: null,
					targetPrice: null,
					targetPct: null,
					netRr: risk.netRr,
					isBlueSky: research.isBlueSky,
					warnings,
					referenceLevels,
					simulatorPlan: { ...fallbackSimulatorPlan, note: reason },
				};
			}
		}
		const label =
			research.playbook === "vcp_breakout" ? "VCP Breakout" : "Support Reclaim";
		const sessionTag = research.isIntradaySession
			? "Intraday UTC forming"
			: "Closed daily confirm";

		return {
			posture: "confirmed",
			playbook: research.playbook,
			badgeLabel: `Confirmed ${label}`,
			headline: `${label} (${sessionTag}) offering ${risk.netRr ?? 2}R net reward-to-risk`,
			reason: research.reason,
			qualityScore: research.pillars.total,
			pillars: research.pillars,
			entryLabel:
				research.playbook === "vcp_breakout"
					? "Pivot buy zone"
					: "Reclaim buy zone",
			entryLow,
			entryHigh,
			stopPrice: research.stop,
			stopPct: risk.stopPct,
			targetPrice: research.target,
			targetPct: risk.targetPct,
			netRr: risk.netRr,
			isBlueSky: research.isBlueSky,
			warnings,
			referenceLevels,
			simulatorPlan: {
				playbook: research.playbook,
				entryLow,
				entryHigh,
				stopLoss: research.stop,
				stopLossPct: risk.stopPct,
				target1: research.target,
				target1Pct: risk.targetPct,
				netRr: risk.netRr,
				isTradable: true,
				note: `${label} (${risk.netRr ?? 2}R net after 0.30% spot friction)`,
			},
		};
	}

	if (
		(candidate && "triggerLevel" in candidate) ||
		research?.state === "developing"
	) {
		const trigger =
			candidate && "triggerLevel" in candidate
				? candidate.triggerLevel
				: (research?.pivot ?? asset.price);
		const stop =
			candidate && "triggerLevel" in candidate
				? candidate.stop
				: (research?.stop ?? defaultStop);
		const playbook =
			candidate && "triggerLevel" in candidate
				? candidate.playbook
				: (research?.playbook ?? "vcp_breakout");
		const estTarget = roundCryptoPrice(
			research?.target ?? trigger + 2.6 * Math.max(0.0001, trigger - stop),
		);
		const risk = netCryptoTradeRisk({
			entry: trigger,
			stop,
			target: estTarget,
		});

		return {
			posture: "developing",
			playbook,
			badgeLabel:
				playbook === "vcp_breakout"
					? "Developing VCP Coil"
					: "Testing HTF Support",
			headline:
				playbook === "vcp_breakout"
					? "Watchlist setup coiling below breakout trigger"
					: "Watchlist setup testing multi-week support floor",
			reason:
				(candidate && "triggerLevel" in candidate
					? candidate.reason
					: research?.reason) ??
				"Wait for confirmed daily close and spot volume expansion before executing.",
			qualityScore: research?.pillars.total ?? asset.qualityScore,
			pillars,
			entryLabel: "Trigger level (wait for confirm)",
			entryLow: trigger,
			entryHigh: trigger,
			stopPrice: stop,
			stopPct: risk.stopPct,
			targetPrice: estTarget,
			targetPct: risk.targetPct,
			netRr: risk.netRr,
			isBlueSky: false,
			warnings,
			referenceLevels,
			simulatorPlan: {
				...fallbackSimulatorPlan,
				playbook,
				entryLow: trigger,
				entryHigh: trigger,
				stopLoss: stop,
				stopLossPct: risk.stopPct,
				target1: estTarget,
				target1Pct: risk.targetPct,
				netRr: risk.netRr,
			},
		};
	}

	const noEntryBadge =
		research?.state === "vetoed"
			? "Vetoed / Trap Risk"
			: research?.state === "extended"
				? "Extended Above Pivot"
				: "No Swing Entry";

	return {
		posture: "no_entry",
		playbook: research?.playbook ?? null,
		badgeLabel: noEntryBadge,
		headline:
			research?.state === "vetoed"
				? "Blocked by microstructure or risk guard"
				: research?.state === "extended"
					? "Extended above pivot; do not chase"
					: "No high-probability 1x spot swing setup",
		reason:
			research?.reason ??
			"Wait for a clean volatility contraction breakout or HTF support reclaim with >= 2.0R net reward.",
		qualityScore: research?.pillars.total ?? asset.qualityScore,
		pillars,
		entryLabel: null,
		entryLow: null,
		entryHigh: null,
		stopPrice: null,
		stopPct: null,
		targetPrice: null,
		targetPct: null,
		netRr: null,
		isBlueSky: false,
		warnings,
		referenceLevels,
		simulatorPlan: fallbackSimulatorPlan,
	};
}
