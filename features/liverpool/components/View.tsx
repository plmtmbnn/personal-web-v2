"use client";

import { useCallback, useMemo, useState } from "react";
import {
	AlertCircle,
	CalendarDays,
	ChevronRight,
	RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { getLiverpoolFixtures } from "../actions";
import type { GetFixturesResult } from "../actions";
import { selectNextFixture } from "../utils";
import NextMatchHero from "./NextMatchHero";

export { LiverpoolSkeleton } from "./FixtureSkeleton";

export default function LiverpoolView({
	initialData,
}: {
	initialData: GetFixturesResult;
}) {
	const [fixtures, setFixtures] = useState(initialData.upcoming);
	const [lastUpdated, setLastUpdated] = useState(initialData.lastUpdated);
	const [error, setError] = useState<string | null>(initialData.error ?? null);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const nextMatch = useMemo(() => selectNextFixture(fixtures), [fixtures]);

	const refresh = useCallback(async () => {
		setIsRefreshing(true);
		setError(null);
		try {
			const result = await getLiverpoolFixtures(true);
			if (result.error) {
				setError(result.error);
				return;
			}
			setFixtures(result.upcoming);
			setLastUpdated(result.lastUpdated);
		} catch (cause) {
			console.error("Failed to refresh Liverpool fixtures:", cause);
			setError("The fixture service could not be reached.");
		} finally {
			setIsRefreshing(false);
		}
	}, []);

	const updatedAt = Number.isFinite(Date.parse(lastUpdated))
		? new Intl.DateTimeFormat("en-GB", {
				day: "numeric",
				month: "short",
				hour: "2-digit",
				minute: "2-digit",
				timeZoneName: "short",
			}).format(new Date(lastUpdated))
		: null;

	return (
		<main className="min-h-[100dvh] bg-slate-50/80 px-4 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] pt-4 sm:px-6 sm:pb-32 sm:pt-6">
			<div className="mx-auto flex min-h-[calc(100dvh-7.5rem)] w-full max-w-4xl flex-col sm:min-h-[calc(100dvh-9.5rem)]">
				<header className="flex items-start justify-between gap-3 sm:gap-6">
					<div className="min-w-0">
						<nav
							aria-label="Breadcrumb"
							className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
						>
							<Link
								href="/"
								className="inline-flex min-h-11 items-center rounded-sm hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
							>
								Home
							</Link>
							<ChevronRight
								aria-hidden="true"
								className="size-3.5 text-slate-400"
							/>
							<Link
								href="/insights"
								className="hidden min-h-11 items-center rounded-sm hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:inline-flex"
							>
								Insights
							</Link>
							<ChevronRight
								aria-hidden="true"
								className="hidden size-3.5 text-slate-400 sm:block"
							/>
							<span aria-current="page" className="text-slate-900">
								Liverpool FC
							</span>
						</nav>
						<h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:mt-2 sm:text-3xl">
							Liverpool matchday
						</h1>
					</div>
					<div className="flex shrink-0 flex-col items-end gap-1.5">
						<button
							type="button"
							onClick={refresh}
							disabled={isRefreshing}
							className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4"
						>
							<RefreshCw
								aria-hidden="true"
								className={`size-4 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
							/>
							<span>{isRefreshing ? "Refreshing" : "Refresh"}</span>
						</button>
						{updatedAt && fixtures.length > 0 && (
							<time
								dateTime={lastUpdated}
								suppressHydrationWarning
								className="text-xs text-slate-600"
							>
								Updated {updatedAt}
							</time>
						)}
					</div>
				</header>

				<div className="flex flex-1 flex-col justify-center py-4 sm:py-6">
					{error && nextMatch && (
						<p
							role="alert"
							className="mx-auto mb-4 w-full max-w-2xl rounded-2xl border border-amber-200/80 border-l-4 border-l-amber-500 bg-white px-4 py-3 text-sm text-slate-800 shadow-xs"
						>
							Refresh failed: {error} Showing the last available fixture.
						</p>
					)}
					{nextMatch ? (
						<NextMatchHero key={nextMatch.id} fixture={nextMatch} />
					) : (
						<section
							role={error ? "alert" : undefined}
							className="mx-auto w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white px-6 py-10 text-center shadow-xs"
						>
							{error ? (
								<AlertCircle
									aria-hidden="true"
									className="mx-auto size-9 text-amber-600"
								/>
							) : (
								<CalendarDays
									aria-hidden="true"
									className="mx-auto size-9 text-slate-500"
								/>
							)}
							<h2 className="mt-4 text-lg font-bold text-slate-900">
								{error
									? "Fixtures could not be loaded"
									: "No upcoming fixture available"}
							</h2>
							<p className="mt-2 text-sm leading-relaxed text-slate-600">
								{error
									? "The fixture service did not respond. Try refreshing to check again."
									: "The fixture feed has no scheduled match. Refresh to check for updates."}
							</p>
						</section>
					)}
				</div>
			</div>
		</main>
	);
}
