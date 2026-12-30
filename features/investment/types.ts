import type { MarketEvidence } from "@/services/market-data/provenance";
import type { RetrievedMarketData } from "@/services/market-data/types";

import type {
	CryptoGlobalSnapshot,
	CrossVenuePerpBenchmark,
	MarketQuote,
	MacroSeries,
	PriceHistorySeries,
	CryptoFlowsSnapshot,
	IdxIndexSummarySnapshot,
	PolymarketFedSnapshot,
} from "@/services/market-data/types";

// CNN Fear & Greed payload

export interface CnnSeriesPoint {
	x: number;
	y: number;
	rating: string;
}

export interface CnnSubIndex {
	timestamp: number;
	score: number;
	rating: string;
	data: CnnSeriesPoint[];
}

export type FearAndGreedData = {
	fear_and_greed: {
		score: number;
		rating: string;
		timestamp: string;
		previous_close: number;
		previous_1_week: number;
		previous_1_month: number;
		previous_1_year: number;
	};
	fear_and_greed_historical: CnnSubIndex;
	market_momentum_sp500: CnnSubIndex;
	market_momentum_sp125: CnnSubIndex;
	stock_price_strength: CnnSubIndex;
	stock_price_breadth: CnnSubIndex;
	put_call_options: CnnSubIndex;
	market_volatility_vix: CnnSubIndex;
	market_volatility_vix_50: CnnSubIndex;
	junk_bond_demand: CnnSubIndex;
	safe_haven_demand: CnnSubIndex;
};

// Alternative.me Crypto Fear & Greed payload

export interface CryptoSentimentItem {
	value: string;
	value_classification: string;
	timestamp: string;
	time_until_update?: string;
}

export interface CryptoFearAndGreedResponse extends RetrievedMarketData {
	name: string;
	data: CryptoSentimentItem[];
}

// Derived domain models

export type Tone = "positive" | "neutral" | "caution" | "negative";

export type SourceKey =
	| "cnn"
	| "cryptoFng"
	| "quotes"
	| "coingecko"
	| "fred"
	| "indonesiaMacro"
	| "history"
	| "defillama"
	| "okx"
	| "onchain"
	| "idxFlows"
	| "polymarketFed";

export interface SourceStatus {
	status?: "current" | "partial" | "stale" | "unavailable";
	evidence?: Record<string, MarketEvidence>;
	ok: boolean;
	label: string;
	stale?: boolean;
	asOf?: string;
}

export interface IhsgAlphaCandidate {
	code: string;
	name: string;
	sector: string;
	close: number;
	changePct: number;
	valueIdr: number;
	foreignNetIdr: number;
	foreignParticipationPct: number;
	compositeScore: number;
	opportunity: string;
	setupBucket: "core" | "swing" | "scalp";
	entryZone: string;
	stopLoss: number;
	target1: number;
	rrr: number;
}

export interface IhsgForeignFlowSnapshot extends RetrievedMarketData {
	netBuySell1dIdr?: number | null; // e.g. -500_000_000_000 (net sell 500B IDR)
	rawNetBuySell1dIdr?: number | null;
	netBuySell5dIdr?: number | null;
	netBuySell10dIdr?: number | null;
	regularTurnoverIdr?: number | null;
	net5dPctOfTurnover?: number | null;
	ambiguousRowCount?: number;
	streakDays?: number | null; // e.g. -3 for 3 consecutive days of net foreign selling
	asOf?: string;
	advancers?: number;
	decliners?: number;
	unchanged?: number;
	liquidAdvancersPct?: number;
	crossingDistortionNote?: string | null;
	topAlphaPicks?: IhsgAlphaCandidate[];
}

export interface MarketStructureSummary {
	state:
		| "confirmed_uptrend"
		| "uptrend_under_pressure"
		| "rally_attempt"
		| "market_in_correction";
	distributionDays: number;
	stallingDays: number;
	effectiveDistCount: number;
	rallyDay: number;
	ftdConfirmed: boolean;
	ftdDate?: string | null;
	ftdFailed?: boolean;
	volumeProxy?: "index" | "eido" | "yahoo";
	note: string;
}

export interface TrackedInvestmentSignal {
	id: string;
	label: string;
	direction: "bullish" | "bearish" | "neutral";
	status: "active" | "strengthened" | "weakened" | "priced_in" | "falsified";
	intensity: 1 | 2 | 3 | 4 | 5;
	summary: string;
	transmissionChain: string[];
	asOf: string;
}

