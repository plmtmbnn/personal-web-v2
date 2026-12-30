import type { EvidenceOrigin } from "./provenance";

/**
 * Shared market data contracts used by all provider clients.
 * Provider-agnostic so features can swap or combine sources freely.
 */

export interface RetrievedMarketData {
	retrievedAt?: string;
	origin?: EvidenceOrigin;
}

export type QuoteSource = "cnbc" | "yahoo";

export interface MarketQuote extends RetrievedMarketData {
	/** Provider symbol the quote was resolved from (e.g. ".SPX", "^JKSE"). */
	symbol: string;
	name: string;
	last: number | null;
	change: number | null;
	changePct: number | null;
	open: number | null;
	high: number | null;
	low: number | null;
	previousClose: number | null;
	high52w: number | null;
	low52w: number | null;
	currency: string | null;
	/** Provider-supplied last trade date (ISO date or raw provider string). */
	lastTime: string | null;
	marketStatus: string | null;
	source: QuoteSource;
}

export interface CryptoGlobalSnapshot extends RetrievedMarketData {
	totalMarketCapUsd: number;
	totalVolumeUsd: number;
	marketCapChange24hPct: number;
	btcDominance: number;
	ethDominance: number;
	/** Unix timestamp (seconds). */
	updatedAt: number;
}

export interface MacroObservation {
	date: string;
	value: number;
}

export interface MacroSeries extends RetrievedMarketData {
	provider?: string;
	observationPeriodEnd?: string;
	id: string;
	name: string;
	frequency: string;
	units: string;
	data: MacroObservation[];
}

export interface PricePoint {
	t: number;
	c: number;
	o?: number;
	h?: number;
	l?: number;
	v?: number;
	adjC?: number;
}

export interface CrossVenuePerpBenchmark {
	symbol: "BTC" | "ETH";
	hlFunding8hPct: number | null;
	binFunding8hPct: number | null;
	bybitFunding8hPct: number | null;
	medianFunding8hPct: number | null;
	medianFundingAprPct: number | null;
	venueSpread8hPct: number | null;
	markOracleBasisPct: number | null;
	hlOpenInterestUsd: number | null;
	venuesReporting: number;
}

export interface IdxIndexSummarySnapshot extends RetrievedMarketData {
	session: string;
	compositeVolume: number | null;
	compositeValueIdr: number | null;
	lq45ChangePct: number | null;
	idx80ChangePct: number | null;
	sectors?: Record<string, number>;
}

export interface PolymarketFedSnapshot extends RetrievedMarketData {
	meetingLabel: string;
	cutProbPct: number;
	holdProbPct: number;
	hikeProbPct: number;
	volumeUsd: number;
	marketUrl: string;
	asOf: string;
}

export interface PriceHistorySeries extends RetrievedMarketData {
	symbol: string;
	interval: string;
	points: PricePoint[];
}

export interface CryptoFlowsSnapshot extends RetrievedMarketData {
	stablecoinOrigin?: EvidenceOrigin;
	stablecoinRetrievedAt?: string;
	fundingOrigin?: EvidenceOrigin;
	fundingRetrievedAt?: string;
	stablecoinAsOf?: number;
	fundingAsOf?: number;
	fundingProvider?: string;
	totalStablecoinSupplyUsd: number | null;
	stablecoin30dChangePct: number | null;
	btcFundingRate8hPct: number | null;
	btcFundingRate7dAvg8hPct?: number | null;
	btcOpenInterestUsd: number | null;
	btcOi14dChangePct?: number | null;
	updatedAt: number;
}

/**
 * Fetch caching policy.
 * - `revalidate`: Next.js data cache lifetime in seconds (ISR-friendly).
 * - `fresh`: bypass the data cache entirely (manual refresh).
 */
export interface FetchPolicy {
	onError?: (reason: string) => void;
	revalidate?: number;
	fresh?: boolean;
	timeoutMs?: number;
}
