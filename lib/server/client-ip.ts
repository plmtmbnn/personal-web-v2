export function getClientIp(request: Request): string {
	const realIp = request.headers.get("x-real-ip")?.trim();
	if (realIp) return realIp;

	const vercelIp = request.headers.get("x-vercel-forwarded-for")?.trim();
	if (vercelIp) return vercelIp.split(",")[0].trim();

	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) {
		const hops = forwarded
			.split(",")
			.map((hop) => hop.trim())
			.filter(Boolean);
		if (hops.length > 0) return hops[hops.length - 1];
	}

	return "127.0.0.1";
}