export interface CryptoTrendStackSummary {
	state:
		| "strong_uptrend"
		| "weakening_uptrend"
		| "range"
		| "recovery_attempt"
		| "weakening_downtrend"
		| "confirmed_downtrend";
	label: string;
	btcdMatrixLabel: string;
	altcoinGateBias: "open" | "selective" | "closed";
	volTertile?: "low" | "normal" | "high" | null;
}

export interface CryptoOnChainSnapshot extends RetrievedMarketData {
	provider?: string;
	mvrvZScore?: number | null; // Kept for backwards compatibility
	mvrvRatio?: number | null; // Realized MVRV Ratio (< 1.0 accumulation, > 2.8 distribution)
	nupl?: number | null; // Net Unrealized Profit/Loss (-1.0 to 1.0)
	asOf?: string;
	updatedAt?: number;
}

export interface InvestmentCompassData {
	fetchFailures?: Record<string, string>;
	degradedSources?: string[];
	sentiment: {
		traditional?: FearAndGreedData | null;
		crypto: CryptoFearAndGreedResponse | null;
		vix?: MarketQuote | null;
	};
	markets: {
		/** Quotes keyed by instrument id (see `data/instruments.ts`). */
		quotes: Record<string, MarketQuote>;
		cryptoGlobal: CryptoGlobalSnapshot | null;
		macro: Record<string, MacroSeries>;
		history?: Record<string, PriceHistorySeries | null>;
		cryptoFlows?: CryptoFlowsSnapshot | null;
		cryptoPerpBenchmarks?: {
			btc: CrossVenuePerpBenchmark | null;
			eth: CrossVenuePerpBenchmark | null;
		} | null;
		btcDominance30dDeltaPp?: number | null;
		ihsgFlows?: IhsgForeignFlowSnapshot | null;
		idxIndexSummary?: IdxIndexSummarySnapshot | null;
		cryptoOnChain?: CryptoOnChainSnapshot | null;
		polymarketFed?: PolymarketFedSnapshot | null;
		usMacroAssessment?: {
			label: string;
			stale: boolean;
			signals: string[];
			latestDate: string | null;
		} | null;
		idxResearchBreadth?: {
			above50: number;
			covered50: number;
			total: number;
			session: string;
			above200?: number;
			covered200?: number;
			developingCount?: number;
			confirmedCount?: number;
			fastBreadth8Pct?: number | null;
			slowBreadth200Pct?: number | null;
			inPinkZone?: boolean;
			breadthDivergence20dPp?: number | null;
			cyclicalVsDefensivePp?: number | null;
		} | null;
		idxSwingPicks?: Array<{
			symbol: string;
			sector?: string;
			close: number;
			entryLow: number;
			entryHigh: number;
			stop: number;
			target: number;
			netRAtCap: number;
			qualityScore?: number;
		}> | null;
		idxReplayStats?: {
			sampleSize: number;
			winRatePct: number;
			avgWinR: number;
			avgLossR: number;
			expectancyR: number;
			asOfSession: string;
		} | null;
		cryptoReplayStats?: {
			sampleSize: number;
			winRatePct: number;
			avgWinR: number;
			avgLossR: number;
			expectancyR: number;
			asOfSession: string;
		} | null;
	};
	sources: Record<string, SourceStatus>;
	fetchedAt: string;
	snapshotId?: string;
	previousSnapshot?: {
		asOf: string;
		regime: RegimeState;
		score: number;
		scores?: {
			global: number;
			ihsg: number;
			crypto: number;
		};
		regimesRaw?: {
			global: RegimeState;
			ihsg: RegimeState;
			crypto: RegimeState;
		};
		regimesEffective?: {
			global: RegimeState;
			ihsg: RegimeState;
			crypto: RegimeState;
		};
		postedExposureTargets?: {
			ihsg?: number;
			crypto?: number;
			altcoins?: number;
		};
		activeSignals?: TrackedInvestmentSignal[];
		scores5dAgo?: {
			global: number;
			ihsg: number;
			crypto: number;
		};
	};
	engineOutput?: CompassOutput;
}

// Decision engine and regime models

export type RegimeState =
	"risk_on" | "selective" | "defensive" | "stress" | "insufficient";

export type LeadingBias =
	"early_recovery" | "tailwind" | "early_warning" | "headwind" | "mixed";

export interface LeadingSignalItem {
	key: string;
	label: string;
	valueStr: string;
	direction: "bullish" | "bearish" | "neutral";
	note: string;
	asOf?: string;
}

