import type { IDXStock, IdxRemarksInfo, TurnoverTier } from "./types";

/**
 * Formats a number into a compact string (e.g., 1000 -> "1K", 1000000 -> "1M").
 * @param n - The number to format.
 * @returns The formatted string.
 */
export function fmtCompact(n: number): string {
	const abs = Math.abs(n);
	const sign = n < 0 ? "-" : "";
	if (abs < 1e3) return `${sign}${abs.toLocaleString("id-ID")}`;
	if (abs < 1e6) return `${sign}${(abs / 1e3).toFixed(1)}K`;
	if (abs < 1e9) return `${sign}${(abs / 1e6).toFixed(1)}M`;
	if (abs < 1e12) return `${sign}${(abs / 1e9).toFixed(1)}B`;
	return `${sign}${(abs / 1e12).toFixed(2)}T`;
}

/**
 * Formats a number as a percentage with a sign (e.g., 1.23 → "+1.23%", -0.5 → "-0.50%").
 * @param n - The number to format.
 * @returns The formatted percentage string.
 */
export function fmtPct(n: number): string {
	return `${(n > 0 ? "+" : "") + n.toFixed(2)}%`;
}

/**
 * Formats a share quantity into standard Indonesian Exchange (IDX) Lots (1 lot = 100 shares).
 * @param shares - Total share volume.
 * @returns Formatted lot count string (e.g. "785.0K lots").
 */
export function fmtLots(shares: number): string {
	const lots = Math.round(shares / 100);
	return `${fmtCompact(lots)} lots`;
}

/**
 * Formats monetary amounts in IDR billions/trillions with leading sign (+/-).
 * @param val - Value in IDR.
 * @param decimals - Decimal precision (default 1).
 * @returns Formatted string (e.g. "+24.5B" or "-1.2T").
 */
export function fmtIDRNet(val: number, decimals = 1): string {
	if (val === 0) return "0";
	const isNeg = val < 0;
	const absVal = Math.abs(val);
	if (absVal >= 1e12) {
		return `${isNeg ? "-" : "+"}${(absVal / 1e12).toFixed(decimals)}T`;
	}
	return `${isNeg ? "-" : "+"}${(absVal / 1e9).toFixed(decimals)}B`;
}

/**
 * Formats an unsigned nominal IDR value for turnover or transaction size.
 * @param val - Value in IDR.
 * @returns Formatted string (e.g. "45.2M", "1.52B", "12.45T").
 */
export function fmtIDRValue(val: number): string {
	if (!val || val <= 0) return "0";
	if (val >= 1e12) return `${(val / 1e12).toFixed(2)}T`;
	if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
	if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
	if (val >= 1e3) return `${(val / 1e3).toFixed(0)}K`;
	return Math.round(val).toLocaleString("id-ID");
}

/**
 * Returns the IDX price tick (Fraksi Harga) based on BEI rules.
 */
export function getIdxPriceTick(price: number): number {
	if (price < 200) return 1;
	if (price < 500) return 2;
	if (price < 2000) return 5;
	if (price < 5000) return 10;
	return 25;
}

/**
 * Rounds a price to the valid IDX price tick.
 */
export function roundToIdxTick(
	price: number,
	direction: "down" | "up" = "down",
): number {
	if (price <= 1) return 1;
	const tick = getIdxPriceTick(price);
	if (direction === "down") {
		return Math.floor(price / tick) * tick;
	}
	return Math.ceil(price / tick) * tick;
}

/**
 * Steps down exactly one valid BEI tick below the given reference price,
 * snapping off-tick float values cleanly below tick-tier boundaries.
 */
export function stepDownOneIdxTick(price: number): number {
	if (!Number.isFinite(price) || price <= 1) return 1;
	const floored = roundToIdxTick(price, "down");
	if (floored < price - 1e-6) return floored;
	const step = getIdxPriceTick(Math.max(1, floored - 1));
	return Math.max(1, Math.floor((floored - step) / step) * step);
}

const DISTRESSED_IDX_NOTATIONS = new Set(["B", "M", "E", "S", "Q"]);
const PENALIZED_IDX_NOTATIONS = new Set(["L", "A", "D", "V", "T", "Y", "N"]);

export function getIdxDistressLevel(
	info?: Pick<IdxRemarksInfo, "isWatchlistFca" | "specialNotations"> | null,
): "blocked" | "penalized" | "none" {
	if (!info) return "none";
	if (
		info.isWatchlistFca ||
		info.specialNotations.some((code) => DISTRESSED_IDX_NOTATIONS.has(code))
	) {
		return "blocked";
	}
	if (info.specialNotations.some((code) => PENALIZED_IDX_NOTATIONS.has(code))) {
		return "penalized";
	}
	return "none";
}

export const IDX_AUTO_REJECTION_RULES = {
	effectiveDate: "2026-10-20",
	decree: "SK Direksi BEI Kep-00158/BEI/10-2026",
	regularArbPct: 0.07,
	fcaLimitPct: 0.1,
} as const;

const IDX_SPECIAL_NOTATION_CODES = new Set([
	"B",
	"S",
	"E",
	"A",
	"D",
	"L",
	"M",
	"N",
	"G",
	"V",
	"T",
	"I",
	"C",
	"Q",
	"Y",
	"K",
	"X",
]);

