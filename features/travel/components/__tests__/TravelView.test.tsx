import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TravelView from "../View";

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
	useSearchParams: () => mockSearchParams,
}));

vi.mock("next/dynamic", () => ({
	default: () =>
		function MockPostcardModal({
			destination,
			onClose,
		}: {
			destination: { name: string } | null;
			onClose: () => void;
		}) {
			if (!destination) return null;
			return (
				<div role="dialog" aria-label={destination.name}>
					<span>{destination.name}</span>
					<button type="button" onClick={onClose}>
						Close
					</button>
				</div>
			);
		},
}));

describe("TravelView", () => {
	beforeEach(() => {
		mockSearchParams = new URLSearchParams();
	});

	afterEach(() => {
		cleanup();
	});

	it("renders all 4 destinations, filters by region tab with arrow keys, and clears search", async () => {
		render(<TravelView />);

		expect(
			screen.getByText("4 completed destinations across 4 countries."),
		).toBeDefined();

		const allTab = screen.getByRole("tab", { name: /All/i });
		const tablist = screen.getByRole("tablist", {
			name: "Filter destinations by region",
		});

		fireEvent.keyDown(tablist, { key: "ArrowRight" });
		const domesticTab = screen.getByRole("tab", { name: /Domestic/i });
		expect(domesticTab.getAttribute("aria-selected")).toBe("true");
		await waitFor(() => expect(screen.queryByText("Bangkok")).toBeNull());
		expect(screen.getByText("Bali")).toBeDefined();

		fireEvent.click(allTab);
		const searchInput = screen.getByRole("textbox", {
			name: "Search visited destinations",
		});
		fireEvent.change(searchInput, { target: { value: "Bangkok" } });
		await waitFor(() => expect(screen.queryByText("Bali")).toBeNull());
		expect(screen.getByText("Bangkok")).toBeDefined();

		fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
		expect(await screen.findByText("Bali")).toBeDefined();
	});

	it("opens PostcardModal automatically when ?postcard=2 is present", () => {
		mockSearchParams = new URLSearchParams("postcard=2");
		render(<TravelView />);

		expect(screen.getByRole("dialog", { name: "Bali" })).toBeDefined();
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});
