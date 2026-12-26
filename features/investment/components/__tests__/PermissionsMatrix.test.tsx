import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import PermissionsMatrix from "../PermissionsMatrix";
import type { PermissionsMatrixData } from "../../types";

const mockPermissions: PermissionsMatrixData = {
	ihsg: {
		scalp: {
			status: "not_allowed",
			label: "Not Allowed",
			reason: "Bearish trend",
		},
		swing: {
			status: "selective",
			label: "Selective Only",
			reason: "Only on oversold pullbacks",
		},
		dca: {
			status: "allowed",
			label: "Permitted",
			reason: "Disciplined value accumulation",
		},
		maxExposure: "20% equity cap",
	},
	crypto: {
		scalp: {
			status: "allowed",
			label: "Permitted",
			reason: "High volatility regime",
		},
		swing: {
			status: "allowed",
			label: "Permitted",
			reason: "Clear upward trend",
		},
		dca: {
			status: "allowed",
			label: "Permitted",
			reason: "Monthly tranche",
		},
		maxExposure: "15% total portfolio",
	},
	altcoins: {
		scalp: {
			status: "not_allowed",
			label: "Gated",
			reason: "BTC dominance > 54%",
		},
		swing: {
			status: "not_allowed",
			label: "Gated",
			reason: "BTC dominance > 54%",
		},
		dca: {
			status: "not_allowed",
			label: "Forbidden",
			reason: "Altcoins strictly non-DCA",
		},
		maxExposure: "0% (Hard Lock)",
	},
	ihsgSectorGates: ["Consumer Non-Cyclicals", "Healthcare"],
	globalStressActive: false,
	summaryNotes: ["Selective market environment"],
};

describe("PermissionsMatrix Component", () => {
	it("keeps sector notes collapsed and preserves restrictions in both layouts", () => {
		const { container } = render(
			<PermissionsMatrix
				permissions={{
					...mockPermissions,
					ihsgSectorGates: [
						"STRICT AVOID: Heavy importers (Weak IDR pressure)",
						"BREADTH GATE: 3/6 sectors above 50D MA",
						"Provider note: keep the original wording",
					],
				}}
			/>,
		);
		const disclosures = container.querySelectorAll("details");
		expect(disclosures).toHaveLength(2);
		for (const disclosure of disclosures) {
			expect(disclosure.open).toBe(false);
			const summary = disclosure.querySelector("summary")!;
			expect(summary.textContent).toContain("Sector notes");
			expect(summary.textContent).toContain("(3)");
			fireEvent.click(summary);
			expect(disclosure.open).toBe(true);
			expect(disclosure.textContent).toContain(
				"Heavy importers (Weak IDR pressure)",
			);
			expect(disclosure.textContent).toContain("Market breadth");
			expect(disclosure.textContent).toContain("3/6 sectors above 50D MA");
			expect(disclosure.textContent).toContain(
				"Provider note: keep the original wording",
			);
			expect(disclosure.textContent).not.toContain("STRICT AVOID:");
		}
	});

	it("renders permissions matrix table and rows", () => {
		const { container } = render(
			<PermissionsMatrix permissions={mockPermissions} />,
		);

		expect(container.textContent).toContain("Trading limits");
		expect(container.textContent).toContain("IHSG");
		expect(container.textContent).toContain("Crypto");
		expect(container.textContent).toContain("Altcoins");
		expect(container.textContent).toContain("20% equity cap");
		expect(container.textContent).toContain("0% (Hard Lock)");
	});

	it("renders capital preservation banner when globalStressActive is true", () => {
		const stressPermissions: PermissionsMatrixData = {
			...mockPermissions,
			globalStressActive: true,
		};

		const { container } = render(
			<PermissionsMatrix permissions={stressPermissions} />,
		);

		expect(container.textContent).toContain("Capital protection active");
		expect(container.textContent).toContain("No new margin or leverage");
		expect(container.textContent).toContain("Hold SBN or cash");
	});

	it("does not render capital preservation banner when globalStressActive is false", () => {
		const { container } = render(
			<PermissionsMatrix permissions={mockPermissions} />,
		);

		expect(container.textContent).not.toContain("Capital protection active");
	});

	it("renders advisory correlation guard when correlationWarning is present", () => {
		const { container } = render(
			<PermissionsMatrix
				permissions={{
					...mockPermissions,
					correlationWarning:
						"Both IHSG and Crypto are Risk-On. Keep combined tactical swing exposure within 15-20%.",
				}}
			/>,
		);

		expect(container.textContent).toContain("Correlation guard");
		expect(container.textContent).toContain("15-20%");
	});

	it("translates FAVORED and SAFE-HAVEN BID sector gate prefixes", () => {
		const gatedPermissions: PermissionsMatrixData = {
			...mockPermissions,
			ihsgSectorGates: [
				"FAVORED: Energy & Metals (safe-haven tailwind).",
				"SAFE-HAVEN BID: Healthcare defensives holding steady.",
				"STRICT AVOID: Rate-sensitive property developers.",
			],
		};

		const { container } = render(
			<PermissionsMatrix permissions={gatedPermissions} />,
		);

		expect(container.textContent).toContain("Favored");
		expect(container.textContent).toContain("Safe-haven bid");
		expect(container.textContent).toContain("Avoid");
		expect(container.textContent).not.toContain("FAVORED:");
		expect(container.textContent).not.toContain("SAFE-HAVEN BID:");
	});
});
