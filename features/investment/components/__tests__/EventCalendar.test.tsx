import { describe, expect, it } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import EventCalendar from "../EventCalendar";
import {
	getWeekdayDistance,
	getUpcomingEvents,
	getCriticalPreAlerts,
	type MacroCalendarEvent,
} from "../../data/events";

describe("EventCalendar Component", () => {
	it("renders calendar catalysts header and default active events", () => {
		const { container } = render(<EventCalendar />);

		expect(container.textContent).toContain("Market calendar");
		expect(container.textContent).toContain("All events");
		expect(container.textContent).toContain("Indonesia (IDX)");
		expect(container.textContent).toContain("Crypto");
		expect(container.textContent).toContain("US & Fed");
	});

	it("filters events by market when filter pill is clicked", () => {
		const { getByText, container } = render(<EventCalendar />);

		const cryptoFilter = getByText("Crypto");
		fireEvent.click(cryptoFilter);

		// Component renders filtered list without crashing
		expect(container.textContent).toContain("Market calendar");
	});

	it("strictly adheres to the Anti-Middot Mandate and accessibility standards", () => {
		const { container } = render(<EventCalendar />);

		// Strictly forbid '•' or '·' anywhere in the rendered calendar
		expect(container.textContent).not.toContain("•");
		expect(container.textContent).not.toContain("·");

		// Filter group accessibility
		const filterGroup = container.querySelector(
			'fieldset[aria-label="Filter catalysts by market"]',
		);
		expect(filterGroup).not.toBeNull();
		const allButton = filterGroup?.querySelector('button[aria-pressed="true"]');
		expect(allButton?.textContent).toContain("All events");
	});

	it("calculates weekday distance correctly skipping weekends", () => {
		// Monday to Thursday = 3 weekdays
		expect(getWeekdayDistance("2026-10-15", "2026-10-12")).toBe(3);

		// Friday to Monday = 1 weekday
		expect(getWeekdayDistance("2026-10-19", "2026-10-16")).toBe(1);

		// Friday to Wednesday = 3 weekdays
		expect(getWeekdayDistance("2026-10-21", "2026-10-16")).toBe(3);

		// Same day = 0 weekdays
		expect(getWeekdayDistance("2026-10-15", "2026-10-15")).toBe(0);

		// Past date = null
		expect(getWeekdayDistance("2026-10-10", "2026-10-15")).toBeNull();
	});

	it("identifies Critical catalysts within H-3 weekday window", () => {
		const mockEvents: MacroCalendarEvent[] = [
			{
				id: "bi-rdg-test",
				date: "2026-10-15", // Thursday
				title: "Bank Indonesia RDG Rate Decision",
				market: "ID",
				impact: "Critical",
				notes: "BI rate decision.",
				verified: true,
				source: "https://www.bi.go.id",
			},
			{
				id: "msci-test",
				date: "2026-10-15",
				title: "MSCI Rebalance",
				market: "ID",
				impact: "High", // High, not Critical
				notes: "Passive flow.",
			},
			{
				id: "future-fomc",
				date: "2026-10-29", // > 3 weekdays away
				title: "FOMC Meeting",
				market: "US",
				impact: "Critical",
				notes: "Fed rate.",
			},
		];

		// Base date: Monday Oct 12 (3 weekdays until Oct 15)
		const baseDate = new Date("2026-10-12T04:00:00Z");
		const preAlerts = getCriticalPreAlerts(mockEvents, baseDate);

		expect(preAlerts).toHaveLength(1);
		expect(preAlerts[0].event.id).toBe("bi-rdg-test");
		expect(preAlerts[0].weekdaysLeft).toBe(3);
		expect(preAlerts[0].badgeText).toBe("H-3 Weekdays");
		expect(preAlerts[0].marketImpact).toContain("IHSG");
	});
});

it("uses the published December FOMC date and excludes estimated recurrence alerts", () => {
	const events = getUpcomingEvents(
		30,
		undefined,
		new Date("2026-12-01T12:00:00Z"),
	);
	const decision = events.find((event) => event.id === "fomc-2026-12")!;
	expect(decision.date).toBe("2026-12-09");
	expect(decision.scheduledAt).toBe("2026-12-09T19:00:00Z");
	expect(decision.source).toContain("federalreserve.gov");
	const alerts = getCriticalPreAlerts(events, new Date("2026-12-07T12:00:00Z"));
	expect(alerts.map((alert) => alert.event.id)).toEqual([
		decision.id,
		"us-cpi-2026-12",
	]);
	expect(
		getCriticalPreAlerts(
			events.filter((event) => !event.verified),
			new Date("2026-12-09T12:00:00Z"),
		),
	).toEqual([]);
	expect(
		getCriticalPreAlerts([decision], new Date("2026-12-09T19:01:00Z")),
	).toEqual([]);
	const midnight = getUpcomingEvents(
		30,
		undefined,
		new Date("2026-12-09T18:00:00Z"),
	);
	expect(midnight.some((event) => event.id === decision.id)).toBe(true);
});

it("renders Jakarta WIB date in critical pre-alert cards when scheduledAt crosses midnight", () => {
	const { container } = render(
		<EventCalendar assessmentTime="2026-12-08T12:00:00Z" />,
	);
	expect(container.textContent).toContain("2026-12-10 / US");
});
