import { z } from "zod";
import type { DueDatePreset } from "./types";

export const reminderTextSchema = z.string().trim().min(1).max(150);
export const reminderIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const reminderDueSchema = z
	.string()
	.trim()
	.refine((value) => {
		if (["today", "tomorrow", "day", "week", "month"].includes(value)) {
			return true;
		}
		return !Number.isNaN(new Date(value).getTime());
	}, "Invalid reminder due date");

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const URL_REGEX = /(https?:\/\/[^\s<]+|www\.[^\s<]+\.[^\s<]+)/i;
const TRAILING_PUNCT_REGEX = /[.,)!?]+$/;

/**
 * Calculates target ISO due date based on preset, YYYY-MM-DD, or ISO timestamp.
 */
export function resolveDueDate(dueDateOrPreset?: string): string {
	const now = new Date();
	if (
		!dueDateOrPreset ||
		dueDateOrPreset === "today" ||
		dueDateOrPreset === "day"
	) {
		const endOfToday = new Date(now);
		endOfToday.setHours(23, 59, 59, 999);
		return endOfToday.toISOString();
	}
	if (dueDateOrPreset === "tomorrow") {
		const tomorrow = new Date(now);
		tomorrow.setDate(tomorrow.getDate() + 1);
		tomorrow.setHours(23, 59, 59, 999);
		return tomorrow.toISOString();
	}
	if (dueDateOrPreset === "week") {
		const nextWeek = new Date(now);
		nextWeek.setDate(nextWeek.getDate() + 7);
		nextWeek.setHours(23, 59, 59, 999);
		return nextWeek.toISOString();
	}
	if (dueDateOrPreset === "month") {
		const nextMonth = new Date(now);
		nextMonth.setDate(nextMonth.getDate() + 30);
		nextMonth.setHours(23, 59, 59, 999);
		return nextMonth.toISOString();
	}

	// Date-only values map to end of that UTC day instead of midnight (avoids early overdue in negative timezones)
	const dateMatch = DATE_ONLY_REGEX.exec(dueDateOrPreset.trim());
	if (dateMatch) {
		const year = Number(dateMatch[1]);
		const month = Number(dateMatch[2]);
		const day = Number(dateMatch[3]);
		const dt = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
		if (
			dt.getUTCFullYear() === year &&
			dt.getUTCMonth() === month - 1 &&
			dt.getUTCDate() === day
		) {
			return dt.toISOString();
		}
		throw new Error("Invalid reminder due date");
	}

	const parsed = new Date(dueDateOrPreset);
	if (!Number.isNaN(parsed.getTime())) {
		return parsed.toISOString();
	}

	throw new Error("Invalid reminder due date");
}

/**
 * Resolves a browser-local end-of-day ISO string from preset or YYYY-MM-DD selection.
 */
export function resolveClientTargetIso(
	preset: DueDatePreset,
	customDate: string,
	now: Date = new Date(),
): string {
	if (preset === "custom" && customDate) {
		const match = DATE_ONLY_REGEX.exec(customDate.trim());
		if (match) {
			const dt = new Date(
				Number(match[1]),
				Number(match[2]) - 1,
				Number(match[3]),
				23,
				59,
				59,
				999,
			);
			if (!Number.isNaN(dt.getTime())) {
				return dt.toISOString();
			}
		}
	}

	const offsetDays = preset === "tomorrow" ? 1 : preset === "week" ? 7 : 0;
	const target = new Date(
		now.getFullYear(),
		now.getMonth(),
		now.getDate() + offsetDays,
		23,
		59,
		59,
		999,
	);
	return target.toISOString();
}

export function isReminderOverdue(
	dateStr: string,
	now: Date = new Date(),
): boolean {
	const due = new Date(dateStr);
	if (Number.isNaN(due.getTime())) return false;
	const startOfToday = new Date(
		now.getFullYear(),
		now.getMonth(),
		now.getDate(),
	).getTime();
	return due.getTime() < startOfToday;
}

export function formatReminderDueDate(
	dateStr: string,
	now: Date = new Date(),
): {
	label: string;
	status: "overdue" | "today" | "tomorrow" | "upcoming";
	fullDate: string;
} {
	const due = new Date(dateStr);
	if (Number.isNaN(due.getTime())) {
		return { label: "Invalid date", status: "upcoming", fullDate: "Unknown" };
	}

	const startOfToday = new Date(
		now.getFullYear(),
		now.getMonth(),
		now.getDate(),
	).getTime();
	const startOfTomorrow = startOfToday + 86400000;
	const startOfDayAfter = startOfTomorrow + 86400000;
	const dueTime = due.getTime();

	const fullDate = new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: due.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
	}).format(due);

	if (dueTime < startOfToday) {
		const daysOverdue = Math.max(
			1,
			Math.floor((startOfToday - dueTime) / 86400000),
		);
		return {
			label:
				daysOverdue === 1
					? "Overdue (Yesterday)"
					: `Overdue (${daysOverdue}d ago)`,
			status: "overdue",
			fullDate,
		};
	}

	if (dueTime < startOfTomorrow) {
		return { label: "Due Today", status: "today", fullDate };
	}

	if (dueTime < startOfDayAfter) {
		return { label: "Due Tomorrow", status: "tomorrow", fullDate };
	}

	return { label: fullDate, status: "upcoming", fullDate };
}

export function shortenUrlLabel(raw: string): string {
	try {
		const clean = raw.startsWith("www.") ? `https://${raw}` : raw;
		const url = new URL(clean);
		const host = url.hostname.replace(/^www\./, "");
		const path = url.pathname.replace(/\/$/, "");
		if (!path) return host;
		const display = `${host}${path}`;
		return display.length <= 18 ? display : `${host}/...`;
	} catch {
		return raw.length > 18 ? `${raw.slice(0, 16)}...` : raw;
	}
}

export type ReminderTextSegment =
	| { type: "text"; value: string }
	| { type: "url"; href: string; label: string; raw: string };

export function parseReminderText(text: string): ReminderTextSegment[] {
	const splitRegex = /(https?:\/\/[^\s<]+|www\.[^\s<]+\.[^\s<]+)/gi;
	const parts = text.split(splitRegex);
	const segments: ReminderTextSegment[] = [];

	for (const part of parts) {
		if (!part) continue;
		if (!URL_REGEX.test(part)) {
			segments.push({ type: "text", value: part });
			continue;
		}

		const trailingMatch = TRAILING_PUNCT_REGEX.exec(part);
		const trailing = trailingMatch ? trailingMatch[0] : "";
		const cleanRaw = trailing ? part.slice(0, -trailing.length) : part;
		const candidate = cleanRaw.startsWith("www.")
			? `https://${cleanRaw}`
			: cleanRaw;

		try {
			const parsed = new URL(candidate);
			if (parsed.protocol === "http:" || parsed.protocol === "https:") {
				segments.push({
					type: "url",
					href: parsed.href,
					label: shortenUrlLabel(cleanRaw),
					raw: cleanRaw,
				});
				if (trailing) segments.push({ type: "text", value: trailing });
				continue;
			}
		} catch {
			// Fall back to plain text when malformed URL
		}

		segments.push({ type: "text", value: part });
	}

	return segments;
}
