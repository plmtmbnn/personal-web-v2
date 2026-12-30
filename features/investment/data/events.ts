export const CALENDAR_VERSION = "2026-12-30";
const FOMC_SOURCE =
	"https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";
const FOMC_DECEMBER_SOURCE =
	"https://www.federalreserve.gov/newsevents/2026-December.htm";
const BI_RDG_SOURCE =
	"https://www.bi.go.id/en/fungsi-utama/moneter/bi-rate/Default.aspx";
const BLS_CPI_SOURCE = "https://www.bls.gov/schedule/news_release/cpi.htm";
const DERIBIT_EXPIRY_SOURCE =
	"https://www.deribit.com/kb/expiration-settlement";

const FOMC_DECISIONS: Record<number, string[]> = {
	2026: [
		"01-28",
		"03-18",
		"04-29",
		"06-17",
		"07-29",
		"09-16",
		"10-28",
		"12-09",
	],
	2027: [
		"01-27",
		"03-17",
		"04-28",
		"06-09",
		"07-28",
		"09-15",
		"10-27",
		"12-08",
	],
};

// Official scheduled announcement dates (verified annually against bi.go.id and bls.gov).
const BI_RDG_DECISIONS: Record<number, string[]> = {
	2026: [
		"01-21",
		"02-18",
		"03-18",
		"04-22",
		"05-20",
		"06-17",
		"07-22",
		"08-19",
		"09-16",
		"10-21",
		"11-18",
		"12-16",
	],
	2027: [
		"01-20",
		"02-17",
		"03-17",
		"04-21",
		"05-19",
		"06-16",
		"07-21",
		"08-18",
		"09-15",
		"10-20",
		"11-17",
		"12-15",
	],
};

const US_CPI_RELEASES: Record<number, string[]> = {
	2026: [
		"01-13",
		"02-11",
		"03-11",
		"04-10",
		"05-12",
		"06-10",
		"07-14",
		"08-12",
		"09-11",
		"10-14",
		"11-10",
		"12-10",
	],
	2027: [
		"01-12",
		"02-10",
		"03-10",
		"04-13",
		"05-12",
		"06-11",
		"07-13",
		"08-11",
		"09-14",
		"10-13",
		"11-10",
		"12-14",
	],
};

export type MarketTarget = "Global" | "US" | "ID" | "Crypto";
export type EventImpact = "Critical" | "High" | "Medium";

export interface MacroCalendarEvent {
	id: string;
	date: string; // ISO date string "YYYY-MM-DD"
	title: string;
	market: MarketTarget;
	impact: EventImpact;
	notes: string;
	verified?: boolean;
	scheduledAt?: string;
	source?: string;
	calendarVersion?: string;
}

/**
 * Calculates specific calendar milestone dates (e.g. 3rd Thursday, last Friday).
 */
function getNthWeekdayOfMonth(
	year: number,
	month: number, // 0-11
	dayOfWeek: number, // 0=Sun, 1=Mon, ..., 4=Thu, 5=Fri
	nth: number,
): Date {
	const firstDay = new Date(Date.UTC(year, month, 1));
	let dayDiff = dayOfWeek - firstDay.getUTCDay();
	if (dayDiff < 0) dayDiff += 7;
	const targetDay = 1 + dayDiff + (nth - 1) * 7;
	return new Date(Date.UTC(year, month, targetDay));
}

function getLastWeekdayOfMonth(
	year: number,
	month: number, // 0-11
	dayOfWeek: number, // 0=Sun, ..., 5=Fri
): Date {
	const lastDay = new Date(Date.UTC(year, month + 1, 0));
	let dayDiff = lastDay.getUTCDay() - dayOfWeek;
	if (dayDiff < 0) dayDiff += 7;
	const targetDay = lastDay.getUTCDate() - dayDiff;
	return new Date(Date.UTC(year, month, targetDay));
}

function snapToWeekday(d: Date): Date {
	const day = d.getUTCDay();
	if (day === 6) {
		// Saturday -> snap to preceding Friday
		return new Date(
			Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1),
		);
	}
	if (day === 0) {
		// Sunday -> snap to preceding Friday (-2 days)
		return new Date(
			Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 2),
		);
	}
	return d;
}

