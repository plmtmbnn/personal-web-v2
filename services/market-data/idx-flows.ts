import {
	redis,
	getStockData,
	getStockDataSnapshot,
	saveStockData,
	updateTickerHistoryRingBuffer,
} from "@/lib/core/redis";
import {
	completedIdxSession,
	idxEvidence,
	latestCompletedIdxSession,
	sessionDate,
	jakartaDate,
} from "./provenance";
import type {
	FetchPolicy,
	IdxIndexSummarySnapshot,
	RetrievedMarketData,
} from "./types";
import type { IDXStock } from "@/features/utils/stock-tools/stock-explorer/types";
import { processIdxMarketData } from "@/features/utils/stock-tools/stock-explorer/hooks/useMarketData";
import type { IhsgAlphaCandidate } from "@/features/investment/types";

type EnrichedIdxStock = IDXStock & {
	foreign_unit?: "shares" | "idr" | "zero" | "ambiguous";
	foreign_net_idr?: number | null;
	non_regular_ratio?: number;
};

export interface IhsgForeignFlowSnapshot extends RetrievedMarketData {
	netBuySell1dIdr?: number | null;
	rawNetBuySell1dIdr?: number | null;
	netBuySell5dIdr?: number | null;
	netBuySell10dIdr?: number | null;
	regularTurnoverIdr?: number | null;
	net5dPctOfTurnover?: number | null;
	ambiguousRowCount?: number;
	streakDays?: number | null;
	asOf?: string;
	advancers?: number;
	decliners?: number;
	unchanged?: number;
	liquidAdvancersPct?: number;
	crossingDistortionNote?: string | null;
	topAlphaPicks?: IhsgAlphaCandidate[];
}

export const PEOEL_STOCK_SUMMARY_URL =
	process.env.PEOEL_SCREENER_SUMMARY_URL ||
	"https://peoel-screener-py.vercel.app/api/v1/stock-summary";

export const PEOEL_INDEX_SUMMARY_URL =
	process.env.PEOEL_SCREENER_INDEX_SUMMARY_URL ||
	PEOEL_STOCK_SUMMARY_URL.replace(
		/\/stock-summary(\?.*)?$/,
		"/idx/index-summary",
	);

const INDEX_SUMMARY_CACHE_KEY = "idx:index-summary:latest:v1";

const FLOW_HISTORY_KEY = "idx:flow:history";
const COMPLETED_SUMMARY_KEY = "idx:stock-summary:completed:v4";
let pendingSync: Promise<{
	success: boolean;
	count: number;
	error?: string;
}> | null = null;

/**
 * Synchronizes IDX stock summary from peoel-screener-py, caching to Redis
 * and updating the 10-trading-day ring buffer.
 */
export async function syncIdxStockSummary(force = false): Promise<{
	success: boolean;
	count: number;
	error?: string;
}> {
	if (pendingSync) return pendingSync;
	pendingSync = syncSummary(force);
	try {
		return await pendingSync;
	} finally {
		pendingSync = null;
	}
}

async function syncSummary(
	force: boolean,
): Promise<{ success: boolean; count: number; error?: string }> {
	try {
		if (!force) {
			const existing = await getStockData();
			if (existing && existing.length > 0) {
				return { success: true, count: existing.length };
			}
		}

		const res = await fetch(PEOEL_STOCK_SUMMARY_URL, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(15000),
		});

		if (!res.ok) {
			return {
				success: false,
				count: 0,
				error: `peoel-screener-py HTTP ${res.status}`,
			};
		}

		const body = (await res.json()) as { data?: IDXStock[] } | null;
		if (body && Array.isArray(body.data) && body.data.length > 0) {
			const now = new Date().toISOString();
			const date = sessionDate(body.data[0]?.Date);
			if (
				!date ||
				date > jakartaDate(now) ||
				!body.data.every(
					(stock: IDXStock) =>
						sessionDate(stock.Date) === date &&
						[
							stock.Close,
							stock.ForeignBuy,
							stock.ForeignSell,
							stock.Volume,
							stock.Value,
						].every(Number.isFinite),
				)
			) {
				return {
					success: false,
					count: 0,
					error: "Invalid stock summary session or numeric fields",
				};
			}
			const [saved] = await Promise.allSettled([
				saveStockData(body.data, 43200, "live"),
				updateTickerHistoryRingBuffer(body.data),
			]);
			if (saved.status === "rejected" || !saved.value)
				return { success: false, count: 0, error: "Stock cache save failed" };
			if (completedIdxSession(date, now)) {
				const previous = await redis.get<{ data: IDXStock[] }>(
					COMPLETED_SUMMARY_KEY,
				);
				if (!previous || (sessionDate(previous.data?.[0]?.Date) ?? "") <= date)
					await redis.set(COMPLETED_SUMMARY_KEY, {
						data: body.data,
						origin: "cache",
						retrievedAt: now,
					});
			}
			return { success: true, count: body.data.length };
		}

		return { success: false, count: 0, error: "Empty or invalid stock data" };
	} catch (e: any) {
		console.warn(
			"peoel-screener-py fetch failed in idx-flows:",
			e?.message || e,
		);
		return { success: false, count: 0, error: e?.message || String(e) };
	}
}

