import { timingSafeEqual } from "node:crypto";

function secretsMatch(provided: string, expected: string): boolean {
	const a = Buffer.from(provided);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function isCronAuthorized(
	request: Request,
	expectedSecret: string | undefined,
	options?: { allowQuerySecret?: boolean },
): boolean {
	if (!expectedSecret) return false;

	const authHeader = request.headers.get("authorization");
	if (authHeader?.startsWith("Bearer ")) {
		const token = authHeader.slice(7).trim();
		return secretsMatch(token, expectedSecret);
	}

	if (options?.allowQuerySecret) {
		const querySecret = new URL(request.url).searchParams.get("secret");
		if (querySecret) return secretsMatch(querySecret, expectedSecret);
	}

	return false;
}
