import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import AdventuresPage, { metadata } from "@/app/adventures/page";
import AdventuresLanding, { AdventuresSkeleton } from "../components/View";

afterEach(() => {
	cleanup();
});

describe("Adventures & Journeys hub", () => {
	it("aligns route metadata title and description with page content", () => {
		const titleObj = metadata.title as { absolute?: string };
		expect(titleObj.absolute).toBe("Adventures & Journeys | Polma Tambunan");
		expect(metadata.description).toContain("Strava running logs");
		expect(metadata.description).not.toContain("intersection of endurance");
	});

	it("renders breadcrumb, h1 override, derived PB/travel data, and JSON-LD without opacity-0 blocks", () => {
		const { container } = render(<AdventuresPage />);

		const jsonLdScript = container.querySelector(
			'script[type="application/ld+json"]',
		);
		expect(jsonLdScript?.textContent).toContain("CollectionPage");
		expect(jsonLdScript?.textContent).toContain("BreadcrumbList");

		expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();

		const h1 = screen.getByRole("heading", { level: 1 });
		expect(h1.textContent).toBe("Adventures & Journeys");
		expect(h1.className).toContain("text-2xl!");

		expect(screen.getAllByText("65.9 km").length).toBeGreaterThanOrEqual(1);
		expect(screen.getAllByText("4 Cities").length).toBeGreaterThanOrEqual(1);
		expect(screen.getByText("Postcard PNG Export")).toBeTruthy();
		expect(screen.queryByText("Polaroid Export")).toBeNull();
	});

	it("uses overflow-x-clip and keeps decorative icons minimal", () => {
		const { container: view } = render(<AdventuresLanding />);
		expect(view.querySelector("main")?.className).toContain("overflow-x-clip");
		expect(view.querySelectorAll("svg").length).toBeLessThanOrEqual(5);

		const { container: skel } = render(<AdventuresSkeleton />);
		expect(skel.querySelector("main")?.className).toContain("overflow-x-clip");
	});
});
