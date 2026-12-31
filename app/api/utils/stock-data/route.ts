import { z } from "zod";
import { type NextRequest, NextResponse } from "next/server";
import {
	CACHE_KEYS,
	getStockDataSnapshot,
	getTickerHistoryRingBuffer,
	redis,
} from "@/lib/core/redis";
import { FALLBACK_IDX_STOCKS } from "@/features/utils/stock-tools/stock-explorer/data/fallbackData";
import type {
	DevelopingCandidate,
	SwingCompassCondition,
	SwingReplaySummary,
	SwingScanResponse,
} from "@/features/utils/stock-tools/stock-explorer/utils/idx-research";
import {
	summarizeOpeningReplay,
	SWING_REPLAY_SESSIONS,
} from "@/features/utils/stock-tools/stock-explorer/utils/swing-replay";
import { swingTradability } from "@/features/utils/stock-tools/stock-explorer/utils/swing-scanner";
import { getCachedInvestmentCompass } from "@/features/investment/actions";
import { getIdxPosture } from "@/features/investment/lib/idx-posture";
import type { InvestmentCompassData } from "@/features/investment/types";
import {
	idxEvidence,
	latestCompletedIdxSession,
	nextIdxSession,
	sessionDate,
} from "@/services/market-data/provenance";
import { syncIdxStockSummary } from "@/services/market-data/idx-flows";
import {
	readIdxOutcomes,
	readIdxResearch,
} from "@/services/market-data/idx-research-store";

export const dynamic = "force-dynamic";

const FETCH_ATTEMPT_KEY = "idx:last-fetch-attempt";

// Schema for validating query parameters
const stockDataQuerySchema = z
	.object({
		limit: z.coerce.number().int().min(1).max(1000).optional(),
		offset: z.coerce.number().int().min(0).default(0),
	})
	.partial();

function buildCompassCondition(
	posture: NonNullable<ReturnType<typeof getIdxPosture>>,
	isCurrentSession: boolean,
): SwingCompassCondition {
	const stateLabels: Record<string, string> = {
		risk_on: "Risk-On",
		selective: "Selective",
		defensive: "Defensive",
		stress: "Stress",
		insufficient: "Insufficient Data",
	};
	const label = stateLabels[posture.effectiveState] ?? posture.effectiveState;
	const swingReason = posture.permissions?.swing?.reason;
	const prefix = isCurrentSession
		? `${label} (${posture.score}/100)`
		: `${label} (${posture.score}/100, latest Compass snapshot)`;
	const message = posture.isTradingLocked
		? `${prefix}: ${posture.headline}. ${swingReason ?? "Compass advises pausing new swing entries (0% tactical risk)."}`
		: `${prefix}: ${posture.headline}. Risk max ${posture.riskPerTradePct}% per setup, ${posture.maxExposurePct}% tactical cap.`;
	return {
		state: posture.effectiveState,
		score: posture.score,
		headline: posture.headline,
		riskPerTradePct: posture.riskPerTradePct,
		maxExposurePct: posture.maxExposurePct,
		maxConcurrentPositions: posture.maxConcurrentPositions,
		isTradingLocked: posture.isTradingLocked,
		message,
	};
}

