import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import WorkExperience, { WorkExperienceSkeleton } from "../components/View";
import WorkExperiencePage, { metadata } from "@/app/work-experience/page";
import { EXPERIENCES, HONORS } from "../data";
import { EXPERIENCE_YEAR } from "@/lib/shared/constants";

describe("WorkExperience", () => {
	afterEach(() => {
		cleanup();
		document.body.style.overflow = "";
	});

	it("renders breadcrumb, derived metrics, all companies, and clipped responsibility hint", () => {
		render(<WorkExperience />);

		expect(
			screen.getByRole("navigation", { name: "Breadcrumb" }),
		).toBeDefined();
		expect(screen.getByText(`${EXPERIENCE_YEAR}+`)).toBeDefined();
		expect(screen.getByText(String(EXPERIENCES.length))).toBeDefined();
		expect(screen.getByText(String(HONORS.length))).toBeDefined();

		for (const exp of EXPERIENCES) {
			expect(
				screen.getByRole("heading", { level: 2, name: exp.company }),
			).toBeDefined();
		}

		expect(
			screen.getAllByText("+1 more responsibility in full details").length,
		).toBe(2);
	});

	it("opens ExperienceDetailModal, shows hidden details, traps dialog semantics, and restores focus on Escape", async () => {
		render(<WorkExperience />);

		const trigger = screen.getByRole("button", {
			name: "Deep dive into RELIID",
		});
		trigger.focus();
		fireEvent.click(trigger);

		const dialog = await screen.findByRole("dialog");
		expect(dialog.getAttribute("aria-modal")).toBe("true");
		expect(document.body.style.overflow).toBe("hidden");
		expect(
			screen.getByText(
				/Relipay, an embedded payment system connected to SALDOMU/,
			),
		).toBeDefined();

		fireEvent.keyDown(window, { key: "Escape" });

		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(document.activeElement).toBe(trigger);
	});

	it("closes ExperienceDetailModal via close button", async () => {
		render(<WorkExperience />);

		fireEvent.click(
			screen.getByRole("button", { name: "Deep dive into Finsoft" }),
		);

		expect(await screen.findByRole("dialog")).toBeDefined();
		fireEvent.click(
			screen.getByRole("button", { name: "Close Finsoft details" }),
		);

		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("renders WorkExperienceSkeleton with accessible loading status", () => {
		render(<WorkExperienceSkeleton />);

		const status = screen.getByRole("status", {
			name: "Loading work experience",
		});
		expect(status.getAttribute("aria-live")).toBe("polite");
	});
});

describe("WorkExperiencePage metadata and JSON-LD", () => {
	afterEach(() => {
		cleanup();
	});

	it("uses dynamic EXPERIENCE_YEAR, avoids Java keyword, and emits ProfilePage + BreadcrumbList JSON-LD", () => {
		expect(metadata.description).toContain(`${EXPERIENCE_YEAR} years`);
		expect(String(metadata.keywords)).not.toContain("Java");

		const { container } = render(<WorkExperiencePage />);
		const script = container.querySelector(
			'script[type="application/ld+json"]',
		);
		expect(script).not.toBeNull();

		const parsed = JSON.parse(script?.textContent ?? "{}") as {
			"@graph": Array<{ "@type": string }>;
		};
		expect(parsed["@graph"].map((node) => node["@type"])).toEqual([
			"ProfilePage",
			"BreadcrumbList",
		]);
	});
});
