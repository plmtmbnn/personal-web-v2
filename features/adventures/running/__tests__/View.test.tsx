import {
	act,
	cleanup,
	fireEvent,
	render,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAdmin } from "@/features/auth/actions";
import type { StravaDataResult } from "@/services/strava/service";
import RunningView from "../components/View";

vi.mock("@/features/auth/actions", () => ({ checkAdmin: vi.fn() }));
vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("../components/PersonalBestsSwipeCard", () => ({
	default: () => null,
}));

const data: StravaDataResult = {
	isConfigured: true,
	hasToken: true,
	runs: [],
	stats: null,
};

beforeEach(() => {
	vi.mocked(checkAdmin).mockResolvedValue(false);
	localStorage.clear();
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
	vi.unstubAllGlobals();
});

describe("Running Performance Sync", () => {
	it("hides Sync while checking auth and ignores a local PIN claim", async () => {
		localStorage.setItem(
			"auth_pin_session",
			JSON.stringify({ authenticated: true, timestamp: Date.now() }),
		);
		const view = render(<RunningView initialData={data} />);
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledOnce());
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
	});

	it("shows Sync for an authorized login without a local PIN session", async () => {
		vi.mocked(checkAdmin).mockResolvedValue(true);
		const view = render(<RunningView initialData={data} />);
		expect(await view.findByRole("button", { name: "Sync" })).toBeDefined();
	});

	it("revalidates login events and hides Sync on logout", async () => {
		const view = render(<RunningView initialData={data} />);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledOnce());
		vi.mocked(checkAdmin).mockResolvedValue(true);
		act(() =>
			window.dispatchEvent(
				new CustomEvent("auth:state:updated", {
					detail: { authenticated: true },
				}),
			),
		);
		expect(await view.findByRole("button", { name: "Sync" })).toBeDefined();
		act(() =>
			window.dispatchEvent(
				new CustomEvent("auth:state:updated", {
					detail: { authenticated: false },
				}),
			),
		);
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
	});

	it("does not restore Sync from an auth check completed after logout", async () => {
		let resolveAuth!: (authorized: boolean) => void;
		vi.mocked(checkAdmin).mockReturnValue(
			new Promise((resolve) => {
				resolveAuth = resolve;
			}),
		);
		const view = render(<RunningView initialData={data} />);
		act(() =>
			window.dispatchEvent(
				new CustomEvent("auth:state:updated", {
					detail: { authenticated: false },
				}),
			),
		);
		await act(async () => resolveAuth(true));
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
	});

	it("fails closed when auth lookup fails or Strava is disconnected", async () => {
		vi.mocked(checkAdmin).mockRejectedValue(new Error("Network unavailable"));
		const view = render(<RunningView initialData={data} />);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledOnce());
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
		vi.mocked(checkAdmin).mockResolvedValue(true);
		fireEvent.focus(window);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledTimes(2));
		view.rerender(<RunningView initialData={{ ...data, hasToken: false }} />);
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
	});

	it("posts Sync, disables repeat clicks, and announces success", async () => {
		vi.mocked(checkAdmin).mockResolvedValue(true);
		let resolveSync!: (response: unknown) => void;
		const fetchMock = vi.fn().mockReturnValue(
			new Promise((resolve) => {
				resolveSync = resolve;
			}),
		);
		vi.stubGlobal("fetch", fetchMock);
		const view = render(<RunningView initialData={data} />);
		fireEvent.click(await view.findByRole("button", { name: "Sync" }));
		const syncing = view.getByRole("button", { name: "Syncing..." });
		expect(syncing.hasAttribute("disabled")).toBe(true);
		fireEvent.click(syncing);
		expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/strava/sync", {
			method: "POST",
		});
		await act(async () =>
			resolveSync({ ok: true, json: async () => ({ data }) }),
		);
		expect(view.getByRole("status").textContent).toContain(
			"Strava activities refreshed.",
		);
		expect(
			view.getByRole("button", { name: "Sync" }).hasAttribute("disabled"),
		).toBe(false);
	});

	it("announces expired authorization and removes Sync", async () => {
		vi.mocked(checkAdmin).mockResolvedValue(true);
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: false,
				status: 401,
				json: async () => ({ error: "Unauthorized" }),
			}),
		);
		const view = render(<RunningView initialData={data} />);
		fireEvent.click(await view.findByRole("button", { name: "Sync" }));
		expect((await view.findByRole("alert")).textContent).toContain(
			"Unauthorized",
		);
		expect(view.queryByRole("button", { name: "Sync" })).toBeNull();
	});

	it("transitions cleanly from isLoading=true to false without hook-order crashes", async () => {
		const view = render(<RunningView initialData={data} isLoading={true} />);
		expect(
			view.getByRole("status", { name: "Loading running activities" }),
		).toBeDefined();
		view.rerender(<RunningView initialData={data} isLoading={false} />);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalled());
		expect(
			view.getByRole("heading", { level: 1, name: "Running Performance" }),
		).toBeDefined();
	});

	it("shows visitor-safe disconnected copy without admin setup prompts", async () => {
		const view = render(
			<RunningView initialData={{ ...data, hasToken: false }} />,
		);
		await waitFor(() => expect(checkAdmin).toHaveBeenCalledOnce());
		expect(view.getByText("Strava feed offline")).toBeDefined();
		expect(view.queryByText(/Connect your Strava account/i)).toBeNull();
	});
});