export interface LeadingPulse {
	bias: LeadingBias;
	score: number;
	label: string;
	summary: string;
	signals: LeadingSignalItem[];
}

export interface RegimeFactor {
	key: string;
	label: string;
	valueStr: string;
	score: number; // 0 - 100
	weight: number;
	direction: "bullish" | "bearish" | "neutral";
	note: string;
	asOf?: string;
}

export interface MarketRegimeScore {
	missingFactors?: string[];
	id: "global" | "ihsg" | "crypto";
	title: string;
	marketName: string;
	state: RegimeState;
	rawState?: RegimeState;
	score: number; // 0 - 100
	coverage: number; // 0.0 - 1.0
	headline: string;
	diagnosis: string;
	causalSummary?: string;
	tone: Tone;
	factors: RegimeFactor[];
	contextFlags: string[];
	leading?: LeadingPulse | null;
	marketStructure?: MarketStructureSummary | null;
	cryptoTrendStack?: CryptoTrendStackSummary | null;
	transmissionChain?: string[];
	asymmetryZone?: {
		type: "accumulation" | "distribution";
		title: string;
		description: string;
	} | null;
	/** Dual-Axis separation: Trend vs Valuation */
	dualAxis?: {
		trendState: RegimeState;
		valuationState: "accumulation" | "fair" | "distribution" | "neutral";
		trendScore: number;
		valuationScore: number;
		valuationAvailable?: boolean;
		valuationLabel?: string;
	};
}

export type ActionPermission =
	"allowed" | "selective" | "not_allowed" | "paused";

export interface EmpiricalFollowThrough {
	active: boolean;
	winRatePct: number;
	expectancyR: number;
	sampleSize: number;
	multiplier: number;
}

export interface SizingMandateDetails {
	riskCapitalBase?: "allocated_trading_bucket";
	tradingAllocationPct?: number;
	maxRiskPerTradePct: number;
	effectiveRiskPerTradePct?: number;
	eventRiskHaircut?: boolean;
	volMultiplier?: number;
	empiricalFollowThrough?: EmpiricalFollowThrough;
	portfolioAnnualizedVolPct?: number | null;
	maxPortfolioExposurePct: number;
	postedExposureTargetPct?: number;
	maxConcurrentPositions?: number;
	cashTargetPct: number;
	isTradingLocked: boolean;
	label: string;
	state?: RegimeState;
	dcaPace?: "normal" | "half_pace" | "tranche_only" | "paused";
}

export interface MarketPermissions {
	coreRiskPerTradePct?: number;
	scalp: { status: ActionPermission; label: string; reason: string };
	swing: { status: ActionPermission; label: string; reason: string };
	dca: { status: ActionPermission; label: string; reason: string };
	maxExposure: string;
	riskPerTrade?: string;
	mandate?: SizingMandateDetails;
}

export interface PermissionsMatrixData {
	ihsg: MarketPermissions;
	crypto: MarketPermissions;
	altcoins: MarketPermissions;
	ihsgSectorGates: string[];
	globalStressActive: boolean;
	correlationWarning?: string | null;
	correlation30d?: {
		ihsgBtc: number | null;
		btcSpx: number | null;
	};
	safeBucket?: {
		targetPct: number;
		postureLabel: string;
		netCarryPct?: number | null;
		carrySource?: string | null;
	};
	summaryNotes: string[];
}

export interface CompassAlert {
	id: string;
	title: string;
	message: string;
	type: "danger" | "warning" | "positive";
	asOf?: string;
}

export interface CompassOutput {
	modelVersion?: string;
	calendarVersion?: string;
	calendarNote?: string;
	evaluatedAt?: string;
	dailyBrief?: {
		global: string;
		ihsg: string;
		crypto: string;
	};
	regimes: {
		global: MarketRegimeScore;
		ihsg: MarketRegimeScore;
		crypto: MarketRegimeScore;
	};
	permissions: PermissionsMatrixData;
	playbooks: {
		ihsg: import("./data/playbooks").MarketPlaybookScript;
		crypto: import("./data/playbooks").MarketPlaybookScript;
	};
	alerts: CompassAlert[];
	activeSeasonality: import("./data/seasonality").SeasonalityWindow[];
	upcomingEvents: import("./data/events").MacroCalendarEvent[];
	criticalPreAlerts?: import("./data/events").CriticalPreAlert[];
	activeSignals?: TrackedInvestmentSignal[];
	halvingCycle: {
		monthsElapsed: number;
		phase: string;
		description: string;
	};
}