function toIsoDate(d: Date): string {
	return d.toISOString().split("T")[0];
}

/**
 * Algorithmic generator for recurring macroeconomic events across any calendar year.
 */
export function generateRecurrentEvents(
	startDate = new Date(),
	monthsAhead = 4,
): MacroCalendarEvent[] {
	const events: MacroCalendarEvent[] = [];
	const startYear = startDate.getUTCFullYear();
	const startMonth = startDate.getUTCMonth();

	for (let offset = 0; offset <= monthsAhead; offset++) {
		const targetDate = new Date(Date.UTC(startYear, startMonth + offset, 1));
		const y = targetDate.getUTCFullYear();
		const m = targetDate.getUTCMonth(); // 0-11
		const monthNum = m + 1;

		// 1. Bank Indonesia RDG (verified annual schedule with 3rd-Wednesday fallback)
		const biOfficial = BI_RDG_DECISIONS[y]?.find(
			(d) => Number(d.slice(0, 2)) === monthNum,
		);
		const biRdgDateStr = biOfficial
			? `${y}-${biOfficial}`
			: toIsoDate(getNthWeekdayOfMonth(y, m, 3, 3));
		events.push({
			id: `bi-rdg-${y}-${monthNum}`,
			date: biRdgDateStr,
			title: "Bank Indonesia RDG Rate Decision",
			market: "ID",
			impact: "Critical",
			notes:
				"BI benchmark policy rate decision and Rupiah stability interventions directly impacting banking liquidity.",
			verified: Boolean(biOfficial),
			source: biOfficial ? BI_RDG_SOURCE : undefined,
		});

		// 2. US Non-Farm Payrolls & Unemployment Print (1st Friday of each month)
		const usNfpDate = getNthWeekdayOfMonth(y, m, 5, 1);
		events.push({
			id: `us-nfp-${y}-${monthNum}`,
			date: toIsoDate(usNfpDate),
			title: "US Non-Farm Payrolls & Unemployment Rate",
			market: "US",
			impact: "High",
			notes:
				"Monthly labor market telemetry drives Fed dual-mandate policy expectations and Sahm Rule recession triggers.",
		});

		// 3. US CPI Inflation Print (verified BLS schedule with 2nd-Wednesday fallback)
		const cpiOfficial = US_CPI_RELEASES[y]?.find(
			(d) => Number(d.slice(0, 2)) === monthNum,
		);
		const usCpiDateStr = cpiOfficial
			? `${y}-${cpiOfficial}`
			: toIsoDate(getNthWeekdayOfMonth(y, m, 3, 2));
		events.push({
			id: `us-cpi-${y}-${monthNum}`,
			date: usCpiDateStr,
			title: "US CPI Inflation Print",
			market: "US",
			impact: "Critical",
			notes:
				"Headline and core inflation trends dictate Federal Reserve terminal rate trajectory and discount rates. Drives cross-asset volatility in Bitcoin and USD/IDR.",
			verified: Boolean(cpiOfficial),
			source: cpiOfficial ? BLS_CPI_SOURCE : undefined,
		});

		// 4. US Core PCE Price Index (Last Friday of each month)
		const usPceDate = getLastWeekdayOfMonth(y, m, 5);
		events.push({
			id: `us-pce-${y}-${monthNum}`,
			date: toIsoDate(usPceDate),
			title: "US Core PCE Price Index",
			market: "US",
			impact: "High",
			notes:
				"The Federal Reserve's primary gauge of underlying consumer inflation, setting real interest rate trajectory.",
		});

		// 5. Crypto Derivatives Monthly / Quarterly Expiry (exact last Friday 08:00 UTC spec)
		const cryptoExpiryDate = getLastWeekdayOfMonth(y, m, 5);
		const cryptoExpiryIso = toIsoDate(cryptoExpiryDate);
		const isQuarterly = [3, 6, 9, 12].includes(monthNum);
		events.push({
			id: `crypto-expiry-${y}-${monthNum}`,
			date: cryptoExpiryIso,
			title: isQuarterly
				? "Quarterly Bitcoin & Crypto Mega Expiry"
				: "Monthly Crypto Derivatives Expiry",
			market: "Crypto",
			impact: isQuarterly ? "Critical" : "High",
			notes:
				"Deribit and CME options & futures settlement (08:00 UTC). Post-expiry volatility unwind historically triggers momentum continuation.",
			verified: true,
			source: DERIBIT_EXPIRY_SOURCE,
			scheduledAt: `${cryptoExpiryIso}T08:00:00Z`,
		});

		const decision = FOMC_DECISIONS[y]?.find(
			(date) => Number(date.slice(0, 2)) === monthNum,
		);
		if (decision) {
			const date = `${y}-${decision}`;
			events.push({
				id: `fomc-${y}-${monthNum}`,
				date,
				title: "FOMC Rate Decision & Press Conference",
				market: "US",
				impact: "Critical",
				notes:
					"Official published schedule. Future meetings remain subject to Federal Reserve confirmation and revision.",
				verified: true,
				source: date === "2026-12-09" ? FOMC_DECEMBER_SOURCE : FOMC_SOURCE,
				scheduledAt: date === "2026-12-09" ? "2026-12-09T19:00:00Z" : undefined,
			});
		}

		// 5. MSCI Index Rebalance (End of Feb, May, Aug, Nov)
		if ([2, 5, 8, 11].includes(monthNum)) {
			const rawMsciDate = new Date(Date.UTC(y, m + 1, 0)); // Last day of month
			const msciDate = snapToWeekday(rawMsciDate);
			events.push({
				id: `msci-${y}-${monthNum}`,
				date: toIsoDate(msciDate),
				title: [5, 11].includes(monthNum)
					? "MSCI Semi-Annual Index Rebalance"
					: "MSCI Quarterly Index Rebalance",
				market: "ID",
				impact: "High",
				notes:
					"Passive foreign institutional fund rebalancing flows in IDX constituents at market close.",
			});
		}

		// 6. Quarterly Window Dressing (Final trading sessions of Q1, Q2, Q3, Q4)
		if ([3, 6, 9, 12].includes(monthNum)) {
			const rawWindowDressingDate = new Date(Date.UTC(y, m, 26));
			const windowDressingDate = snapToWeekday(rawWindowDressingDate);
			events.push({
				id: `window-dressing-${y}-${monthNum}`,
				date: toIsoDate(windowDressingDate),
				title: "IHSG Quarter-End Window Dressing",
				market: "ID",
				impact: "Medium",
				notes:
					"Institutional fund managers re-position balance sheets and NAVs, typically supporting LQ45 blue-chips.",
			});
		}

		// 7. Indonesian Big 4 Banks Earnings Reports (Jan, Apr, Jul, Oct)
		if ([1, 4, 7, 10].includes(monthNum)) {
			const rawEarningsDate = new Date(Date.UTC(y, m, 23));
			const earningsDate = snapToWeekday(rawEarningsDate);
			events.push({
				id: `earnings-${y}-${monthNum}`,
				date: toIsoDate(earningsDate),
				title: "BBCA & Tier-1 Banks Quarterly Financial Results",
				market: "ID",
				impact: "High",
				notes:
					"Net interest margin (NIM), credit growth, and loan quality disclosures drive primary IDX institutional direction.",
			});
		}
	}

	return events.map((event) => ({
		...event,
		verified: event.verified ?? false,
		calendarVersion: CALENDAR_VERSION,
	}));
}

