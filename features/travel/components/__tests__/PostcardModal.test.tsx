import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Destination } from "../../types";
import PostcardModal from "../PostcardModal";

vi.mock("next/font/google", () => ({
	Caveat: () => ({ variable: "--font-caveat" }),
}));

vi.mock("../../hooks/usePostcardActions", () => ({
	usePostcardActions: () => ({
		handleCopy: vi.fn(),
		handleDownload: vi.fn(),
		handleCopyLink: vi.fn(),
		isCopying: false,
		isDownloading: false,
		isCopied: false,
		isLinkCopied: false,
	}),
}));

const sampleDestination: Destination = {
	id: "6",
	name: "Bangkok",
	location: "Wat Arun & Phra Nakhon",
	country: "Thailand",
	type: "international",
	visitedDate: "2025-11",
	imageUrl: "https://example.com/bangkok.jpg",
	description: "First full marathon on first trip abroad.",
};

afterEach(() => {
	cleanup();
});

describe("PostcardModal", () => {
	it("does not trigger onClose on Escape when destination is null", () => {
		const onClose = vi.fn();
		render(<PostcardModal destination={null} onClose={onClose} />);
		fireEvent.keyDown(window, { key: "Escape" });
		expect(onClose).not.toHaveBeenCalled();
	});

	it("handles Escape close and Front/Back tablist arrow keyboard navigation when open", () => {
		const onClose = vi.fn();
		render(<PostcardModal destination={sampleDestination} onClose={onClose} />);

		const tablist = screen.getByRole("tablist", { name: "Postcard side" });
		const frontTab = screen.getByRole("tab", { name: "Front" });
		const backTab = screen.getByRole("tab", { name: "Back" });

		expect(frontTab.getAttribute("aria-selected")).toBe("true");
		fireEvent.keyDown(tablist, { key: "ArrowRight" });
		expect(backTab.getAttribute("aria-selected")).toBe("true");
		expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(
			"postcard-tab-back",
		);

		fireEvent.keyDown(window, { key: "Escape" });
		expect(onClose).toHaveBeenCalledOnce();
	});
});
