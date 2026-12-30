import { redis } from "@/lib/core/redis";
import { BROWSER_USER_AGENT } from "./http";
import type { PolymarketFedSnapshot } from "./types";

const POLYMARKET_CACHE_KEY = "compass:macro:polymarket-fed:v1";
const POLYMARKET_EVENTS_URL =
	"https://gamma-api.polymarket.com/events?tag_slug=fed-rates&active=true&closed=false&limit=10";

interface PolymarketMarket {
	question?: string;
	groupItemTitle?: string;
	outcomes?: string | string[];
	outcomePrices?: string | string[];
	volume?: string | number;
	volumeNum?: number;
	active?: boolean;
	closed?: boolean;
}

interface PolymarketEvent {
	title?: string;
	slug?: string;
	endDate?: string;
	volume?: number;
	markets?: PolymarketMarket[];
}

function parseJsonArray(raw: string | string[] | undefined): string[] {
	if (Array.isArray(raw)) return raw.map(String);
	if (typeof raw !== "string") return [];
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed.map(String) : [];
	} catch {
		return [];
	}
}

export function parsePolymarketFedEvents(
	events: unknown,
	nowIso = new Date().toISOString(),
): PolymarketFedSnapshot | null {
	if (!Array.isArray(events)) return null;
	const nowMs = Date.parse(nowIso);

	const candidates = (events as PolymarketEvent[])
		.filter((ev) => {
			const endMs = ev.endDate ? Date.parse(ev.endDate) : NaN;
			return (
				typeof ev.title === "string" &&
				/fed|fomc|interest rate/i.test(ev.title) &&
				Number(ev.volume ?? 0) > 50_000 &&
				Array.isArray(ev.markets) &&
				ev.markets.length > 0 &&
				(!Number.isFinite(endMs) || endMs >= nowMs - 86_400_000)
			);
		})
		.sort((a, b) => {
			const ta = a.endDate ? Date.parse(a.endDate) : Infinity;
			const tb = b.endDate ? Date.parse(b.endDate) : Infinity;
			return ta - tb;
		});

	for (const ev of candidates) {
		let cut = 0;
		let hold = 0;
		let hike = 0;
		let matched = 0;

		for (const market of ev.markets ?? []) {
			if (market.closed) continue;
			const label = `${market.groupItemTitle ?? ""} ${market.question ?? ""}`;
			const outcomes = parseJsonArray(market.outcomes);
			const prices = parseJsonArray(market.outcomePrices).map(Number);
			const yesIdx = outcomes.findIndex((o) => /^yes$/i.test(o.trim()));
			const yesPrice = yesIdx >= 0 ? prices[yesIdx] : prices[0];
			if (!Number.isFinite(yesPrice) || yesPrice < 0 || yesPrice > 1) continue;

			const pct = yesPrice * 100;
			if (/no change|hold|pause|unchanged/i.test(label)) {
				hold += pct;
				matched++;
			} else if (/decrease|cut|lower|bps\s+decrease/i.test(label)) {
				cut += pct;
				matched++;
			} else if (/increase|hike|raise|bps\s+increase/i.test(label)) {
				hike += pct;
				matched++;
			}
		}

		const total = cut + hold + hike;
		if (matched < 2 || total < 95 || total > 105) continue;

		const norm = (val: number) => Number(((val / total) * 100).toFixed(1));
		const cutProbPct = norm(cut);
		const holdProbPct = norm(hold);
		const hikeProbPct = Number(
			Math.max(0, 100 - cutProbPct - holdProbPct).toFixed(1),
		);

		return {
			meetingLabel: ev.title!.trim(),
			cutProbPct,
			holdProbPct,
			hikeProbPct,
			volumeUsd: Math.round(Number(ev.volume ?? 0)),
			marketUrl: ev.slug
				? `https://polymarket.com/event/${encodeURIComponent(ev.slug)}`
				: "https://polymarket.com/economy",
			asOf: nowIso,
			retrievedAt: nowIso,
			origin: "live",
		};
	}

	return null;
}

export async function fetchPolymarketFedExpectations(
	forceRefresh = false,
): Promise<PolymarketFedSnapshot | null> {
	if (!forceRefresh) {
		try {
			const cached = await redis.get<PolymarketFedSnapshot | string>(
				POLYMARKET_CACHE_KEY,
			);
			if (cached) {
				const parsed = (
					typeof cached === "string" ? JSON.parse(cached) : cached
				) as PolymarketFedSnapshot;
				if (parsed && typeof parsed.cutProbPct === "number") {
					return { ...parsed, origin: "cache" };
				}
			}
		} catch {
			// Fall through to live fetch
		}
	}

	try {
		const res = await fetch(POLYMARKET_EVENTS_URL, {
			headers: {
				Accept: "application/json",
				"User-Agent": BROWSER_USER_AGENT,
			},
			cache: "no-store",
			signal: AbortSignal.timeout(7000),
		});
		if (!res.ok) return null;
		const parsed = parsePolymarketFedEvents(await res.json());
		if (parsed) {
			try {
				await redis.set(POLYMARKET_CACHE_KEY, JSON.stringify(parsed), {
					ex: 1800,
				});
			} catch {
				// Non-fatal
			}
		}
		return parsed;
	} catch {
		return null;
	}
}
