export function normalizeCryptoSymbol(raw: string): string {
	const cleaned = raw.trim().toUpperCase();
	return cleaned.length > 4 && cleaned.endsWith("USDT")
		? cleaned.slice(0, -4)
		: cleaned;
}

export function getUsdFractionDigits(price: number): number {
	const abs = Math.abs(price);
	if (abs >= 1000) return 2;
	if (abs >= 1) return 2;
	if (abs >= 0.01) return 4;
	if (abs >= 0.0001) return 6;
	return 8;
}

export function roundCryptoPrice(price: number): number {
	if (!Number.isFinite(price) || price <= 0) return 0;
	const digits = getUsdFractionDigits(price);
	return Number(price.toFixed(digits));
}

export function fmtUsdPrice(value: number | null | undefined): string {
	if (value == null || !Number.isFinite(value)) return "Unavailable";
	const digits = getUsdFractionDigits(value);
	return `$${value.toLocaleString("en-US", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})}`;
}

export function fmtCompactUsd(
	value: number | null | undefined,
	signed = false,
): string {
	if (value == null || !Number.isFinite(value)) return "Unavailable";
	const abs = Math.abs(value);
	const prefix = value < 0 ? "-" : signed && value > 0 ? "+" : "";
	if (abs >= 1e12) {
		return `${prefix}$${(abs / 1e12).toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		})}T`;
	}
	if (abs >= 1e9) {
		return `${prefix}$${(abs / 1e9).toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		})}B`;
	}
	if (abs >= 1e6) {
		return `${prefix}$${(abs / 1e6).toLocaleString("en-US", {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1,
		})}M`;
	}
	if (abs >= 1e3) {
		return `${prefix}$${(abs / 1e3).toLocaleString("en-US", {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1,
		})}K`;
	}
	return `${prefix}$${abs.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	})}`;
}

export function fmtSignedPct(
	value: number | null | undefined,
	digits = 2,
): string {
	if (value == null || !Number.isFinite(value)) return "Unavailable";
	const sign = value > 0 ? "+" : "";
	return `${sign}${value.toLocaleString("en-US", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})}%`;
}

export function fmtCryptoUnits(units: number): string {
	if (!Number.isFinite(units) || units <= 0) return "0";
	const maxDigits = units >= 100 ? 2 : units >= 1 ? 4 : 6;
	return units.toLocaleString("en-US", {
		minimumFractionDigits: 0,
		maximumFractionDigits: maxDigits,
	});
}
