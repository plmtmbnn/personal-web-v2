/**
 * Sanitize redirect path to prevent open redirect vulnerabilities.
 * Allows only internal paths matching known admin routes.
 */
export function sanitizeRedirectPath(path: string): string {
	const defaultPath = "/admin";

	if (
		!path?.startsWith("/") ||
		path.startsWith("//") ||
		/[\r\n\\]/.test(path) ||
		path.includes("#")
	) {
		return defaultPath;
	}

	let parsed: URL;
	try {
		parsed = new URL(path, "http://localhost");
	} catch {
		return defaultPath;
	}

	if (parsed.hostname !== "localhost" || parsed.hash) {
		return defaultPath;
	}

	const rawPathOnly = path.split("?")[0];
	if (rawPathOnly.includes("..")) {
		return defaultPath;
	}

	const adminRoutePatterns = [
		/^\/admin(\/.*)?$/,
		/^\/tasks(\/.*)?$/,
		/^\/adventures\/running$/,
		/^\/utils\/[^/]+\/admin$/,
	];

	if (!adminRoutePatterns.some((pattern) => pattern.test(parsed.pathname))) {
		return defaultPath;
	}

	return `${parsed.pathname}${parsed.search}`;
}
