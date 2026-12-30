"use client";

import { useState } from "react";
import {
	CalendarDays,
	AlertTriangle,
	Compass,
	ShieldAlert,
} from "lucide-react";
import {
	getUpcomingEvents,
	getCriticalPreAlerts,
	getWeekdayDistance,
	getJakartaDateString,
	type MarketTarget,
} from "../data/events";
import type { CompassOutput } from "../types";
import { getActiveSeasonality } from "../data/seasonality";

export default function EventCalendar({
	assessment,
	assessmentTime,
}: {
	assessment?: CompassOutput | null;
	assessmentTime?: string;
}) {
	const [selectedMarket, setSelectedMarket] = useState<MarketTarget | "All">(
		"All",
	);

	const timestamp = assessment?.evaluatedAt ?? assessmentTime;
	const asOf = timestamp ? new Date(timestamp) : new Date();
	const allUpcomingEvents =
		assessment?.upcomingEvents ?? getUpcomingEvents(40, undefined, asOf);
	const activeEvents = allUpcomingEvents
		.filter(
			(event) => selectedMarket === "All" || event.market === selectedMarket,
		)
		.slice(0, 6);
	const activeSeasons =
		assessment?.activeSeasonality ?? getActiveSeasonality(asOf);
	const criticalPreAlerts =
		assessment?.criticalPreAlerts ??
		getCriticalPreAlerts(allUpcomingEvents, asOf);

	const filters: Array<{ id: MarketTarget | "All"; label: string }> = [
		{ id: "All", label: "All events" },
		{ id: "ID", label: "Indonesia (IDX)" },
		{ id: "Crypto", label: "Crypto" },
		{ id: "US", label: "US & Fed" },
	];

	return (
		<div className="space-y-4">
			<div>
				<h2 className="text-xl font-bold text-slate-900 tracking-tight">
					Market calendar
				</h2>
				<p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
					High-impact macroeconomic dates, seasonal context and imminent
					catalysts.
				</p>
			</div>

			{assessment?.calendarNote && (
				<p className="text-xs text-amber-800">{assessment.calendarNote}</p>
			)}
			{/* Unified Calendar Card */}
			<div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-7 space-y-6">
				{/* Critical Catalyst Soft Pre-Alert Banner (H-3 Weekday Window) */}
				{criticalPreAlerts.length > 0 && (
					<div className="space-y-3.5 pb-6 border-b border-slate-100">
						<div className="flex min-w-0 items-start gap-2.5">
							<ShieldAlert
								aria-hidden="true"
								className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
							/>
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<h3 className="text-sm font-semibold text-slate-900 tracking-tight">
										Events this week
									</h3>
									<span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-900">
										Next 3 business days
									</span>
								</div>
								<p className="text-xs text-slate-500 mt-0.5">
									High-impact releases that historically move IHSG and Crypto.
									Size conservatively and avoid excess leverage.
								</p>
							</div>
						</div>

						<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
							{criticalPreAlerts.map((pa) => (
								<div
									key={pa.event.id}
									className={`p-4 rounded-2xl border space-y-2 ${
										pa.urgency === "imminent"
											? "bg-rose-50/45 border-rose-200/80"
											: "bg-amber-50/45 border-amber-200/80"
									}`}
								>
									<div className="flex items-center justify-between gap-2">
										<span
											className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
												pa.urgency === "imminent"
													? "bg-rose-100/80 text-rose-900"
													: "bg-amber-100/80 text-amber-900"
											}`}
										>
											{pa.badgeText}
										</span>
										<span className="text-xs font-medium text-slate-600 tabular-nums">
											{pa.event.scheduledAt
												? getJakartaDateString(new Date(pa.event.scheduledAt))
												: pa.event.date}{" "}
											/ {pa.event.market}
										</span>
									</div>

									<h4 className="text-sm font-semibold text-slate-900 leading-snug">
										{pa.event.title}
									</h4>
									<p className="text-xs text-slate-700 leading-relaxed">
										{pa.marketImpact}
									</p>
								</div>
							))}
						</div>
					</div>
				)}

				{/* Active Seasonality Strip */}
				{activeSeasons.length > 0 && (
					<div className="space-y-2 pb-6 border-b border-slate-100">
						<div className="flex items-center gap-2">
							<Compass
								aria-hidden="true"
								className="w-4 h-4 text-emerald-700"
							/>
							<h3 className="text-sm font-semibold text-slate-900">
								Seasonal context
							</h3>
						</div>

						<div className="divide-y divide-slate-100">
							{activeSeasons.map((season) => (
								<div
									key={season.id}
									className="py-3 first:pt-1.5 last:pb-0 space-y-1.5"
								>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<h4 className="text-sm font-semibold text-slate-900">
											{season.title}
										</h4>
										<span className="text-xs font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md">
											{season.status}
										</span>
									</div>
									<p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
										{season.description}
									</p>
									<p className="text-xs leading-relaxed text-slate-700 max-w-3xl">
										<span className="font-semibold text-emerald-800">
											Trading context:
										</span>{" "}
										{season.tacticalPlay}
									</p>
								</div>
							))}
						</div>
					</div>
				)}

				{/* Macro Calendar Header & Filter Pills */}
				<div className="space-y-4">
					<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div className="flex items-center gap-2">
							<CalendarDays
								aria-hidden="true"
								className="w-4 h-4 text-slate-700 shrink-0"
							/>
							<div>
								<h3 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">
									Upcoming catalysts
								</h3>
								<p className="text-xs text-slate-500">
									Scheduled policy meetings and market milestones
								</p>
							</div>
						</div>

						{/* Filter Pills */}
						<fieldset
							aria-label="Filter catalysts by market"
							className="min-w-0 border-0 p-0 m-0 flex flex-wrap items-center gap-1.5"
						>
							{filters.map((f) => (
								<button
									type="button"
									key={f.id}
									onClick={() => setSelectedMarket(f.id)}
									aria-pressed={selectedMarket === f.id}
									className={`min-h-11 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
										selectedMarket === f.id
											? "bg-slate-900 text-white"
											: "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
									}`}
								>
									{f.label}
								</button>
							))}
						</fieldset>
					</div>

					{/* Events List */}
					<ul className="divide-y divide-slate-100">
						{activeEvents.map((ev) => {
							const displayDate = ev.scheduledAt
								? getJakartaDateString(new Date(ev.scheduledAt))
								: ev.date;
							const [y, m, d] = displayDate.split("-").map(Number);
							const dateObj = new Date(Date.UTC(y, m - 1, d));
							const monthStr = dateObj.toLocaleString("en-US", {
								month: "short",
								timeZone: "UTC",
							});
							const dayStr = d;
							const weekdayDist = getWeekdayDistance(
								displayDate,
								getJakartaDateString(asOf),
							);
							const isImminentCritical =
								ev.verified &&
								ev.impact === "Critical" &&
								weekdayDist !== null &&
								weekdayDist <= 3;

							return (
								<li
									key={ev.id}
									className={`flex items-start gap-4 py-3.5 first:pt-1 last:pb-0 ${
										isImminentCritical
											? "-mx-2 rounded-xl bg-amber-50/45 px-2 my-1"
											: ""
									}`}
								>
									<div className="flex w-11 shrink-0 flex-col items-center pt-0.5 text-center tabular-nums">
										<span className="text-xs font-medium text-slate-500">
											{monthStr}
										</span>
										<span className="text-lg font-bold text-slate-900 leading-tight">
											{dayStr}
										</span>
									</div>

									<div className="flex-1 min-w-0 space-y-1">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<h4 className="min-w-0 text-sm font-semibold text-slate-900 break-words">
												{ev.title}
											</h4>
											{isImminentCritical ? (
												<span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold bg-amber-100/80 text-amber-900 px-2 py-0.5 rounded-md">
													<AlertTriangle
														aria-hidden="true"
														className="w-3 h-3 text-amber-800"
													/>
													{weekdayDist === 0
														? "H-0 (Today)"
														: `H-${weekdayDist}d Critical`}
												</span>
											) : ev.verified && ev.impact === "Critical" ? (
												<span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold bg-rose-50 text-rose-800 px-2 py-0.5 rounded-md">
													<AlertTriangle
														aria-hidden="true"
														className="w-3 h-3 text-rose-700"
													/>
													Critical
												</span>
											) : (
												<span className="shrink-0 text-xs font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
													{ev.verified ? `Verified ${ev.impact}` : "Estimated"}
												</span>
											)}
										</div>
										<p className="text-xs text-slate-600 leading-relaxed break-words">
											{ev.notes}
										</p>
										{(ev.scheduledAt || ev.source || !ev.verified) && (
											<div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-slate-500 tabular-nums">
												{ev.scheduledAt && (
													<span>
														{new Date(ev.scheduledAt).toLocaleString("en-GB", {
															timeZone: "Asia/Jakarta",
															dateStyle: "medium",
															timeStyle: "short",
														})}{" "}
														WIB
													</span>
												)}
												{!ev.verified && <span>Estimated recurrence</span>}
												{ev.source && (
													<a
														href={ev.source}
														target="_blank"
														rel="noopener noreferrer"
														className="inline-flex min-h-11 items-center font-medium text-slate-700 hover:text-slate-900 underline underline-offset-2"
													>
														Official source
													</a>
												)}
											</div>
										)}
									</div>
								</li>
							);
						})}
					</ul>
				</div>
			</div>
		</div>
	);
}
