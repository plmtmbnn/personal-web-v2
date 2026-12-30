import Link from "next/link";
import { personalBests } from "@/features/adventures/running/data/personal-bests";
import { getTravelSummary } from "@/features/travel/data";
import { Activity, ArrowUpRight, Camera, ChevronRight } from "lucide-react";

export function AdventuresSkeleton() {
	return (
		<main
			className="min-h-screen bg-slate-50/80 relative pb-32 sm:pb-36 overflow-x-clip"
			role="status"
			aria-live="polite"
			aria-label="Loading adventures"
		>
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 relative z-10 space-y-6 sm:space-y-8">
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-2.5">
					<div className="h-4 w-36 bg-slate-200 rounded animate-pulse" />
					<div className="h-8 sm:h-9 w-60 sm:w-72 bg-slate-200 rounded-xl animate-pulse" />
					<div className="h-4 w-72 sm:w-80 bg-slate-200 rounded animate-pulse" />
				</div>

				<div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
					{[1, 2, 3, 4].map((i) => (
						<div
							key={i}
							className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1.5"
						>
							<div className="h-3 w-20 bg-slate-200 rounded animate-pulse" />
							<div className="h-6 w-24 bg-slate-200 rounded animate-pulse" />
							<div className="h-3 w-28 bg-slate-200 rounded animate-pulse" />
						</div>
					))}
				</div>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-7">
					{[1, 2].map((i) => (
						<div
							key={i}
							className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col justify-between min-h-[340px] animate-pulse"
						>
							<div>
								<div className="flex items-center gap-3.5 mb-3">
									<div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-slate-200 shrink-0" />
									<div className="h-6 sm:h-7 w-48 sm:w-56 bg-slate-200 rounded-lg" />
								</div>

								<div className="space-y-2 mb-5">
									<div className="h-3.5 w-full bg-slate-200 rounded" />
									<div className="h-3.5 w-4/5 bg-slate-200 rounded" />
								</div>

								<div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-b border-slate-100 py-4 my-4">
									{[1, 2, 3].map((col) => (
										<div
											key={col}
											className="px-2 space-y-1.5 flex flex-col items-center"
										>
											<div className="h-3 w-14 bg-slate-200 rounded" />
											<div className="h-4 w-16 bg-slate-200 rounded" />
											<div className="h-3 w-12 bg-slate-200 rounded" />
										</div>
									))}
								</div>

								<div className="flex flex-wrap gap-3 pt-1">
									{[1, 2, 3].map((item) => (
										<div key={item} className="h-4 w-24 rounded bg-slate-100" />
									))}
								</div>
							</div>

							<div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between">
								<div className="h-4 w-36 bg-slate-200 rounded" />
								<div className="w-5 h-5 rounded bg-slate-100" />
							</div>
						</div>
					))}
				</div>
			</div>
		</main>
	);
}