/** Calculates net foreign flow (IDR) preferring backend unit metadata with a two-bound fallback. */
export function resolveStockForeignNetIdr(stock: EnrichedIdxStock): {
	netIdr: number | null;
	unit: "shares" | "idr" | "zero" | "ambiguous";
} {
	if (stock.foreign_unit === "zero") return { netIdr: 0, unit: "zero" };
	if (
		(stock.foreign_unit === "shares" || stock.foreign_unit === "idr") &&
		typeof stock.foreign_net_idr === "number" &&
		Number.isFinite(stock.foreign_net_idr)
	) {
		return { netIdr: stock.foreign_net_idr, unit: stock.foreign_unit };
	}
	if (stock.foreign_unit === "ambiguous") {
		return { netIdr: null, unit: "ambiguous" };
	}

	const fb = Number.isFinite(stock.ForeignBuy) ? stock.ForeignBuy : 0;
	const fs = Number.isFinite(stock.ForeignSell) ? stock.ForeignSell : 0;
	const vol = Number.isFinite(stock.Volume) ? stock.Volume : 0;
	const val = Number.isFinite(stock.Value) ? stock.Value : 0;
	const gross = Math.abs(fb) + Math.abs(fs);
	if (gross === 0) return { netIdr: 0, unit: "zero" };

	if (vol > 0 && gross <= vol * 1.02) {
		let vwap = val > 0 ? val / vol : stock.Close || stock.Previous || 0;
		const low = Number(stock.Low ?? 0);
		const high = Number(stock.High ?? 0);
		if (low > 0 && high >= low) vwap = Math.max(low, Math.min(high, vwap));
		return vwap > 0
			? { netIdr: (fb - fs) * vwap, unit: "shares" }
			: { netIdr: null, unit: "ambiguous" };
	}
	if (val > 0 && gross <= val * 1.05) {
		return { netIdr: fb - fs, unit: "idr" };
	}
	return { netIdr: null, unit: "ambiguous" };
}

export function calculateNetFlow(stocks: EnrichedIdxStock[]): number {
	let totalNet = 0;
	for (const stock of stocks) {
		const { netIdr } = resolveStockForeignNetIdr(stock);
		if (netIdr != null) totalNet += netIdr;
	}
	return totalNet;
}

