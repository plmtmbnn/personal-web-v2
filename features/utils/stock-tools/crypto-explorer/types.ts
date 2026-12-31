import type {
	MarketPermissions,
	RegimeState,
} from "@/features/investment/types";

export type CryptoPlaybookType = "vcp_breakout" | "support_reclaim";

export type CryptoSetupState =
	| "unavailable"
	| "no_setup"
	| "developing"
	| "confirmed"
	| "extended"
	| "vetoed";

export interface CryptoDailyBar {
	session: string; // YYYY-MM-DD (UTC)
	open: number;
	high: number;
	low: number;
	close: number;
	volumeBase: number;
	quoteVolumeUsd: number;
	tradesCount: number;
	takerBuyQuoteUsd: number;
	takerBuySharePct: number; // 0-100
	netTakerDeltaUsd: number; // takerBuyQuoteUsd - takerSellQuoteUsd
}

export interface CryptoPerpSnapshot {
	symbol: string;
	fundingRate8hPct: number | null;
	fundingAprPct?: number | null;
	venueFundingSpread8hPct?: number | null;
	venuesReporting?: number;
	openInterestUsd: number | null;
	markOracleBasisPct: number | null;
	provider: string;
}

export interface CryptoTokenomicsMeta {
	symbol: string;
	name: string;
	category: string;
	marketCapUsd: number | null;
	fdvUsd: number | null;
	mcapToFdvRatio: number | null;
	marketCapRank: number | null;
}

export interface CryptoAsset {
	symbol: string; // e.g. "SOL"
	pair: string; // e.g. "SOLUSDT"
	name: string;
	category: string;
	price: number;
	open24h: number;
	high24h: number;
	low24h: number;
	change24hPct: number;
	vwap24h: number;
	closeToVwapPct: number;
	quoteVolume24hUsd: number;
	tradesCount24h: number;
	avgTradeUsd24h: number;
	bidPrice: number;
	bidQty: number;
	askPrice: number;
	askQty: number;
	bidAskImbalancePct: number; // 0-100
	spreadBps: number;
	spotTakerBuy24hPct: number | null;
	spotNetDelta5dUsd: number | null;
	rvol30d: number | null;
	return30dPct: number | null;
	rsVsBtc30dPct: number | null;
	fundingRate8hPct: number | null;
	openInterestUsd: number | null;
	markOracleBasisPct: number | null;
	perpProvider: string | null;
	marketCapUsd: number | null;
	fdvUsd: number | null;
	mcapToFdvRatio: number | null;
	marketCapRank: number | null;
	hasDilutionOverhang: boolean;
	hasLeverageTrap: boolean;
	setupState: CryptoSetupState;
	playbook: CryptoPlaybookType | null;
	qualityScore: number;
	history10d: Array<{
		d: string;
		c: number;
		h: number;
		l: number;
		volUsd: number;
		netDeltaUsd: number;
		takerBuyPct: number;
	}>;
}

export interface CryptoPillarScores {
	trendAndRs: number; // max 30
	structureAndClose: number; // max 25
	spotFlowAndRvol: number; // max 20
	perpPositioning: number; // max 15
	tokenomicsAndLiquidity: number; // max 10
	total: number; // 0-100
}

export interface CryptoResearch {
	symbol: string;
	pair: string;
	category: string;
	state: CryptoSetupState;
	playbook: CryptoPlaybookType | null;
	reason: string;
	sessions: number;
	retrievedAt: string;
	close: number;
	ema21: number | null;
	sma50: number | null;
	sma200: number | null;
	slope200Pct: number | null;
	atr14: number | null;
	atrContractionRatio: number | null;
	closeRangePct: number;
	rvol30d: number | null;
	volumeDryUpRatio: number | null;
	return30dPct: number | null;
	btcReturn30dPct: number | null;
	rsVsBtc30dPct: number | null;
	rsVsEth30dPct?: number | null;
	altBtcAboveSma20: boolean | null;
	realizedVol30dAnnPct?: number | null;
	avwapFromBase?: number | null;
	pivot: number | null;
	supportFloor: number | null;
	stop: number | null;
	tp1Target?: number | null;
	target: number | null;
	isBlueSky: boolean;
	isIntradayTrigger?: boolean;
	contractions: number[];
	criteria: Record<string, "pass" | "fail" | "unavailable">;
	pillars: CryptoPillarScores;
	isIntradaySession?: boolean;
	signalStatus14d?:
		| "strengthened"
		| "weakened"
		| "reaction_failure"
		| "target_hit"
		| null;
	chart?: Array<{
		session: string;
		close: number;
		ema21: number | null;
		sma50: number | null;
	}>;
}

export interface CryptoSwingCandidate {
	symbol: string;
	pair: string;
	name: string;
	category: string;
	playbook: CryptoPlaybookType;
	playbookLabel: string;
	close: number;
	pivot: number;
	entryLow: number;
	entryHigh: number;
	stop: number;
	stopPct: number;
	tp1Target?: number | null;
	target: number;
	targetPct: number;
	isBlueSky: boolean;
	netRAtClose: number;
	netRAtEntryHigh: number;
	qualityScore: number;
	rvol30d: number;
	rsVsBtc30dPct: number | null;
	rsVsEth30dPct?: number | null;
	realizedVol30dAnnPct?: number | null;
	spotTakerBuy24hPct: number | null;
	fundingRate8hPct: number | null;
	fundingAprPct?: number | null;
	mcapToFdvRatio: number | null;
	warnings: string[];
	chart: Array<{
		session: string;
		close: number;
		ema21: number | null;
		sma50: number | null;
	}>;
}

