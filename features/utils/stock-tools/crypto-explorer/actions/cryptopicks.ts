import { z } from "zod";
import { checkAdmin } from "@/features/auth/actions";
import { createAdminClient } from "@/lib/core/supabase-server";
import type {
	CryptoExitReason,
	CryptoPick,
	CryptoPickPlaybook,
} from "../types";
import { CRYPTO_SPOT_FEES } from "../utils/crypto-risk";
import { fetchBinanceVisionKlines } from "@/services/market-data/crypto-spot";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function ensureCryptoUuid(id?: string): string {
	if (id && UUID_REGEX.test(id)) return id;
	return crypto.randomUUID();
}

const cryptoPickInputSchema = z
	.object({
		id: z.string().optional(),
		symbol: z
			.string()
			.trim()
			.regex(/^[A-Za-z0-9]{1,15}$/),
		coinName: z.string().trim().min(1).max(120),
		category: z.string().trim().min(1).max(80).default("Digital Asset"),
		playbook: z
			.enum(["VCP Breakout", "Support Reclaim", "Compass Core DCA", "Custom"])
			.default("VCP Breakout"),
		buyPrice: z.number().finite().positive(),
		quantityUnits: z.number().finite().positive().max(1_000_000_000),
		targetPrice: z.number().finite().positive().optional(),
		stopLossPrice: z.number().finite().positive().optional(),
		entryDate: z
			.string()
			.refine((v) => Number.isFinite(Date.parse(v)), "Invalid entry date"),
		notes: z.string().max(1500).optional(),
	})
	.refine(
		(val) => val.stopLossPrice == null || val.stopLossPrice < val.buyPrice,
		{ message: "Stop loss must sit below buy price." },
	)
	.refine((val) => val.targetPrice == null || val.targetPrice > val.buyPrice, {
		message: "Target price must sit above buy price.",
	});

export type CryptoPickInput = z.infer<typeof cryptoPickInputSchema>;

interface DbCryptoPickRow {
	id: string;
	symbol: string;
	pair: string;
	coin_name: string;
	category: string;
	status: "active" | "closed";
	playbook: string;
	buy_price: number | string;
	quantity_units: number | string;
	notional_usd: number | string;
	target_price: number | string | null;
	stop_loss: number | string | null;
	entry_date: string;
	high_watermark: number | string;
	low_watermark: number | string;
	high_watermark_date: string | null;
	low_watermark_date: string | null;
	exit_price: number | string | null;
	exit_date: string | null;
	exit_reason: string | null;
	realized_pnl_usd: number | string | null;
	realized_pnl_pct: number | string | null;
	peak_gain_pct: number | string | null;
	max_drawdown_pct: number | string | null;
	holding_days: number | null;
	notes: string | null;
}

function mapDbRowToCryptoPick(row: DbCryptoPickRow): CryptoPick {
	return {
		id: row.id,
		symbol: row.symbol,
		pair: row.pair,
		coinName: row.coin_name,
		category: row.category,
		status: row.status === "closed" ? "closed" : "active",
		playbook: (row.playbook as CryptoPickPlaybook) || "VCP Breakout",
		buyPrice: Number(row.buy_price),
		quantityUnits: Number(row.quantity_units),
		notionalUsd: Number(row.notional_usd),
		targetPrice:
			row.target_price != null ? Number(row.target_price) : undefined,
		stopLossPrice: row.stop_loss != null ? Number(row.stop_loss) : undefined,
		entryDate: row.entry_date,
		highWatermark: Number(row.high_watermark),
		lowWatermark: Number(row.low_watermark),
		highWatermarkDate: row.high_watermark_date ?? undefined,
		lowWatermarkDate: row.low_watermark_date ?? undefined,
		closedPrice: row.exit_price != null ? Number(row.exit_price) : undefined,
		closedDate: row.exit_date ?? undefined,
		exitReason: (row.exit_reason as CryptoExitReason) ?? undefined,
		realizedPnlUsd:
			row.realized_pnl_usd != null ? Number(row.realized_pnl_usd) : undefined,
		realizedPnlPct:
			row.realized_pnl_pct != null ? Number(row.realized_pnl_pct) : undefined,
		peakGainPct:
			row.peak_gain_pct != null ? Number(row.peak_gain_pct) : undefined,
		maxDrawdownPct:
			row.max_drawdown_pct != null ? Number(row.max_drawdown_pct) : undefined,
		holdingDays: row.holding_days ?? undefined,
		notes: row.notes ?? undefined,
	};
}

