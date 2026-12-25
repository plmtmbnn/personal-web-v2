import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchBitcoinMvrv } from "../onchain";

describe("fetchBitcoinMvrv", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it("successfully fetches MVRV ratio from CoinMetrics primary and returns latest data point", async () => {
		const mockResponse = {
			data: [
				{
					asset: "btc",
					time: "2026-12-23T00:00:00.000000000Z",
					CapMVRVCur: "1.48",
				},
				{
					asset: "btc",
					time: "2026-12-24T00:00:00.000000000Z",
					CapMVRVCur: "1.53",
				},
			],
		};

		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => mockResponse,
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await fetchBitcoinMvrv({ fresh: true, revalidate: 21600 });

		expect(result).toBe(1.53);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const requestedUrl = fetchMock.mock.calls[0][0] as string;
		expect(requestedUrl).toContain("community-api.coinmetrics.io");
		expect(requestedUrl).toContain("CapMVRVCur");
	});

	it("falls back to Blockchain.info endpoints when CoinMetrics fails", async () => {
		const mockResponse = {
			status: "ok",
			values: [{ x: 1791200000, y: 1.62 }],
		};

		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce({
				ok: false,
				status: 503,
			})
			.mockResolvedValueOnce({
				ok: false,
				status: 404,
			})
			.mockResolvedValueOnce({
				ok: true,
				json: async () => mockResponse,
			});
		vi.stubGlobal("fetch", fetchMock);

		const result = await fetchBitcoinMvrv({ fresh: true, revalidate: 21600 });

		expect(result).toBe(1.62);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(fetchMock.mock.calls[1][0]).toContain("metadata=false");
		expect(fetchMock.mock.calls[2][0]).toContain("timespan=30days");
	});

	it("returns null if all endpoints fail or return empty values", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ data: [], values: [] }),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await fetchBitcoinMvrv({ fresh: true, revalidate: 21600 });

		expect(result).toBeNull();
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it("returns null on fetch error / network exception", async () => {
		const fetchMock = vi.fn().mockRejectedValue(new Error("Network failure"));
		vi.stubGlobal("fetch", fetchMock);

		const result = await fetchBitcoinMvrv({ fresh: true, revalidate: 21600 });

		expect(result).toBeNull();
	});

	it.skipIf(process.env.LIVE_NETWORK_TESTS !== "1")(
		"fetches live MVRV data from blockchain.info directly",
		async () => {
			vi.unstubAllGlobals();
			const result = await fetchBitcoinMvrv({ fresh: true, revalidate: 21600 });
			expect(result).not.toBeNull();
			expect(typeof result).toBe("number");
			expect(result!).toBeGreaterThan(0.5);
			expect(result!).toBeLessThan(10);
		},
	);
});