export interface CryptoDevelopingCandidate {
	symbol: string;
	pair: string;
	name: string;
	category: string;
	playbook: CryptoPlaybookType;
	playbookLabel: string;
	close: number;
	triggerLevel: number;
	distanceToTriggerPct: number;
	stop: number;
	qualityScore: number;
	rsVsBtc30dPct: number | null;
	isIntradayTrigger?: boolean;
	reason: string;
}

export interface CryptoReplayOutcome {
	symbol: string;
	playbook: CryptoPlaybookType;
	entrySession: string;
	entryPrice: number;
	stopPrice: number;
	targetPrice: number;
	exitOutcome: "target" | "stop" | "time";
	netR: number;
	mfeR: number;
	maeR: number;
	observedDays: number;
}

export interface CryptoPlaybookReplayStats {
	count: number;
	winRatePct: number | null;
	avgNetR: number | null;
}

export interface CryptoReplaySummary {
	windowDays: number;
	totalSignals: number;
	wins: number;
	winRatePct: number | null;
	avgNetR: number | null;
	avgMfeR: number | null;
	avgMaeR: number | null;
	profitFactor?: number | null;
	payoffRatio?: number | null;
	maxDrawdownR?: number | null;
	insufficientSample?: boolean;
	btcBenchmarkReturnPct?: number | null;
	edge5dWinRatePct?: number | null;
	throttleMultiplier?: 1 | 0.5;
	byPlaybook?: Record<CryptoPlaybookType, CryptoPlaybookReplayStats>;
}

export interface CryptoCompassCondition {
	modelVersion: string;
	state: RegimeState;
	stateLabel: string;
	score: number;
	headline: string;
	isTradingLocked: boolean;
	riskPerTradePct: number;
	maxExposurePct: number;
	maxConcurrentPositions?: number;
	btcDominancePct: number | null;
	altcoinBtcDominanceMax: number;
	isAltcoinGateClosed: boolean;
	mvrvRatio: number | null;
	permissions?: {
		core: MarketPermissions["dca"];
		swing: MarketPermissions["swing"];
		scalp: MarketPermissions["scalp"];
	};
}

export interface CryptoUniverseBreadth {
	total: number;
	advancers24h: number;
	decliners24h: number;
	aboveSma50: number;
	aboveSma200: number;
	outperformingBtc30d: number;
	breadthThrustPp?: number;
	positive30dPct?: number;
}

export interface CryptoScanResponse {
	asOf: string;
	universeCount: number;
	compassCondition: CryptoCompassCondition | null;
	breadth: CryptoUniverseBreadth;
	replay: CryptoReplaySummary;
	candidates: CryptoSwingCandidate[];
	developing: CryptoDevelopingCandidate[];
	assets: CryptoAsset[];
}

export interface CryptoTradePlan {
	playbook: CryptoPlaybookType | "custom";
	entryLow: number;
	entryHigh: number;
	stopLoss: number;
	stopLossPct: number;
	target1: number;
	target1Pct: number;
	netRr: number | null;
	isTradable: boolean;
	note: string;
}

export interface CryptoAnalystVerdict {
	posture: "confirmed" | "developing" | "no_entry";
	playbook: CryptoPlaybookType | null;
	badgeLabel: string;
	headline: string;
	reason: string;
	qualityScore: number;
	pillars: CryptoPillarScores;
	entryLabel: string | null;
	entryLow: number | null;
	entryHigh: number | null;
	stopPrice: number | null;
	stopPct: number | null;
	tp1Price?: number | null;
	targetPrice: number | null;
	targetPct: number | null;
	netRr: number | null;
	isBlueSky: boolean;
	warnings: string[];
	referenceLevels: {
		pivot: number | null;
		supportFloor: number | null;
		vwap24h: number;
		avwapFromBase?: number | null;
		atr14: number | null;
	};
	simulatorPlan: CryptoTradePlan;
}

export type CryptoPickPlaybook =
	"VCP Breakout" | "Support Reclaim" | "Compass Core DCA" | "Custom";

export type CryptoExitReason =
	| "Target Hit"
	| "Stop Loss"
	| "Thesis Invalidation"
	| "Time Stop"
	| "Rebalance";

export interface CryptoPick {
	id: string;
	symbol: string;
	pair: string;
	coinName: string;
	category: string;
	status: "active" | "closed";
	playbook: CryptoPickPlaybook;
	buyPrice: number;
	quantityUnits: number;
	notionalUsd: number;
	targetPrice?: number;
	stopLossPrice?: number;
	entryDate: string;
	highWatermark: number;
	lowWatermark: number;
	highWatermarkDate?: string;
	lowWatermarkDate?: string;
	closedPrice?: number;
	closedDate?: string;
	exitReason?: CryptoExitReason;
	realizedPnlUsd?: number;
	realizedPnlPct?: number;
	peakGainPct?: number;
	maxDrawdownPct?: number;
	holdingDays?: number;
	notes?: string;
}
