"use server";

import { redis } from "@/lib/core/redis";
import { getInvestmentCompass } from "./actions";

const PUBLIC_REFRESH_COOLDOWN_KEY = "compass:public-refresh:cooldown";

export async function refreshInvestmentCompass() {
	let acquired = true;
	try {
		const res = await redis.set(PUBLIC_REFRESH_COOLDOWN_KEY, "1", {
			ex: 60,
			nx: true,
		});
		acquired = res === "OK";
	} catch {
		// Fail open to cached read on Redis hiccup rather than blocking visitors
		acquired = false;
	}
	return getInvestmentCompass(acquired);
}
