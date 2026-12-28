"use server";

import { redis } from "@/lib/core/redis";
import { checkAdmin } from "@/features/auth/actions";
import { revalidatePath } from "next/cache";
import type { Reminder } from "./types";
import {
	reminderDueSchema,
	reminderIdSchema,
	reminderTextSchema,
	resolveDueDate,
} from "./utils";

const KEY_PREFIX = "admin:reminder:";
const REMINDER_SET_KEY = "admin:reminder:ids";
const REMINDER_INIT_KEY = "admin:reminder:ids:initialized";
const NINETY_DAYS_SECONDS = 90 * 86400;

function revalidateReminderPaths() {
	revalidatePath("/admin");
	revalidatePath("/admin/reminders");
}

export async function addReminder(
	text: string,
	dueDateOrPreset: string = "today",
) {
	const isAdmin = await checkAdmin();
	if (!isAdmin) throw new Error("Unauthorized");

	const parsedText = reminderTextSchema.safeParse(text);
	if (!parsedText.success) {
		throw new Error(
			parsedText.error.issues[0]?.code === "too_big"
				? "Reminder text exceeds 150 characters limit"
				: "Reminder text is required",
		);
	}
	const parsedDueDate = reminderDueSchema.safeParse(dueDateOrPreset);
	if (!parsedDueDate.success) {
		throw new Error("Invalid due date");
	}

	const id = crypto.randomUUID();
	const key = `${KEY_PREFIX}${id}`;
	const now = Date.now();
	const dueDate = resolveDueDate(parsedDueDate.data);

	const reminder: Reminder = {
		id,
		text: parsedText.data,
		createdAt: new Date(now).toISOString(),
		dueDate,
	};

	// 90-day retention keeps overdue tasks visible until checked off
	await Promise.all([
		redis.set(key, JSON.stringify(reminder), { ex: NINETY_DAYS_SECONDS }),
		redis.sadd(REMINDER_SET_KEY, id),
	]);

	revalidateReminderPaths();
	return { success: true, reminder };
}

export async function getReminders(): Promise<Reminder[]> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) return [];

	const indexedIds =
		typeof redis.smembers === "function"
			? await redis.smembers(REMINDER_SET_KEY)
			: [];

	let keys: string[];
	if (indexedIds.length > 0) {
		keys = indexedIds.map((id) => `${KEY_PREFIX}${id}`);
	} else {
		const initialized =
			typeof redis.get === "function"
				? await redis.get(REMINDER_INIT_KEY)
				: null;
		if (initialized) return [];
		const rawKeys = await redis.keys(`${KEY_PREFIX}*`);
		keys = rawKeys.filter(
			(k) => k !== REMINDER_SET_KEY && k !== REMINDER_INIT_KEY,
		);
		if (typeof redis.set === "function") {
			await redis.set(REMINDER_INIT_KEY, "1");
		}
	}

	if (keys.length === 0) return [];

	const rawReminders = await redis.mget(...keys);
	const staleIds: string[] = [];
	const reminders: Reminder[] = [];

	rawReminders.forEach((entry, idx) => {
		if (!entry) {
			if (indexedIds.length > 0 && indexedIds[idx]) {
				staleIds.push(indexedIds[idx]);
			}
			return;
		}
		try {
			const parsed =
				typeof entry === "string"
					? (JSON.parse(entry) as Partial<Reminder>)
					: (entry as Partial<Reminder>);
			if (
				!parsed ||
				typeof parsed.id !== "string" ||
				typeof parsed.text !== "string"
			) {
				return;
			}
			reminders.push({
				id: parsed.id,
				text: parsed.text,
				createdAt: parsed.createdAt || new Date().toISOString(),
				dueDate: parsed.dueDate || parsed.expiresAt || new Date().toISOString(),
			});
		} catch {
			// Skip malformed JSON entries without crashing page load
		}
	});

	if (staleIds.length > 0) {
		await redis.srem(REMINDER_SET_KEY, ...staleIds);
	}

	return reminders.sort((a, b) => {
		const ta = new Date(a.dueDate).getTime();
		const tb = new Date(b.dueDate).getTime();
		if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
		if (Number.isNaN(ta)) return 1;
		if (Number.isNaN(tb)) return -1;
		return ta - tb;
	});
}

export async function deleteReminder(id: string) {
	const isAdmin = await checkAdmin();
	if (!isAdmin) throw new Error("Unauthorized");

	const reminderId = reminderIdSchema.parse(id);
	await Promise.all([
		redis.del(`${KEY_PREFIX}${reminderId}`),
		redis.srem(REMINDER_SET_KEY, reminderId),
	]);
	revalidateReminderPaths();
	return { success: true };
}

export async function getReminderCount(): Promise<number> {
	const isAdmin = await checkAdmin();
	if (!isAdmin) return 0;

	try {
		let count = (await redis.scard(REMINDER_SET_KEY)) || 0;
		if (count === 0) {
			const initialized =
				typeof redis.get === "function"
					? await redis.get(REMINDER_INIT_KEY)
					: null;
			if (!initialized) {
				// Self-seed once from existing item keys when set is uninitialized
				const keys = (await redis.keys(`${KEY_PREFIX}*`)).filter(
					(k) => k !== REMINDER_SET_KEY && k !== REMINDER_INIT_KEY,
				);
				const ids = keys.map((k) => k.replace(KEY_PREFIX, ""));
				if (ids.length > 0) {
					await redis.sadd(REMINDER_SET_KEY, ids[0], ...ids.slice(1));
					count = ids.length;
				}
				if (typeof redis.set === "function") {
					await redis.set(REMINDER_INIT_KEY, "1");
				}
			}
		}
		return count;
	} catch (err) {
		console.error("Error in getReminderCount:", err);
		return 0;
	}
}