export default function AdventuresLanding() {
	const travelSummary = getTravelSummary();
	const pbFiveK = personalBests.find((b) => b.id === "5k");
	const pbMarathon = personalBests.find((b) => b.id === "fm");
	const pbUltra = personalBests.find((b) => b.id === "ultra");

	const maxDistanceLabel = pbUltra ? `${pbUltra.distanceKm} km` : "65.9 km";
	const maxElevationLabel = pbUltra?.elevation ?? "2,982 m";

	const summaryStats = [
		{
			label: "Max Distance",
			value: maxDistanceLabel,
			sublabel: "Ultra Trail Milestone",
		},
		{
			label: "Max Elevation",
			value: maxElevationLabel,
			sublabel: "Single Peak Ascent",
		},
		{
			label: "Destinations",
			value: `${travelSummary.totalDestinations} Cities`,
			sublabel: `${travelSummary.totalCountries} Countries Visited`,
		},
		{
			label: "Shareable Exports",
			value: "2 Formats",
			sublabel: "Run Card & Airmail PNG",
		},
	];

	return (
		<main className="min-h-screen bg-slate-50/80 relative pb-32 sm:pb-36 overflow-x-clip">
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 relative z-10 space-y-6 sm:space-y-8">
				<header className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-2">
					<nav
						aria-label="Breadcrumb"
						className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"
					>
						<Link
							href="/"
							className="inline-flex items-center min-h-11 px-1 -ml-1 !text-slate-600 hover:!text-slate-900 transition-colors !no-underline"
						>
							Home
						</Link>
						<ChevronRight
							className="w-3.5 h-3.5 text-slate-500 shrink-0"
							aria-hidden="true"
						/>
						<span className="text-slate-900 font-bold">Adventures</span>
					</nav>

					<h1 className="text-2xl! sm:text-3xl! font-bold tracking-tight text-slate-900">
						Adventures & Journeys
					</h1>
					<p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
						Strava endurance running logs and completed travel dispatches across
						Indonesia and Southeast Asia.
					</p>
				</header>

				<section
					aria-label="Highlights"
					className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
				>
					{summaryStats.map((stat) => (
						<div
							key={stat.label}
							className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1 min-w-0"
						>
							<p className="text-xs font-semibold text-slate-600 truncate">
								{stat.label}
							</p>
							<p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums truncate">
								{stat.value}
							</p>
							<p className="text-xs text-slate-600 truncate">{stat.sublabel}</p>
						</div>
					))}
				</section>

				<section
					aria-label="Logbooks"
					className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-7"
				>
					<Link
						href="/adventures/running"
						className="group h-full bg-white border border-slate-200/80 hover:border-emerald-300 hover:shadow-md hover:-translate-y-0.5 transition-[border-color,box-shadow,transform] duration-200 motion-reduce:transition-none motion-reduce:hover:transform-none rounded-3xl p-6 sm:p-7 shadow-xs !no-underline flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
					>
						<div>
							<div className="flex items-center gap-3.5 mb-3">
								<div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-700 shrink-0 group-hover:scale-105 transition-transform duration-200 motion-reduce:transition-none motion-reduce:group-hover:transform-none">
									<Activity
										className="w-5 h-5 sm:w-6 sm:h-6"
										aria-hidden="true"
									/>
								</div>
								<h2 className="text-xl! sm:text-2xl! font-bold text-slate-900 tracking-tight group-hover:text-emerald-700 transition-colors motion-reduce:transition-none leading-snug">
									Running Performance
								</h2>
							</div>

							<p className="text-sm text-slate-600 leading-relaxed">
								Endurance training logs, race records, and mountain climbs with
								split pacing analysis and shareable run image exports.
							</p>

							<dl className="grid grid-cols-3 divide-x divide-slate-200/70 border-t border-b border-slate-100 py-4 text-center my-5">
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										5K Time
									</dt>
									<dd className="text-sm font-bold text-slate-900 tabular-nums">
										{pbFiveK?.time ?? "25:45"}
									</dd>
									<dd className="text-xs text-slate-600">
										{pbFiveK?.pace ?? "5:09/km"}
									</dd>
								</div>
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										Marathon
									</dt>
									<dd className="text-sm font-bold text-slate-900 tabular-nums">
										{pbMarathon?.time ?? "4:30:29"}
									</dd>
									<dd className="text-xs text-slate-600">
										{pbMarathon ? `${pbMarathon.distanceKm} km` : "42.2 km"}
									</dd>
								</div>
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										Ultra Trail
									</dt>
									<dd className="text-sm font-bold text-slate-900 tabular-nums">
										{maxDistanceLabel}
									</dd>
									<dd className="text-xs text-slate-600">
										{maxElevationLabel} gain
									</dd>
								</div>
							</dl>

							<ul className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									Split Pacing
								</li>
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									Personal Records
								</li>
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									Run Image Export
								</li>
							</ul>
						</div>

						<div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between min-h-11">
							<span className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors motion-reduce:transition-none">
								Explore Running Logs
							</span>
							<ArrowUpRight
								className="w-4 h-4 text-slate-600 group-hover:text-emerald-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] duration-200 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
								aria-hidden="true"
							/>
						</div>
					</Link>

					<Link
						href="/adventures/travel"
						className="group h-full bg-white border border-slate-200/80 hover:border-indigo-300 hover:shadow-md hover:-translate-y-0.5 transition-[border-color,box-shadow,transform] duration-200 motion-reduce:transition-none motion-reduce:hover:transform-none rounded-3xl p-6 sm:p-7 shadow-xs !no-underline flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
					>
						<div>
							<div className="flex items-center gap-3.5 mb-3">
								<div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-50 border border-indigo-200/70 flex items-center justify-center text-indigo-700 shrink-0 group-hover:scale-105 transition-transform duration-200 motion-reduce:transition-none motion-reduce:group-hover:transform-none">
									<Camera
										className="w-5 h-5 sm:w-6 sm:h-6"
										aria-hidden="true"
									/>
								</div>
								<h2 className="text-xl! sm:text-2xl! font-bold text-slate-900 tracking-tight group-hover:text-indigo-700 transition-colors motion-reduce:transition-none leading-snug">
									Travel Journeys
								</h2>
							</div>

							<p className="text-sm text-slate-600 leading-relaxed">
								Field dispatches from completed journeys across Indonesia and
								Southeast Asia, paired with two-sided airmail postcard exports.
							</p>

							<dl className="grid grid-cols-3 divide-x divide-slate-200/70 border-t border-b border-slate-100 py-4 text-center my-5">
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										Visited
									</dt>
									<dd className="text-sm font-bold text-slate-900 tabular-nums">
										{travelSummary.totalDestinations} Cities
									</dd>
									<dd className="text-xs text-slate-600">
										{travelSummary.domesticCount} ID, {travelSummary.intlCount}{" "}
										Abroad
									</dd>
								</div>
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										Countries
									</dt>
									<dd className="text-sm font-bold text-slate-900 tabular-nums">
										{travelSummary.totalCountries} Total
									</dd>
									<dd className="text-xs text-slate-600">ID, TH, MY, SG</dd>
								</div>
								<div className="px-2 flex flex-col items-center">
									<dt className="text-xs font-semibold text-slate-600 mb-0.5">
										Postcards
									</dt>
									<dd className="text-sm font-bold text-slate-900">
										Two-Sided
									</dd>
									<dd className="text-xs text-slate-600">Airmail PNG</dd>
								</div>
							</dl>

							<ul className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									3D Flip Postcards
								</li>
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									Field Dispatches
								</li>
								<li className="px-2.5 py-1 rounded-md bg-slate-50">
									Postcard PNG Export
								</li>
							</ul>
						</div>

						<div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between min-h-11">
							<span className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition-colors motion-reduce:transition-none">
								Explore Travel Journeys
							</span>
							<ArrowUpRight
								className="w-4 h-4 text-slate-600 group-hover:text-indigo-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] duration-200 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
								aria-hidden="true"
							/>
						</div>
					</Link>
				</section>
			</div>
		</main>
	);
}
