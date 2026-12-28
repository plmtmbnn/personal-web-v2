import { describe, expect, it } from "vitest";
import { getClientIp } from "../client-ip";
import { isCronAuthorized } from "../cron-auth";

describe("getClientIp", () => {
	it("prefers x-real-ip over spoofed x-forwarded-for", () => {
		const req = new Request("https://example.com", {
			headers: {
				"x-real-ip": "203.0.113.10",
				"x-forwarded-for": "1.1.1.1, 2.2.2.2",
			},
		});
		expect(getClientIp(req)).toBe("203.0.113.10");
	});

	it("uses x-vercel-forwarded-for when x-real-ip is absent", () => {
		const req = new Request("https://example.com", {
			headers: {
				"x-vercel-forwarded-for": "198.51.100.7, 10.0.0.1",
				"x-forwarded-for": "1.2.3.4",
			},
		});
		expect(getClientIp(req)).toBe("198.51.100.7");
	});

	it("falls back to rightmost x-forwarded-for hop", () => {
		const req = new Request("https://example.com", {
			headers: {
				"x-forwarded-for": "1.2.3.4, 203.0.113.99",
			},
		});
		expect(getClientIp(req)).toBe("203.0.113.99");
	});
});

describe("isCronAuthorized", () => {
	it("accepts matching Bearer secret", () => {
		const req = new Request("https://example.com/api/cron", {
			headers: { authorization: "Bearer s3cr3t" },
		});
		expect(isCronAuthorized(req, "s3cr3t")).toBe(true);
	});

	it("rejects mismatched secret or missing expected secret", () => {
		const req = new Request("https://example.com/api/cron", {
			headers: { authorization: "Bearer wrong" },
		});
		expect(isCronAuthorized(req, "s3cr3t")).toBe(false);
		expect(isCronAuthorized(req, undefined)).toBe(false);
	});

	it("gates query secret fallback behind allowQuerySecret", () => {
		const req = new Request("https://example.com/api/cron?secret=s3cr3t");
		expect(isCronAuthorized(req, "s3cr3t")).toBe(false);
		expect(isCronAuthorized(req, "s3cr3t", { allowQuerySecret: true })).toBe(
			true,
		);
	});
});
