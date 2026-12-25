"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { CalendarPlus, MapPin, Shield } from "lucide-react";
import type { LfcFixture } from "../types";
import { createGoogleCalendarUrl, getCountdown } from "../utils";

function Team({
	name,
	badge,
	isLiverpool,
}: {
	name: string;
	badge?: string;
	isLiverpool: boolean;
}) {
	const [imageFailed, setImageFailed] = useState(false);

	return (
		<div className="flex min-w-0 flex-col items-center gap-2.5 text-center">
			<div
				className={
					isLiverpool
						? "flex size-16 items-center justify-center rounded-2xl border border-red-200 bg-red-50 p-2 sm:size-20 sm:p-2.5"
						: "flex size-16 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:size-20 sm:p-2.5"
				}
			>
				{badge && !imageFailed ? (
					<Image
						src={badge}
						alt=""
						width={80}
						height={80}
						className="max-h-full max-w-full object-contain"
						loading="eager"
						unoptimized
						onError={() => setImageFailed(true)}
					/>
				) : (
					<Shield aria-hidden="true" className="size-8 text-slate-400" />
				)}
			</div>
			<p className="min-w-0 max-w-full break-words text-base font-bold leading-tight text-slate-900 sm:text-lg">
				{name}
			</p>
		</div>
	);
}

function CountdownUnit({ value, unit }: { value: string; unit: string }) {
	return (
		<span className="inline-flex items-baseline gap-0.5 tabular-nums">
			<span className="font-bold text-slate-900">{value}</span>
			<span className="text-xs font-medium text-slate-500">{unit}</span>
		</span>
	);
}

export default function NextMatchHero({ fixture }: { fixture: LfcFixture }) {
	const hasKickoff = Number.isFinite(Date.parse(fixture.date));
	const [countdown, setCountdown] = useState(() => getCountdown(fixture.date));

	useEffect(() => {
		if (!hasKickoff) return;
		const interval = window.setInterval(() => {
			const next = getCountdown(fixture.date);
			setCountdown(next);
			if (next.isPassed) window.clearInterval(interval);
		}, 1000);
		return () => window.clearInterval(interval);
	}, [fixture.date, hasKickoff]);

	const kickoffTime = hasKickoff
		? new Intl.DateTimeFormat("en-GB", {
				day: "numeric",
				month: "short",
				year: "numeric",
				hour: "2-digit",
				minute: "2-digit",
				timeZoneName: "short",
			}).format(new Date(fixture.date))
		: null;

	return (
		<article
			aria-label={`${fixture.homeTeam} versus ${fixture.awayTeam}`}
			className="mx-auto w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white shadow-xs"
		>
			{/* Part 1: Meta & Matchup */}
			<div className="px-5 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-7">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="min-w-0">
						<p className="text-sm font-semibold text-slate-900">
							{fixture.competition}
						</p>
						{fixture.round && (
							<p className="text-xs text-slate-600">{fixture.round}</p>
						)}
					</div>
					<span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
						{fixture.isHome ? "Home" : "Away"}
					</span>
				</div>

				<div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:mt-6 sm:gap-6">
					<Team
						name={fixture.homeTeam}
						badge={fixture.homeTeamBadge}
						isLiverpool={fixture.isHome}
					/>
					<span className="text-sm font-medium text-slate-500">vs</span>
					<Team
						name={fixture.awayTeam}
						badge={fixture.awayTeamBadge}
						isLiverpool={!fixture.isHome}
					/>
				</div>
			</div>

			{/* Part 2: Kickoff, Venue & Inline Countdown */}
			<div className="border-t border-slate-100 px-5 py-5 text-center sm:px-8 sm:py-6">
				{hasKickoff ? (
					<time
						dateTime={fixture.date}
						suppressHydrationWarning
						className="block text-xl font-bold leading-snug text-slate-900 sm:text-2xl"
					>
						{kickoffTime}
					</time>
				) : (
					<p className="text-xl font-bold text-slate-900">
						Kickoff to be confirmed
					</p>
				)}
				<p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm text-slate-600">
					<MapPin aria-hidden="true" className="size-4 shrink-0" />
					<span className="min-w-0 break-words">{fixture.stadium}</span>
				</p>

				{hasKickoff && (
					<div className="mt-4">
						{countdown.isPassed ? (
							<p className="text-sm font-medium text-slate-700">
								Kickoff passed. Use Refresh to check the next fixture.
							</p>
						) : (
							<div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl bg-slate-50 px-4 py-2 text-sm">
								<span className="text-xs font-medium text-slate-600">
									Time until kickoff
								</span>
								<div
									suppressHydrationWarning
									className="flex items-center gap-2.5 text-base"
								>
									<CountdownUnit value={String(countdown.days)} unit="d" />
									<CountdownUnit
										value={String(countdown.hours).padStart(2, "0")}
										unit="h"
									/>
									<CountdownUnit
										value={String(countdown.minutes).padStart(2, "0")}
										unit="m"
									/>
									<CountdownUnit
										value={String(countdown.seconds).padStart(2, "0")}
										unit="s"
									/>
								</div>
							</div>
						)}
					</div>
				)}
			</div>

			{/* Part 3: Calendar Action */}
			{hasKickoff && !countdown.isPassed && (
				<div className="border-t border-slate-100 px-5 py-3.5 sm:flex sm:justify-end sm:px-8">
					<a
						href={createGoogleCalendarUrl(fixture)}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-5 text-sm font-semibold !text-white transition-colors hover:bg-red-800 active:bg-red-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 sm:w-auto"
					>
						<CalendarPlus aria-hidden="true" className="size-4" />
						Add to Google Calendar
					</a>
				</div>
			)}
		</article>
	);
}