export async function listCryptoPicksImpl(): Promise<{
	picks: CryptoPick[];
	isAdmin: boolean;
	error?: string;
}> {
	if (!(await checkAdmin())) {
		return { picks: [], isAdmin: false };
	}

	try {
		const supabase = await createAdminClient();
		const { data, error } = await supabase
			.from("crypto_picks")
			.select("*")
			.order("entry_date", { ascending: false })
			.limit(200);

		if (error) {
			return {
				picks: [],
				isAdmin: true,
				error:
					error.code === "42P01"
						? "Supabase table public.crypto_picks is not migrated yet. Run scripts/migrations/20261225_crypto_picks.sql."
						: "Could not load paper trades from cloud storage.",
			};
		}

		const rows = (data ?? []) as DbCryptoPickRow[];
		const activeSymbols = [
			...new Set(
				rows
					.filter((r) => r.status === "active")
					.map((r) => r.symbol.toUpperCase()),
			),
		];
		if (activeSymbols.length > 0) {
			const klinesBySym = new Map<
				string,
				Awaited<ReturnType<typeof fetchBinanceVisionKlines>>
			>();
			await Promise.all(
				activeSymbols.map(async (sym) => {
					const bars = await fetchBinanceVisionKlines(sym, 60, false).catch(
						() => [],
					);
					if (bars.length > 0) klinesBySym.set(sym, bars);
				}),
			);
			const nowIso = new Date().toISOString();
			await Promise.all(
				rows.map(async (row) => {
					if (row.status !== "active") return;
					const bars = klinesBySym.get(row.symbol.toUpperCase());
					if (!bars?.length) return;
					const entryDay = row.entry_date.slice(0, 10);
					const relevant = bars.filter((b) => b.session >= entryDay);
					if (!relevant.length) return;
					let highW = Number(row.high_watermark);
					let lowW = Number(row.low_watermark);
					let highDate = row.high_watermark_date;
					let lowDate = row.low_watermark_date;
					let dirty = false;
					for (const b of relevant) {
						if (b.high > highW) {
							highW = b.high;
							highDate = b.session;
							dirty = true;
						}
						if (b.low < lowW) {
							lowW = b.low;
							lowDate = b.session;
							dirty = true;
						}
					}
					if (dirty) {
						row.high_watermark = highW;
						row.low_watermark = lowW;
						row.high_watermark_date = highDate;
						row.low_watermark_date = lowDate;
						await supabase
							.from("crypto_picks")
							.update({
								high_watermark: highW,
								low_watermark: lowW,
								high_watermark_date: highDate,
								low_watermark_date: lowDate,
								updated_at: nowIso,
							})
							.eq("id", row.id);
					}
				}),
			);
		}

		return {
			picks: rows.map(mapDbRowToCryptoPick),
			isAdmin: true,
		};
	} catch {
		return {
			picks: [],
			isAdmin: true,
			error: "Cloud trade ledger is unavailable.",
		};
	}
}

export async function saveCryptoPickImpl(raw: CryptoPickInput): Promise<{
	pick?: CryptoPick;
	error?: string;
}> {
	if (!(await checkAdmin())) {
		return { error: "Admin authorization required to record paper trades." };
	}

	const parsed = cryptoPickInputSchema.safeParse(raw);
	if (!parsed.success) {
		return { error: parsed.error.issues[0]?.message ?? "Invalid trade input." };
	}

	const input = parsed.data;
	const symbol = input.symbol.toUpperCase().replace(/USDT$/, "");
	const isExplicitUpdate = Boolean(input.id && UUID_REGEX.test(input.id));
	const id = ensureCryptoUuid(input.id);
	const notionalUsd = Number((input.buyPrice * input.quantityUnits).toFixed(2));
	const nowIso = new Date().toISOString();

	try {
		const supabase = await createAdminClient();
		if (isExplicitUpdate) {
			const { data: existing } = await supabase
				.from("crypto_picks")
				.select("status")
				.eq("id", id)
				.maybeSingle();
			if (existing?.status === "closed") {
				return { error: "Closed trades cannot be overwritten as active." };
			}
		}

		const payload = {
			id,
			symbol,
			pair: `${symbol}USDT`,
			coin_name: input.coinName,
			category: input.category,
			status: "active",
			playbook: input.playbook,
			buy_price: input.buyPrice,
			quantity_units: input.quantityUnits,
			notional_usd: notionalUsd,
			target_price: input.targetPrice ?? null,
			stop_loss: input.stopLossPrice ?? null,
			entry_date: new Date(input.entryDate).toISOString(),
			...(isExplicitUpdate
				? {}
				: {
						high_watermark: input.buyPrice,
						low_watermark: input.buyPrice,
						high_watermark_date: nowIso,
						low_watermark_date: nowIso,
					}),
			notes: input.notes ?? null,
			updated_at: nowIso,
		};

		const { data, error } = await supabase
			.from("crypto_picks")
			.upsert(payload, { onConflict: "id" })
			.select("*")
			.single();

		if (error || !data) {
			return {
				error:
					error?.code === "42P01"
						? "Table public.crypto_picks is missing. Apply scripts/migrations/20261225_crypto_picks.sql."
						: "Failed to save paper trade.",
			};
		}

		return { pick: mapDbRowToCryptoPick(data as DbCryptoPickRow) };
	} catch {
		return { error: "Unexpected error saving paper trade." };
	}
}