/**
 * Returns the current date formatted as YYYY-MM-DD in the Asia/Jakarta timezone.
 */
export function getJakartaDateString(d: Date = new Date()): string {
	return d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

/**
 * Calculates the number of weekdays (business days: Mon-Fri) remaining until targetDateStr.
 * Returns null if targetDate is in the past (before baseDate).
 * Returns 0 if targetDate is today.
 * Returns 1 if targetDate is tomorrow (or next business day if today is Friday).
 */
export function getWeekdayDistance(
	targetDateStr: string,
	baseDateStr?: string,
): number | null {
	const todayStr = baseDateStr ?? getJakartaDateString();
	if (targetDateStr < todayStr) return null;
	if (targetDateStr === todayStr) return 0;

	const [ty, tm, td] = targetDateStr.split("-").map(Number);
	const [by, bm, bd] = todayStr.split("-").map(Number);

	const target = new Date(Date.UTC(ty, tm - 1, td));
	const cur = new Date(Date.UTC(by, bm - 1, bd));

	let weekdays = 0;
	while (cur.getTime() < target.getTime()) {
		cur.setUTCDate(cur.getUTCDate() + 1);
		const day = cur.getUTCDay();
		if (day !== 0 && day !== 6) {
			weekdays++;
		}
	}

	return weekdays;
}

export interface CriticalPreAlert {
	event: MacroCalendarEvent;
	weekdaysLeft: number; // 0, 1, 2, or 3
	urgency: "imminent" | "upcoming";
	badgeText: string;
	headline: string;
	marketImpact: string;
}

/**
 * Identifies Critical macro events approaching within H-3 weekdays (0 to 3 business days).
 * Specifically targets catalysts that move IHSG and Crypto assets.
 */
export function getCriticalPreAlerts(
	events?: MacroCalendarEvent[],
	baseDate = new Date(),
): CriticalPreAlert[] {
	const allEvents = events ?? getUpcomingEvents(10, undefined, baseDate);
	const todayStr = getJakartaDateString(baseDate);

	const preAlerts: CriticalPreAlert[] = [];

	for (const ev of allEvents) {
		if (ev.impact !== "Critical" || !ev.verified || !ev.source) continue;

		if (ev.scheduledAt && Date.parse(ev.scheduledAt) < baseDate.getTime())
			continue;
		const eventDate = ev.scheduledAt
			? getJakartaDateString(new Date(ev.scheduledAt))
			: ev.date;
		const weekdays = getWeekdayDistance(eventDate, todayStr);
		if (weekdays === null || weekdays > 3) continue;

		// Explain how it specifically impacts IHSG and Crypto
		let marketImpact = "";
		if (ev.market === "ID") {
			marketImpact =
				"Direct impact on Bank Indonesia policy rates, Rupiah FX intervention, and domestic banking liquidity. High volatility risk for IHSG LQ45 blue chips.";
		} else if (ev.market === "Crypto") {
			marketImpact =
				"Major crypto options & futures settlement. Pre-expiry volatility compression typically followed by high momentum expansion across Bitcoin and digital assets.";
		} else if (ev.market === "US" || ev.market === "Global") {
			marketImpact =
				"Benchmark interest rate & inflation expectations shift. Directly drives US Dollar (DXY) momentum, foreign institutional capital flow on IDX, and Bitcoin macro valuation.";
		}

		const badgeText =
			weekdays === 0
				? "H-0 (Today)"
				: `H-${weekdays} Weekday${weekdays > 1 ? "s" : ""}`;

		preAlerts.push({
			event: ev,
			weekdaysLeft: weekdays,
			urgency: weekdays <= 1 ? "imminent" : "upcoming",
			badgeText,
			headline: `${badgeText} Pre-Alert: ${ev.title}`,
			marketImpact,
		});
	}

	return preAlerts.sort((a, b) => a.weekdaysLeft - b.weekdaysLeft);
}

/**
 * Filter upcoming events from today onwards, sorted chronologically.
 * Dynamically generated so events perpetually exist across all years.
 */
export function getUpcomingEvents(
	limit = 6,
	marketFilter?: MarketTarget,
	now = new Date(),
): MacroCalendarEvent[] {
	const todayStr = getJakartaDateString(now);
	const events = generateRecurrentEvents(now, 5);

	return events
		.filter((ev) => {
			const eventDate = ev.scheduledAt
				? getJakartaDateString(new Date(ev.scheduledAt))
				: ev.date;
			if (
				eventDate < todayStr ||
				(ev.scheduledAt && Date.parse(ev.scheduledAt) < now.getTime())
			)
				return false;
			if (
				marketFilter &&
				marketFilter !== "Global" &&
				ev.market !== marketFilter
			) {
				return false;
			}
			return true;
		})
		.sort((a, b) => a.date.localeCompare(b.date))
		.slice(0, limit);
}
