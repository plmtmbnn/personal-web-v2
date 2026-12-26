import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getCachedAthleteStats: vi.fn(),
}));

vi.mock("@/services/strava/service", () => ({
	getCachedAthleteStats: mocks.getCachedAthleteStats,
}));

vi.mock("next/image", () => ({
	default: ({
		priority: _priority,
		alt,
		...props
	}: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => (
		<img alt={alt ?? ""} {...props} />
	),
	getImageProps: ({
		src,
		alt,
		fill: _fill,
		priority: _priority,
		...rest
	}: {
		src: string;
		alt?: string;
		fill?: boolean;
		priority?: boolean;
		sizes?: string;
	}) => ({
		props: {
			src,
			srcSet: `${src} 1x`,
			alt: alt ?? "",
			...rest,
		},
	}),
}));

import { metadata } from "@/app/page";
import HomeSkeleton from "../components/HomeSkeleton";
import HomeView from "../components/HomeView";

afterEach(() => {
	cleanup();
});

describe("Home feature", () => {
	it("sets non-duplicated root page title metadata", () => {
		const titleObj = metadata.title as { absolute?: string };
		expect(titleObj.absolute).toBe(
			"Software Engineer & Distance Runner | Polma Tambunan",
		);
	});

	it("renders valid <dl> term-before-description pairs, formatted km, and non-clipped layout", () => {
		const { container } = render(
			<HomeView initialRunningKm={1250} runningYear={2026} />,
		);

		const main = container.querySelector("main");
		expect(main?.className).not.toContain("lg:overflow-hidden");

		const h1 = screen.getByRole("heading", { level: 1 });
		expect(h1.className).toContain("lg:text-6xl!");

		const dl = container.querySelector("dl");
		const groups = dl?.querySelectorAll(":scope > div") ?? [];
		expect(groups).toHaveLength(3);
		for (const group of groups) {
			expect(group.firstElementChild?.tagName).toBe("DT");
			expect(group.lastElementChild?.tagName).toBe("DD");
		}

		expect(screen.getByText("1,250")).toBeTruthy();
		expect(screen.getByText("Kilometers run in 2026")).toBeTruthy();
	});

	it("renders --- fallback when Strava stats are unavailable and matches skeleton avatar shape", () => {
		render(<HomeView initialRunningKm={null} runningYear={2026} />);
		expect(screen.getByText("---")).toBeTruthy();

		const { container: skel } = render(<HomeSkeleton />);
		expect(skel.querySelector(".rounded-full")).toBeTruthy();
	});
});
