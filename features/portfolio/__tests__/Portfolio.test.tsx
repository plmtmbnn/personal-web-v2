import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PortfolioView, { PortfolioSkeleton } from "../components/View";
import PortfolioPage, { metadata } from "@/app/portfolio/page";
import { LOS_MODULES, OTHER_PROJECTS } from "../data";

describe("PortfolioView", () => {
	afterEach(() => {
		cleanup();
		document.body.style.overflow = "";
	});

	it("renders breadcrumb, derived metrics, SVG group slices, and default expanded LOS section", () => {
		render(<PortfolioView />);

		expect(
			screen.getByRole("navigation", { name: "Breadcrumb" }),
		).toBeDefined();
		expect(
			screen.getByText(String(LOS_MODULES.length + OTHER_PROJECTS.length)),
		).toBeDefined();
		expect(screen.getAllByText("54%").length).toBeGreaterThanOrEqual(2);
		expect(screen.getAllByText("46%").length).toBeGreaterThanOrEqual(1);
		expect(
			screen.getByRole("figure", { name: "Project distribution chart" }),
		).toBeDefined();
		expect(screen.getByText("Borrower Onboarding")).toBeDefined();
		expect(screen.queryByText("RELIID Super App")).toBeNull();
	});

	it("expands Notable Platforms, opens modal with dialog semantics, omits Chart.js, and restores focus on Escape", async () => {
		render(<PortfolioView />);

		fireEvent.click(
			screen.getByRole("button", { name: /Specialized Ecosystems/i }),
		);

		const investmentButton = await screen.findByRole("button", {
			name: /Investment Compass & Explorers/i,
		});
		investmentButton.focus();
		fireEvent.click(investmentButton);

		const dialog = await screen.findByRole("dialog");
		expect(dialog.getAttribute("aria-modal")).toBe("true");
		expect(document.body.style.overflow).toBe("hidden");
		expect(screen.getByText("Recharts")).toBeDefined();
		expect(screen.queryByText(/Chart\.js/)).toBeNull();

		fireEvent.keyDown(window, { key: "Escape" });

		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(document.activeElement).toBe(investmentButton);
	});

	it("closes PortfolioDetailModal via close button", async () => {
		render(<PortfolioView />);

		fireEvent.click(
			screen.getByRole("button", { name: /Borrower Onboarding/i }),
		);

		expect(await screen.findByRole("dialog")).toBeDefined();
		fireEvent.click(
			screen.getByRole("button", { name: "Close Borrower Onboarding details" }),
		);

		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("renders PortfolioSkeleton with accessible loading status", () => {
		render(<PortfolioSkeleton />);

		const status = screen.getByRole("status", { name: "Loading portfolio" });
		expect(status.getAttribute("aria-live")).toBe("polite");
	});
});

describe("PortfolioPage metadata and JSON-LD", () => {
	afterEach(() => {
		cleanup();
	});

	it("sets factual metadata keywords and emits CollectionPage + BreadcrumbList JSON-LD", () => {
		expect(String(metadata.keywords)).toContain("Relipay");
		expect(String(metadata.keywords)).toContain("SIAPPS");

		const { container } = render(<PortfolioPage />);
		const script = container.querySelector(
			'script[type="application/ld+json"]',
		);
		expect(script).not.toBeNull();

		const parsed = JSON.parse(script?.textContent ?? "{}") as {
			"@graph": Array<{
				"@type": string;
				mainEntity?: { numberOfItems: number };
			}>;
		};
		expect(parsed["@graph"].map((node) => node["@type"])).toEqual([
			"CollectionPage",
			"BreadcrumbList",
		]);
		expect(parsed["@graph"][0].mainEntity?.numberOfItems).toBe(
			LOS_MODULES.length + OTHER_PROJECTS.length,
		);
	});
});