async function readSwingScan(): Promise<SwingScanResponse> {
	const research = await readIdxResearch().catch(() => null);
	const closeSession = research?.session ?? null;
	const now = new Date().toISOString();
	if (!closeSession || closeSession !== latestCompletedIdxSession(now)) {
		return {
			closeSession,
			openingSession: null,
			candidates: [],
			reason: "Waiting for the latest verified IDX close.",
		};
	}

	const openingSession = nextIdxSession(closeSession);
	const [datedCompass, outcomes] = await Promise.all([
		redis
			.get<InvestmentCompassData>(CACHE_KEYS.COMPASS_SNAPSHOT(closeSession))
			.catch(() => null),
		typeof readIdxOutcomes === "function"
			? readIdxOutcomes().catch(() => [])
			: Promise.resolve([]),
	]);
	const compass =
		datedCompass ?? (await getCachedInvestmentCompass().catch(() => null));
	const posture = compass ? getIdxPosture(compass) : null;
	const scan = research?.swingScan;
	let reason: string | null = null;
	if (
		!scan ||
		!Object.values(research?.results ?? {}).some(
			({ criteria }) => criteria.history === "pass",
		)
	) {
		reason = "Waiting for verified breakout research.";
	} else if (!scan.candidates.length && scan.missingEvidence > 0) {
		reason =
			"Waiting for verified turnover or trading status for confirmed breakouts.";
	}
	const isCurrentCompass =
		Boolean(posture) && sessionDate(posture?.session) === closeSession;
	const compassCondition: SwingCompassCondition = posture
		? buildCompassCondition(posture, isCurrentCompass)
		: {
				state: "pending",
				score: 0,
				headline: "Compass sync pending",
				riskPerTradePct: 0,
				maxExposurePct: 0,
				isTradingLocked: true,
				message:
					"IHSG regime snapshot for this close is not yet synced. Review Market Compass before sizing new swing entries.",
			};
	let developing: DevelopingCandidate[] = [];
	if (!reason) {
		if (scan?.developing) {
			developing = scan.developing;
		} else {
			const rawDeveloping = Object.values(research?.results ?? {}).filter(
				(item) =>
					item.state === "developing" &&
					item.trendLeader &&
					item.close != null &&
					item.pivot != null &&
					item.stop != null &&
					item.close >= 100 &&
					((item.pivot - item.close) / item.close) * 100 <= 6,
			);
			const stockSnapshot =
				rawDeveloping.length > 0
					? await Promise.resolve()
							.then(getStockDataSnapshot)
							.catch(() => null)
					: null;
			const stockBySymbol = new Map(
				(stockSnapshot?.data ?? []).map((row) => [row.StockCode, row]),
			);
			developing = rawDeveloping
				.filter((item) => {
					const liveRow = stockBySymbol.get(item.symbol);
					if (stockBySymbol.size > 0 && liveRow) {
						if (swingTradability(liveRow) === "blocked") return false;
						if (liveRow.Value < 5_000_000_000) return false;
					}
					return true;
				})
				.map((item) => ({
					symbol: item.symbol,
					sector: item.sector,
					close: item.close!,
					pivot: item.pivot!,
					stop: item.stop!,
					percentile: item.percentile ?? null,
					volumeDryUp: item.volumeDryUp ?? null,
					distanceToPivotPct: Number(
						(((item.pivot! - item.close!) / item.close!) * 100).toFixed(2),
					),
					foreignNet5d: item.foreignNet5d ?? null,
				}))
				.sort(
					(a, b) =>
						(b.percentile ?? 0) - (a.percentile ?? 0) ||
						(a.volumeDryUp ?? 9) - (b.volumeDryUp ?? 9),
				)
				.slice(0, 5);
		}
	}
	const shortlistReplays = outcomes.flatMap((o) =>
		o.openingReplay?.shortlist ? [o.openingReplay.shortlist] : [],
	);
	const ihsgPoints = compass?.markets?.history?.ihsg?.points ?? [];
	const ihsgByDate = new Map(
		ihsgPoints.map((pt) => [
			new Date(pt.t * 1000).toISOString().slice(0, 10),
			pt.c,
		]),
	);
	const matchedReturns = shortlistReplays.flatMap((r) => {
		if (r.state !== "filled" || !r.entrySession) return [];
		const start = ihsgByDate.get(r.entrySession);
		const end = ihsgByDate.get(r.date);
		if (start != null && end != null && start > 0 && Number.isFinite(end)) {
			return [((end - start) / start) * 100];
		}
		return [];
	});
	const benchmarkReturnPct = matchedReturns.length
		? Number(
				(
					matchedReturns.reduce((sum, x) => sum + x, 0) / matchedReturns.length
				).toFixed(2),
			)
		: ihsgPoints.length > SWING_REPLAY_SESSIONS &&
				ihsgPoints[ihsgPoints.length - 1 - SWING_REPLAY_SESSIONS]!.c > 0 &&
				Number.isFinite(ihsgPoints.at(-1)!.c)
			? Number(
					(
						((ihsgPoints.at(-1)!.c -
							ihsgPoints[ihsgPoints.length - 1 - SWING_REPLAY_SESSIONS]!.c) /
							ihsgPoints[ihsgPoints.length - 1 - SWING_REPLAY_SESSIONS]!.c) *
						100
					).toFixed(2),
				)
			: null;
	const baseReplay = shortlistReplays.length
		? summarizeOpeningReplay(shortlistReplays)
		: null;
	const replaySummary: SwingReplaySummary | null = baseReplay
		? {
				...baseReplay,
				benchmarkReturnPct,
				throttleApplied:
					baseReplay.evaluated >= 15 &&
					baseReplay.winRate != null &&
					baseReplay.winRate < 0.45 &&
					(baseReplay.expectancyR ?? 0) <= 0,
			}
		: null;
	return {
		closeSession,
		openingSession,
		candidates: reason ? [] : (scan?.candidates ?? []),
		pullbacks: reason ? [] : (scan?.pullbacks ?? []),
		reason,
		compassCondition,
		breadth: research?.breadth
			? {
					above50: research.breadth.above50,
					covered50: research.breadth.covered50,
					total: research.breadth.total,
					fastBreadth8Pct: research.breadth.fastBreadth8Pct ?? null,
					slowBreadth200Pct: research.breadth.slowBreadth200Pct ?? null,
					inPinkZone: research.breadth.inPinkZone ?? false,
					breadthDivergence20dPp:
						research.breadth.breadthDivergence20dPp ?? null,
					cyclicalVsDefensivePp: research.breadth.cyclicalVsDefensivePp ?? null,
				}
			: null,
		replaySummary,
		developing,
	};
}