export async function fetchIdxIndexSummary(
	forceRefresh = false,
): Promise<IdxIndexSummarySnapshot | null> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<IdxIndexSummarySnapshot | string>(
				INDEX_SUMMARY_CACHE_KEY,
			);
			if (cached) {
				const parsed = (
					typeof cached === "string" ? JSON.parse(cached) : cached
				) as IdxIndexSummarySnapshot;
				if (parsed?.session) return { ...parsed, origin: "cache" };
			}
		} catch {
			// Fall through to live fetch
		}
	}

	try {
		const res = await fetch(PEOEL_INDEX_SUMMARY_URL, {
			headers: { Accept: "application/json" },
			signal: AbortSignal.timeout(6000),
		});
		if (!res.ok) return null;
		const body = (await res.json()) as {
			by_code?: Record<
				string,
				{
					Date?: string;
					Volume?: number | null;
					Value?: number | null;
					PerCent?: number | null;
				}
			>;
		} | null;
		const byCode = body?.by_code;
		if (!byCode || typeof byCode !== "object") return null;
		const composite = byCode.COMPOSITE;
		if (!composite) return null;
		const now = new Date().toISOString();
		const session =
			sessionDate(composite.Date) ?? latestCompletedIdxSession(now);
		const sectors: Record<string, number> = {};
		for (const [code, row] of Object.entries(byCode)) {
			if (
				code.startsWith("IDX") &&
				code !== "IDX80" &&
				typeof row?.PerCent === "number" &&
				Number.isFinite(row.PerCent)
			) {
				sectors[code] = Number(row.PerCent.toFixed(2));
			}
		}
		const snapshot: IdxIndexSummarySnapshot = {
			session,
			compositeVolume:
				typeof composite.Volume === "number" &&
				Number.isFinite(composite.Volume)
					? composite.Volume
					: null,
			compositeValueIdr:
				typeof composite.Value === "number" && Number.isFinite(composite.Value)
					? composite.Value
					: null,
			lq45ChangePct:
				typeof byCode.LQ45?.PerCent === "number" &&
				Number.isFinite(byCode.LQ45.PerCent)
					? Number(byCode.LQ45.PerCent.toFixed(2))
					: null,
			idx80ChangePct:
				typeof byCode.IDX80?.PerCent === "number" &&
				Number.isFinite(byCode.IDX80.PerCent)
					? Number(byCode.IDX80.PerCent.toFixed(2))
					: null,
			sectors: Object.keys(sectors).length > 0 ? sectors : undefined,
			origin: "live",
			retrievedAt: now,
		};
		try {
			await redis.set(INDEX_SUMMARY_CACHE_KEY, JSON.stringify(snapshot), {
				ex: 900,
			});
		} catch {
			// Non-fatal
		}
		return snapshot;
	} catch {
		return null;
	}
}

/**
 * Calculates streak days. Positive = inflow streak, Negative = outflow streak.
 */
export function calculateStreak(history: number[]): number {
	if (history.length === 0) return 0;
	let streak = 0;
	const isPositive = history[0] > 0;

	for (const flow of history) {
		if (isPositive && flow > 0) {
			streak++;
		} else if (!isPositive && flow < 0) {
			streak--;
		} else {
			break;
		}
	}
	return streak;
}

/**
 * Fetches current IHSG foreign flow and builds a historical streak using Redis.
 */
