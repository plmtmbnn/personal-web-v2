import Link from "next/link";
import { EXPERIENCE_YEAR } from "@/lib/shared/constants";
import { Award, GraduationCap, ArrowRight, ChevronRight } from "lucide-react";
import { EXPERIENCES, HONORS, LEADERSHIP_TAGS } from "../data";
import ExperienceTimeline from "./ExperienceTimeline";

export function WorkExperienceSkeleton() {
	return (
		<main
			className="min-h-screen bg-slate-50/80 relative pb-32 sm:pb-36 overflow-x-hidden"
			role="status"
			aria-live="polite"
			aria-label="Loading work experience"
		>
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 relative z-10 space-y-8 sm:space-y-10">
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs">
					<div className="flex items-center gap-1.5 mb-4 min-h-11">
						<div className="h-3 w-10 bg-slate-200 rounded animate-pulse" />
						<div className="w-3.5 h-3.5 bg-slate-200 rounded animate-pulse" />
						<div className="h-3 w-28 bg-slate-200 rounded animate-pulse" />
					</div>

					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
						<div className="space-y-2">
							<div className="h-8 sm:h-9 w-60 sm:w-72 bg-slate-200 rounded-xl animate-pulse" />
							<div className="h-4 w-full max-w-xl bg-slate-200 rounded animate-pulse" />
						</div>

						<div className="flex items-center gap-4 sm:gap-5 shrink-0">
							<div className="flex flex-col items-center gap-1.5">
								<div className="h-6 w-10 bg-slate-200 rounded animate-pulse" />
								<div className="h-2.5 w-12 bg-slate-200 rounded animate-pulse" />
							</div>
							<div className="w-px h-8 bg-slate-100" />
							<div className="flex flex-col items-center gap-1.5">
								<div className="h-6 w-8 bg-slate-200 rounded animate-pulse" />
								<div className="h-2.5 w-16 bg-slate-200 rounded animate-pulse" />
							</div>
							<div className="w-px h-8 bg-slate-100" />
							<div className="flex flex-col items-center gap-1.5">
								<div className="h-6 w-8 bg-slate-200 rounded animate-pulse" />
								<div className="h-2.5 w-12 bg-slate-200 rounded animate-pulse" />
							</div>
							<div className="w-px h-8 bg-slate-100" />
							<div className="flex flex-col items-center gap-1.5">
								<div className="h-6 w-10 bg-slate-200 rounded animate-pulse" />
								<div className="h-2.5 w-10 bg-slate-200 rounded animate-pulse" />
							</div>
						</div>
					</div>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
					<div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
						<div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs space-y-3">
							<div className="h-3 w-28 bg-slate-200 rounded animate-pulse" />
							<div className="h-5 w-44 bg-slate-200 rounded animate-pulse" />
							<div className="space-y-1.5">
								<div className="h-3.5 w-full bg-slate-200 rounded animate-pulse" />
								<div className="h-3.5 w-5/6 bg-slate-200 rounded animate-pulse" />
							</div>

							<div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
								{[1, 2, 3, 4, 5, 6].map((i) => (
									<div
										key={i}
										className="h-6 w-18 rounded-lg bg-slate-100 border border-slate-200/60 animate-pulse"
									/>
								))}
							</div>
						</div>

						<div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs space-y-3">
							<div className="flex items-center gap-2 mb-1">
								<div className="w-4 h-4 rounded bg-slate-200 animate-pulse" />
								<div className="h-3 w-36 bg-slate-200 rounded animate-pulse" />
							</div>

							<div className="space-y-3">
								{[1, 2, 3].map((i) => (
									<div
										key={i}
										className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1.5"
									>
										<div className="h-3.5 w-40 bg-slate-200 rounded animate-pulse" />
										<div className="h-3 w-32 bg-slate-200 rounded animate-pulse" />
									</div>
								))}
							</div>
						</div>

						<div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs space-y-3">
							<div className="flex items-center gap-2 mb-1">
								<div className="w-4 h-4 rounded bg-slate-200 animate-pulse" />
								<div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
							</div>
							<div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1.5">
								<div className="h-3.5 w-44 bg-slate-200 rounded animate-pulse" />
								<div className="h-3 w-36 bg-slate-200 rounded animate-pulse" />
								<div className="h-2.5 w-28 bg-slate-200 rounded animate-pulse" />
							</div>
						</div>

						<div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-xs flex items-center justify-between">
							<div className="h-4 w-24 bg-slate-200 rounded animate-pulse" />
							<div className="w-px h-4 bg-slate-200" />
							<div className="h-4 w-24 bg-slate-200 rounded animate-pulse" />
						</div>
					</div>

					<div className="lg:col-span-8 space-y-5">
						{[1, 2, 3, 4].map((i) => (
							<div
								key={i}
								className="w-full bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs space-y-5 animate-pulse"
							>
								<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
									<div className="flex items-center gap-3.5">
										<div className="w-11 h-11 rounded-2xl bg-slate-200 shrink-0" />
										<div className="space-y-1.5">
											<div className="flex items-center gap-2">
												<div className="h-5 w-28 bg-slate-200 rounded" />
												<div className="h-4 w-20 bg-slate-200 rounded-md" />
											</div>
											<div className="h-3 w-40 bg-slate-200 rounded" />
										</div>
									</div>

									<div className="h-3.5 w-28 bg-slate-200 rounded shrink-0" />
								</div>

								<div className="h-10 rounded-xl bg-slate-50 border border-slate-200/70" />

								<div className="space-y-4">
									<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
										<div className="h-5 w-44 bg-slate-200 rounded" />
										<div className="h-5 w-32 bg-slate-200 rounded-full" />
									</div>

									<div className="space-y-2">
										<div className="h-3.5 w-full bg-slate-200 rounded" />
										<div className="h-3.5 w-4/5 bg-slate-200 rounded" />
									</div>

									<div className="flex flex-wrap gap-1.5 pt-1">
										{[1, 2, 3, 4, 5].map((pill) => (
											<div
												key={pill}
												className="h-5 w-16 rounded-md bg-slate-100 border border-slate-200/60"
											/>
										))}
									</div>
								</div>

								<div className="pt-3.5 border-t border-slate-100 flex items-center justify-between">
									<div className="h-3 w-44 bg-slate-200 rounded" />
									<div className="h-11 w-24 bg-slate-200 rounded-xl" />
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</main>
	);
}

export default function WorkExperience() {
	return (
		<main className="min-h-screen bg-slate-50/80 relative pb-32 sm:pb-36 overflow-x-hidden">
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 relative z-10 space-y-8 sm:space-y-10">
				<header className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs">
					<nav
						aria-label="Breadcrumb"
						className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-600"
					>
						<Link
							href="/"
							className="inline-flex min-h-11 items-center hover:text-slate-900 transition-colors !no-underline rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
						>
							Home
						</Link>
						<ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
						<span className="text-slate-900 font-bold">Work Experience</span>
					</nav>

					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
						<div>
							<h1 className="text-2xl! sm:text-3xl! font-bold tracking-tight text-slate-900">
								Professional Experience
							</h1>
							<p className="text-sm text-slate-600 font-medium mt-1.5 max-w-xl leading-relaxed">
								Over {EXPERIENCE_YEAR} years architecting secure fintech
								ecosystems, scaling core lending platforms, and leading
								engineering teams.
							</p>
						</div>

						<dl
							aria-label="Career metrics"
							className="flex items-center gap-4 sm:gap-5 shrink-0"
						>
							<div className="text-center">
								<dd className="text-xl font-bold text-slate-900 tabular-nums">
									{EXPERIENCE_YEAR}+
								</dd>
								<dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
									Years
								</dt>
							</div>
							<div className="w-px h-8 bg-slate-100" aria-hidden="true" />
							<div className="text-center">
								<dd className="text-xl font-bold text-indigo-700 tabular-nums">
									{EXPERIENCES.length}
								</dd>
								<dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
									Companies
								</dt>
							</div>
							<div className="w-px h-8 bg-slate-100" aria-hidden="true" />
							<div className="text-center">
								<dd className="text-xl font-bold text-amber-700 tabular-nums">
									{HONORS.length}
								</dd>
								<dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
									Awards
								</dt>
							</div>
							<div className="w-px h-8 bg-slate-100" aria-hidden="true" />
							<div className="text-center">
								<dd className="text-xl font-bold text-emerald-700 tabular-nums">
									5M+
								</dd>
								<dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
									Users
								</dt>
							</div>
						</dl>
					</div>
				</header>

				<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
					<aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
						<section className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs">
							<span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-2">
								Leadership Profile
							</span>
							<h2 className="text-base! sm:text-lg! font-bold text-slate-900 tracking-tight mb-2">
								Engineering Leadership
							</h2>
							<p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed mb-4">
								Specialized in enterprise LOS & LMS systems, high-throughput
								financial pipelines, and scaling engineering organizations from
								early venture to millions of active users.
							</p>

							<div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
								{LEADERSHIP_TAGS.map((tag) => (
									<span
										key={tag}
										className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] font-medium text-slate-700"
									>
										{tag}
									</span>
								))}
							</div>
						</section>

						<section className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs">
							<div className="flex items-center gap-1.5 mb-3.5">
								<Award
									className="w-3.5 h-3.5 text-amber-700 shrink-0"
									aria-hidden="true"
								/>
								<h2 className="text-[11px]! font-semibold uppercase tracking-wider text-slate-600 leading-none">
									Recognitions & Honors
								</h2>
							</div>

							<div className="space-y-3">
								{HONORS.map((honor) => (
									<div
										key={honor.title}
										className={
											honor.featured
												? "p-3 rounded-xl bg-amber-50/70 border border-amber-200/70"
												: "p-3 rounded-xl bg-slate-50 border border-slate-200/70"
										}
									>
										<p
											className={`text-xs font-bold ${
												honor.featured ? "text-amber-950" : "text-slate-900"
											}`}
										>
											{honor.title}
										</p>
										<p
											className={`text-[11px] font-medium mt-0.5 ${
												honor.featured ? "text-amber-900" : "text-slate-600"
											}`}
										>
											{honor.subtitle}
										</p>
									</div>
								))}
							</div>
						</section>

						<section className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs">
							<div className="flex items-center gap-1.5 mb-3.5">
								<GraduationCap
									className="w-3.5 h-3.5 text-indigo-700 shrink-0"
									aria-hidden="true"
								/>
								<h2 className="text-[11px]! font-semibold uppercase tracking-wider text-slate-600 leading-none">
									Education
								</h2>
							</div>
							<div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
								<p className="text-xs font-bold text-slate-900">
									Bachelor of Information Systems
								</p>
								<p className="text-[11px] font-medium text-slate-700 mt-0.5">
									Del Institute of Technology
								</p>
								<p className="text-[11px] text-slate-600 mt-1">
									Laguboti, Indonesia (2014 - 2018)
								</p>
							</div>
						</section>

						<nav
							aria-label="Related work pages"
							className="bg-white border border-slate-200/80 p-2 rounded-2xl shadow-xs flex items-center justify-between"
						>
							<Link
								href="/portfolio"
								className="min-h-11 px-3 rounded-xl text-xs font-bold text-slate-700 hover:text-indigo-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 !no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
							>
								<span>View Portfolio</span>
								<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
							</Link>
							<div className="w-px h-5 bg-slate-200" aria-hidden="true" />
							<Link
								href="/contact"
								className="min-h-11 px-3 rounded-xl text-xs font-bold text-slate-700 hover:text-indigo-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 !no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
							>
								<span>Get in Touch</span>
								<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
							</Link>
						</nav>
					</aside>

					<ExperienceTimeline experiences={EXPERIENCES} />
				</div>
			</div>
		</main>
	);
}