export async function GET(request: NextRequest) {
	try {
		// Validate query parameters
		const url = new URL(request.url);
		if (url.searchParams.get("view") === "swing") {
			return NextResponse.json(await readSwingScan(), {
				headers: { "Cache-Control": "no-store" },
			});
		}
		const queryParams = {
			limit: url.searchParams.get("limit") || undefined,
			offset: url.searchParams.get("offset") || undefined,
		};
		const parsedQuery = stockDataQuerySchema.safeParse(queryParams);

		if (!parsedQuery.success) {
			return NextResponse.json(
				{
					error: "Invalid query parameters",
					details: parsedQuery.error.format(),
				},
				{ status: 400 },
			);
		}

		// 1. Check query for force refresh
		const forceRefresh = url.searchParams.get("refresh") === "true";

		let snapshot = await getStockDataSnapshot();
		const startedAt = new Date().toISOString();
		const cooldown = await redis.get(FETCH_ATTEMPT_KEY).catch(() => true);
		if (
			(forceRefresh ||
				!snapshot?.data.length ||
				idxEvidence(
					sessionDate(snapshot.data[0]?.Date),
					startedAt,
					snapshot.origin,
				).status !== "current") &&
			!cooldown
		) {
			const claimed = await redis
				.set(FETCH_ATTEMPT_KEY, "syncing", { nx: true, ex: 900 })
				.catch(() => null);
			if (claimed) {
				const update = await syncIdxStockSummary(true);
				if (update.success) snapshot = await getStockDataSnapshot();
			}
		}
		const data = snapshot?.data.length ? snapshot.data : FALLBACK_IDX_STOCKS;
		const source = data === FALLBACK_IDX_STOCKS ? "fallback_static" : "redis";
		const [tickerHistory10d, compass, research] = await Promise.all([
			source === "redis" ? getTickerHistoryRingBuffer() : null,
			getCachedInvestmentCompass().catch(() => null),
			readIdxResearch().catch(() => null),
		]);
		const now = new Date().toISOString();
		const observedSession = sessionDate(data[0]?.Date);
		const stockEvidence = idxEvidence(
			observedSession,
			now,
			source === "fallback_static" ? "static" : (snapshot?.origin ?? "unknown"),
			compass?.markets.ihsgFlows?.asOf,
			snapshot?.retrievedAt,
		);
		if (
			source === "redis" &&
			snapshot?.origin === "unknown" &&
			stockEvidence.status === "current"
		)
			stockEvidence.status = "invalid";
		const compassBridge = compass ? getIdxPosture(compass) : null;
		if (compassBridge) compassBridge.stockEvidence = stockEvidence;
		const researchIsCurrent =
			stockEvidence.status === "current" &&
			research?.session === observedSession;

		// Apply pagination if requested explicitly
		const { limit, offset } = parsedQuery.data;
		const offsetNum = offset || 0;
		const paginatedData = limit
			? data.slice(offsetNum, offsetNum + limit)
			: data;

		return NextResponse.json({
			data: paginatedData,
			total: data.length,
			limit: limit || data.length,
			offset: offsetNum,
			source,
			tickerHistory10d,
			compassBridge,
			research: research
				? {
						session: research.session,
						version: research.version,
						current: researchIsCurrent,
						breadth: research.breadth,
						signals: Object.fromEntries(
							Object.entries(research.results).map(([symbol, item]) => [
								symbol,
								{
									state: item.state,
									trendLeader: item.trendLeader,
									relativeStrength: item.relativeStrength,
								},
							]),
						),
					}
				: null,
			metadata: {
				lastFetchAt: snapshot?.retrievedAt ?? null,
				stockEvidence,
				cached: true,
			},
		});
	} catch (error: any) {
		console.error("Stock Data Retrieval Error:", error);
		// Guaranteed resilience fallback: return static market data
		return NextResponse.json({
			data: FALLBACK_IDX_STOCKS,
			total: FALLBACK_IDX_STOCKS.length,
			source: "fallback_error",
			metadata: {
				lastFetchAt: null,
				stockEvidence: idxEvidence(null, new Date().toISOString(), "static"),
				cached: true,
			},
		});
	}
}
