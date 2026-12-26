import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	checkAdmin: vi.fn(),
	redisGet: vi.fn(),
	redisSet: vi.fn(),
	redisDel: vi.fn(),
	revalidatePath: vi.fn(),
	revalidateTag: vi.fn(),
}));

vi.mock("@/features/auth/actions", () => ({ checkAdmin: mocks.checkAdmin }));
vi.mock("@/lib/core/redis", () => ({
	redis: {
		get: mocks.redisGet,
		set: mocks.redisSet,
		del: mocks.redisDel,
	},
}));
vi.mock("@/lib/core/env", () => ({
	ENV_GLOBAL: {
		STRAVA_CLIENT_ID: "client-id",
		STRAVA_CLIENT_SECRET: "client-secret",
		NEXT_PUBLIC_SITE_URL: "https://polmatambunan.my.id",
	},
}));
vi.mock("next/cache", () => ({
	revalidatePath: mocks.revalidatePath,
	revalidateTag: mocks.revalidateTag,
}));

import { GET } from "./route";

describe("GET /api/strava/callback", () => {
	const originalFetch = global.fetch;

	beforeEach(() => {
		vi.resetAllMocks();
		global.fetch = vi.fn();
	});

	afterAll(() => {
		global.fetch = originalFetch;
	});

	it("rejects unauthenticated requests before token exchange", async () => {
		mocks.checkAdmin.mockResolvedValue(false);
		const res = await GET(
			new Request(
				"https://polmatambunan.my.id/api/strava/callback?code=abc&scope=activity:read_all&state=s1",
			),
		);

		expect(res.status).toBe(307);
		expect(res.headers.get("location")).toContain("error=unauthorized");
		expect(global.fetch).not.toHaveBeenCalled();
	});

	it("rejects missing or mismatched OAuth state", async () => {
		mocks.checkAdmin.mockResolvedValue(true);
		mocks.redisGet.mockResolvedValue(null);

		const res = await GET(
			new Request(
				"https://polmatambunan.my.id/api/strava/callback?code=abc&scope=activity:read_all&state=bad",
			),
		);

		expect(res.status).toBe(307);
		expect(res.headers.get("location")).toContain("error=invalid_state");
		expect(global.fetch).not.toHaveBeenCalled();
	});

	it("exchanges code and revalidates both strava-runs and strava-stats when state matches", async () => {
		mocks.checkAdmin.mockResolvedValue(true);
		mocks.redisGet.mockResolvedValue("1");
		vi.mocked(global.fetch).mockResolvedValue({
			ok: true,
			json: async () => ({
				access_token: "a1",
				refresh_token: "r1",
				expires_at: 9999999999,
				athlete: { id: 123 },
			}),
		} as Response);

		const res = await GET(
			new Request(
				"https://polmatambunan.my.id/api/strava/callback?code=abc&scope=activity:read_all&state=good",
			),
		);

		expect(res.status).toBe(307);
		expect(res.headers.get("location")).toContain("success=true");
		expect(mocks.redisDel).toHaveBeenCalledWith("strava:oauth:state:good");
		expect(mocks.redisSet).toHaveBeenCalled();
		expect(mocks.revalidateTag).toHaveBeenCalledWith("strava-runs", {
			expire: 0,
		});
		expect(mocks.revalidateTag).toHaveBeenCalledWith("strava-stats", {
			expire: 0,
		});
	});
});