export async function fetchIhsgForeignFlow(
	_policy: FetchPolicy,
): Promise<IhsgForeignFlowSnapshot | null> {
	try {
		// 1. Get today's market summary, syncing from peoel-screener-py if empty or fresh requested
		let snapshot = await getStockDataSnapshot();
		const now = new Date().toISOString();
		const expected = latestCompletedIdxSession(now);
		if (
			!snapshot ||
			_policy.fresh ||
			(sessionDate(snapshot.data[0]?.Date) ?? "") < expected
		) {
			await syncIdxStockSummary(true);
			snapshot = await getStockDataSnapshot();
		}
		if (!completedIdxSession(snapshot?.data[0]?.Date, now)) {
			const completed = await redis.get<{
				data: IDXStock[];
				retrievedAt: string;
			}>(COMPLETED_SUMMARY_KEY);
			if (completed) snapshot = { ...completed, origin: "backup" };
		}
		const sessionDateStr = completedIdxSession(snapshot?.data[0]?.Date, now);
		if (!sessionDateStr || !snapshot || snapshot.origin === "unknown")
			return null;
		const stocksData = snapshot.data.filter(
			(s) =>
				completedIdxSession(s.Date, now) === sessionDateStr &&
				Number.isFinite(s.Close) &&
				Number.isFinite(s.ForeignBuy) &&
				Number.isFinite(s.ForeignSell),
		);
		if (!stocksData.length) return null;
		let rawTodayNetIdr = 0;
		let grossMarketFlowIdr = 0;
		let regularTurnoverIdr = 0;
		let ambiguousRowCount = 0;
		let maxAbsStock = 0;
		let maxSignedStock = 0;
		let topTicker = "";
		let topChangePct = 0;
		let topNonRegRatio = 0;

		for (const raw of stocksData as EnrichedIdxStock[]) {
			regularTurnoverIdr +=
				Number.isFinite(raw.Value) && raw.Value > 0 ? raw.Value : 0;
			const resolved = resolveStockForeignNetIdr(raw);
			if (resolved.unit === "ambiguous" || resolved.netIdr == null) {
				ambiguousRowCount++;
				continue;
			}
			const sNet = resolved.netIdr;
			rawTodayNetIdr += sNet;
			grossMarketFlowIdr += Math.abs(sNet);
			if (Math.abs(sNet) > maxAbsStock) {
				maxAbsStock = Math.abs(sNet);
				maxSignedStock = sNet;
				topTicker = raw.StockCode;
				topChangePct =
					raw.Previous > 0
						? ((raw.Close - raw.Previous) / raw.Previous) * 100
						: 0;
				topNonRegRatio = Number(raw.non_regular_ratio ?? 0);
			}
		}

		let todayNetIdr = rawTodayNetIdr;
		let crossingDistortionNote: string | null = null;
		const grossShare =
			grossMarketFlowIdr > 0 ? maxAbsStock / grossMarketFlowIdr : 0;
		const netShare =
			Math.abs(rawTodayNetIdr) > 0 ? maxAbsStock / Math.abs(rawTodayNetIdr) : 0;
		const isCrossingDistorted =
			Math.abs(rawTodayNetIdr) >= 100_000_000_000 &&
			(topNonRegRatio >= 0.35 ||
				grossShare >= 0.6 ||
				(netShare >= 0.5 && Math.abs(topChangePct) <= 0.5));
		if (isCrossingDistorted) {
			todayNetIdr = rawTodayNetIdr - maxSignedStock;
			crossingDistortionNote = `Crossing excluded from 5D flow: ${topTicker} drove ${Math.round(Math.max(netShare, grossShare) * 100)}% of flow on a ${topChangePct >= 0 ? "+" : ""}${topChangePct.toFixed(2)}% move.`;
		}

		// 2. Fetch history from Redis
		let historyMap: Record<string, number> = {};
		try {
			const cachedHistory =
				await redis.get<Record<string, number>>(FLOW_HISTORY_KEY);
			if (cachedHistory) {
				historyMap =
					typeof cachedHistory === "string"
						? JSON.parse(cachedHistory)
						: cachedHistory;
			}
		} catch (e) {
			console.warn("Failed to read flow history from Redis", e);
		}

		// Prune any legacy weekend entries to preserve true trading day streak
		for (const d of Object.keys(historyMap)) {
			const dayOfWeek = new Date(`${d}T12:00:00Z`).getUTCDay();
			if (
				dayOfWeek === 0 ||
				dayOfWeek === 6 ||
				!completedIdxSession(d, now) ||
				d > sessionDateStr ||
				!Number.isFinite(historyMap[d])
			) {
				delete historyMap[d];
			}
		}

		// 3. Update history on valid trading day session
		if (!(sessionDateStr in historyMap)) {
			historyMap[sessionDateStr] = todayNetIdr;

			// Keep only last 10 trading days to prevent unbound growth
			const sortedDates = Object.keys(historyMap).sort((a, b) =>
				a > b ? -1 : 1,
			);
			if (sortedDates.length > 10) {
				const prunedMap: Record<string, number> = {};
				for (let i = 0; i < 10; i++) {
					prunedMap[sortedDates[i]] = historyMap[sortedDates[i]];
				}
				historyMap = prunedMap;
			}

			// Save updated history
			await redis.set(FLOW_HISTORY_KEY, JSON.stringify(historyMap));
		}

		// 4. Calculate metrics from trading day history
		const sortedDates = Object.keys(historyMap).sort((a, b) =>
			a > b ? -1 : 1,
		);
		const recentFlows = sortedDates.slice(0, 5).map((date) => historyMap[date]);
		const tenDayFlows = sortedDates
			.slice(0, 10)
			.map((date) => historyMap[date]);
		const streakDays = calculateStreak(
			sortedDates.map((date) => historyMap[date]),
		);
		const netBuySell5dIdr = recentFlows.reduce((sum, val) => sum + val, 0);
		const netBuySell10dIdr =
			tenDayFlows.length > 0
				? tenDayFlows.reduce((sum, val) => sum + val, 0)
				: null;
		const effectiveDateStr =
			sortedDates.length > 0 ? sortedDates[0] : sessionDateStr;
		const effective1dNet =
			sortedDates.length > 0 ? historyMap[sortedDates[0]] : todayNetIdr;

		// 5. Extract live breadth & institutional alpha shortlist from stocksData
		let advancers = 0;
		let decliners = 0;
		let unchanged = 0;
		let liquidAdvancersPct: number | undefined;
		let topAlphaPicks: IhsgAlphaCandidate[] = [];

		try {
			const { processed, marketHealth } = processIdxMarketData(stocksData, {
				price: 25,
				volume: 25,
				foreign: 25,
				liquidity: 15,
				volatility: 10,
			});
			advancers = marketHealth.advancers;
			decliners = marketHealth.decliners;
			unchanged = marketHealth.unchanged;

			const liquidStocks = processed.filter(
				(s) => (s.Value || 0) >= 1_000_000_000,
			);
			if (liquidStocks.length > 0) {
				const liqUp = liquidStocks.filter((s) => s.Change > 0).length;
				liquidAdvancersPct = Math.round((liqUp / liquidStocks.length) * 100);
			}

			// Select top institutional liquid setups (Turnover >= Rp 5B, safe from ARB)
			const candidates = processed
				.filter(
					(s) =>
						(s.Value || 0) >= 5_000_000_000 &&
						s.ARARisk !== "ARB" &&
						s.ARARisk !== "Near ARB" &&
						s.CompositeScore >= 55 &&
						s.TradePlan?.netRiskRewardRatio != null,
				)
				.sort(
					(a, b) =>
						b.CompositeScore * 10 +
						(b.ForeignParticipationPct || 0) -
						(a.CompositeScore * 10 + (a.ForeignParticipationPct || 0)),
				)
				.slice(0, 8);

			topAlphaPicks = candidates.map((s) => {
				const plan = s.TradePlan;
				const entryZone =
					plan && plan.entryLow !== plan.entryHigh
						? `Rp ${plan.entryLow.toLocaleString("id-ID")} - ${plan.entryHigh.toLocaleString("id-ID")}`
						: `Rp ${(s.Close || 0).toLocaleString("id-ID")}`;

				return {
					code: s.StockCode,
					name: s.StockName,
					sector: s.Sector,
					close: s.Close,
					changePct: Number(s.ChangePct.toFixed(2)),
					valueIdr: s.Value,
					foreignNetIdr: s.ForeignNet,
					foreignParticipationPct: s.ForeignParticipationPct || 0,
					compositeScore: s.CompositeScore,
					opportunity: s.Opportunity,
					setupBucket: plan?.setupBucket || "swing",
					entryZone,
					stopLoss: plan?.stopLoss || Math.round(s.Close * 0.96),
					target1: plan?.target1 || Math.round(s.Close * 1.06),
					rrr: plan?.netRiskRewardRatio ?? 0,
				};
			});
		} catch (e) {
			console.warn("Failed to compute IDX alpha shortlist in idx-flows:", e);
		}

		const net5dPctOfTurnover =
			regularTurnoverIdr > 0 && recentFlows.length > 0
				? Number(
						(
							(netBuySell5dIdr / (regularTurnoverIdr * recentFlows.length)) *
							100
						).toFixed(2),
					)
				: null;

		return {
			netBuySell1dIdr: effective1dNet,
			rawNetBuySell1dIdr: rawTodayNetIdr,
			netBuySell5dIdr,
			netBuySell10dIdr,
			regularTurnoverIdr: regularTurnoverIdr > 0 ? regularTurnoverIdr : null,
			net5dPctOfTurnover,
			ambiguousRowCount,
			streakDays,
			asOf: effectiveDateStr,
			advancers,
			decliners,
			unchanged,
			liquidAdvancersPct,
			crossingDistortionNote,
			topAlphaPicks:
				idxEvidence(sessionDateStr, now, snapshot.origin).status === "current"
					? topAlphaPicks
					: [],
			origin: snapshot.origin,
			retrievedAt: snapshot.retrievedAt ?? undefined,
		};
	} catch (error) {
		console.warn("IHSG Foreign Flow fetch failed:", error);
		return null;
	}
}