/**
 * Parses BEI Remarks string (20-40 chars) for board type and trailing special notations.
 */
export function parseIdxRemarks(remarks?: string | null): IdxRemarksInfo {
	const clean = remarks?.trim().toUpperCase() ?? "";
	if (!/^[A-Z0-9-]{20,40}$/.test(clean)) {
		return {
			boardCode: null,
			isWatchlistFca: false,
			isAccelerationBoard: false,
			specialNotations: [],
		};
	}

	const boardCode = clean[4] === "-" ? null : clean[4];
	const tail = clean.length >= 20 ? clean.slice(18) : "";
	const specialNotations: string[] = [];
	for (const ch of tail) {
		if (
			ch !== "-" &&
			IDX_SPECIAL_NOTATION_CODES.has(ch) &&
			!specialNotations.includes(ch)
		) {
			specialNotations.push(ch);
		}
	}

	const isWatchlistFca =
		clean.endsWith("X") || boardCode === "4" || specialNotations.includes("X");
	const isAccelerationBoard = boardCode === "3";

	return {
		boardCode,
		isWatchlistFca,
		isAccelerationBoard,
		specialNotations,
	};
}

/**
 * Calculates Auto Rejection (ARA & ARB) price limits for IDX regular, watchlist FCA, and acceleration boards.
 * - Regular/Dev/New Economy (Kep-00158/BEI/10-2026):
 *   - Rp 1 - 10: +/- Rp 1 nominal
 *   - Rp 11 - 14: +35% ARA / -Rp 1 ARB
 *   - Rp 15 - 200: +35% ARA / -7% ARB
 *   - Rp 201 - 5,000: +25% ARA / -7% ARB
 *   - > Rp 5,000: +20% ARA / -7% ARB
 * - Watchlist FCA (Notasi X / Board 4) & Acceleration (Board 3): +/- 10% symmetric
 */
export function getIdxAutoRejectionLimits(
	previousPrice: number,
	options?: { remarks?: string | null },
): {
	araPrice: number;
	arbPrice: number;
	araPct: number;
	arbPct: number;
	ruleLabel: string;
} {
	if (!previousPrice || previousPrice <= 0) {
		return {
			araPrice: 0,
			arbPrice: 0,
			araPct: 0,
			arbPct: 0,
			ruleLabel: "Unavailable",
		};
	}

	const remarksInfo = parseIdxRemarks(options?.remarks);
	let araPrice = previousPrice;
	let arbPrice = previousPrice;
	let ruleLabel = "Regular -7% ARB";

	if (remarksInfo.isWatchlistFca || remarksInfo.isAccelerationBoard) {
		const pct = IDX_AUTO_REJECTION_RULES.fcaLimitPct;
		araPrice = roundToIdxTick(previousPrice * (1 + pct), "down");
		arbPrice = Math.max(1, roundToIdxTick(previousPrice * (1 - pct), "up"));
		ruleLabel = remarksInfo.isWatchlistFca ? "FCA 10%" : "Acceleration 10%";
	} else if (previousPrice <= 10) {
		araPrice = previousPrice + 1;
		arbPrice = Math.max(1, previousPrice - 1);
		ruleLabel = "Regular +/-Rp 1";
	} else if (previousPrice <= 14) {
		araPrice = roundToIdxTick(previousPrice * 1.35, "down");
		arbPrice = Math.max(1, previousPrice - 1);
		ruleLabel = "Regular -Rp 1 ARB";
	} else {
		const araLimitPct =
			previousPrice <= 200 ? 0.35 : previousPrice <= 5000 ? 0.25 : 0.2;
		araPrice = roundToIdxTick(previousPrice * (1 + araLimitPct), "down");
		const tick = getIdxPriceTick(previousPrice);
		const rawArb = previousPrice * (1 - IDX_AUTO_REJECTION_RULES.regularArbPct);
		arbPrice = Math.max(
			1,
			Math.min(previousPrice - tick, roundToIdxTick(rawArb, "up")),
		);
	}

	const araPct =
		previousPrice > 0 ? ((araPrice - previousPrice) / previousPrice) * 100 : 0;
	const arbPct =
		previousPrice > 0 ? ((arbPrice - previousPrice) / previousPrice) * 100 : 0;

	return {
		araPrice,
		arbPrice,
		araPct,
		arbPct,
		ruleLabel,
	};
}

export type { TurnoverTier } from "./types";

/**
 * Categorizes stock liquidity by daily turnover (Value in IDR).
 */
export function getTurnoverTier(val: number): TurnoverTier {
	if (val >= 50_000_000_000) return "Mega";
	if (val >= 20_000_000_000) return "High";
	if (val >= 5_000_000_000) return "Mid";
	if (val >= 1_000_000_000) return "Low";
	return "Illiquid";
}

/** Calculates net foreign flow (IDR) preferring backend unit metadata with a two-bound fallback. */
export function resolveStockForeignNetIdr(stock: IDXStock): {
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

	if (
		vol > 0 &&
		Math.max(Math.abs(fb), Math.abs(fs)) <= vol * 1.02 &&
		gross <= vol * 2.02
	) {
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