export async function closeCryptoPickImpl(input: {
	id: string;
	exitPrice: number;
	exitReason: CryptoExitReason;
}): Promise<{ pick?: CryptoPick; error?: string }> {
	if (!(await checkAdmin())) {
		return { error: "Admin authorization required to close paper trades." };
	}
	if (
		!UUID_REGEX.test(input.id) ||
		!Number.isFinite(input.exitPrice) ||
		input.exitPrice <= 0
	) {
		return { error: "Invalid close parameters." };
	}

	try {
		const supabase = await createAdminClient();
		const { data: existing, error: readErr } = await supabase
			.from("crypto_picks")
			.select("*")
			.eq("id", input.id)
			.single();

		if (readErr || !existing) {
			return { error: "Active position not found." };
		}

		const row = existing as DbCryptoPickRow;
		const buyPrice = Number(row.buy_price);
		const units = Number(row.quantity_units);
		const costUsd =
			buyPrice *
			units *
			(1 + CRYPTO_SPOT_FEES.buyFeePct + CRYPTO_SPOT_FEES.slippagePct / 2);
		const proceedsUsd =
			input.exitPrice *
			units *
			(1 - CRYPTO_SPOT_FEES.sellFeePct - CRYPTO_SPOT_FEES.slippagePct / 2);
		const realizedPnlUsd = Number((proceedsUsd - costUsd).toFixed(2));
		const realizedPnlPct =
			costUsd > 0 ? Number(((realizedPnlUsd / costUsd) * 100).toFixed(4)) : 0;

		const highW = Math.max(Number(row.high_watermark), input.exitPrice);
		const lowW = Math.min(Number(row.low_watermark), input.exitPrice);
		const peakGainPct =
			buyPrice > 0
				? Number((((highW - buyPrice) / buyPrice) * 100).toFixed(4))
				: 0;
		const maxDrawdownPct =
			buyPrice > 0
				? Number((((lowW - buyPrice) / buyPrice) * 100).toFixed(4))
				: 0;

		const nowIso = new Date().toISOString();
		const holdingDays = Math.max(
			0,
			Math.round(
				(Date.parse(nowIso) - Date.parse(row.entry_date)) / 86_400_000,
			),
		);

		const { data: updated, error: updateErr } = await supabase
			.from("crypto_picks")
			.update({
				status: "closed",
				exit_price: input.exitPrice,
				exit_date: nowIso,
				exit_reason: input.exitReason,
				high_watermark: highW,
				low_watermark: lowW,
				realized_pnl_usd: realizedPnlUsd,
				realized_pnl_pct: realizedPnlPct,
				peak_gain_pct: peakGainPct,
				max_drawdown_pct: maxDrawdownPct,
				holding_days: holdingDays,
				updated_at: nowIso,
			})
			.eq("id", input.id)
			.select("*")
			.single();

		if (updateErr || !updated) {
			return { error: "Failed to record position exit." };
		}

		return { pick: mapDbRowToCryptoPick(updated as DbCryptoPickRow) };
	} catch {
		return { error: "Unexpected error closing paper trade." };
	}
}

export async function deleteCryptoPickImpl(
	id: string,
): Promise<{ ok: boolean; error?: string }> {
	if (!(await checkAdmin())) {
		return { ok: false, error: "Admin authorization required." };
	}
	if (!UUID_REGEX.test(id)) {
		return { ok: false, error: "Invalid record ID." };
	}

	try {
		const supabase = await createAdminClient();
		const { error } = await supabase.from("crypto_picks").delete().eq("id", id);
		if (error) return { ok: false, error: "Failed to delete record." };
		return { ok: true };
	} catch {
		return { ok: false, error: "Unexpected error deleting record." };
	}
}
