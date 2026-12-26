"use server";

import type { CryptoExitReason, CryptoPick } from "../types";
import {
	type CryptoPickInput,
	closeCryptoPickImpl,
	deleteCryptoPickImpl,
	listCryptoPicksImpl,
	saveCryptoPickImpl,
} from "./cryptopicks";

export async function listCryptoPicksAction(): Promise<{
	picks: CryptoPick[];
	isAdmin: boolean;
	error?: string;
}> {
	return listCryptoPicksImpl();
}

export async function saveCryptoPickAction(input: CryptoPickInput): Promise<{
	pick?: CryptoPick;
	error?: string;
}> {
	return saveCryptoPickImpl(input);
}

export async function closeCryptoPickAction(input: {
	id: string;
	exitPrice: number;
	exitReason: CryptoExitReason;
}): Promise<{ pick?: CryptoPick; error?: string }> {
	return closeCryptoPickImpl(input);
}

export async function deleteCryptoPickAction(
	id: string,
): Promise<{ ok: boolean; error?: string }> {
	return deleteCryptoPickImpl(id);
}
