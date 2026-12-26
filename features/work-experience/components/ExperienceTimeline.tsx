"use client";

import { useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { MapPin, Calendar, CheckCircle2, ArrowUpRight } from "lucide-react";
import type { Experience } from "../data";
import ExperienceDetailModal, {
	EXPERIENCE_ICONS,
} from "./ExperienceDetailModal";

const cardVariants: Variants = {
	hidden: { opacity: 0, y: 16 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { type: "spring", stiffness: 300, damping: 24 },
	},
};

export default function ExperienceTimeline({
	experiences,
}: {
	experiences: Experience[];
}) {
	const reduceMotion = useReducedMotion();
	const [selectedExp, setSelectedExp] = useState<Experience | null>(null);

	return (
		<>
			<motion.div
				className="lg:col-span-8 space-y-5"
				initial={reduceMotion ? false : "hidden"}
				animate="visible"
				variants={{
					visible: { transition: { staggerChildren: 0.08 } },
				}}
			>
				{experiences.map((exp) => {
					const Icon = EXPERIENCE_ICONS[exp.iconKey];
					const highlightCount = exp.positions.reduce(
						(total, pos) => total + (pos.highlights?.length ?? 0),
						0,
					);

					return (
						<motion.article
							key={exp.company}
							variants={cardVariants}
							whileHover={reduceMotion ? undefined : { y: -2 }}
							transition={{ type: "spring", stiffness: 300, damping: 22 }}
							className="w-full bg-white border border-slate-200/80 hover:border-slate-300 rounded-3xl p-6 sm:p-7 shadow-xs hover:shadow-md transition-[border-color,box-shadow] duration-200"
						>
							<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
								<div className="flex items-center gap-3.5">
									<div
										className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${exp.color}`}
									>
										<Icon className="w-5 h-5" aria-hidden="true" />
									</div>
									<div>
										<div className="flex flex-wrap items-center gap-2">
											<h2 className="text-lg! sm:text-xl! font-bold text-slate-900 tracking-tight">
												{exp.company}
											</h2>
											<span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/70">
												{exp.industry}
											</span>
										</div>
										{exp.legalName && (
											<p className="text-xs text-slate-600 font-medium mt-0.5">
												{exp.legalName}
											</p>
										)}
									</div>
								</div>

								<div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 shrink-0">
									<MapPin className="w-3.5 h-3.5" aria-hidden="true" />
									<span>{exp.location}</span>
								</div>
							</div>

							{exp.impact && (
								<div className="mb-5 p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center gap-2.5 text-xs text-slate-700 font-semibold">
									<span
										className="w-2 h-2 rounded-full bg-indigo-600 shrink-0"
										aria-hidden="true"
									/>
									<span>{exp.impact}</span>
								</div>
							)}

							<div className="space-y-6 relative">
								{exp.positions.map((pos, pIdx) => {
									const clippedCount =
										pos.responsibilities.length > 2
											? pos.responsibilities.length - 2
											: 0;

									return (
										<div
											key={pos.title}
											className={`relative ${
												exp.positions.length > 1
													? "pl-5 border-l-2 border-slate-100 pb-2 last:border-transparent last:pb-0"
													: ""
											}`}
										>
											{exp.positions.length > 1 && (
												<div
													className={`absolute -left-[5px] top-1.5 w-2 h-2 rounded-full border border-white ${
														pIdx === 0 ? "bg-indigo-600" : "bg-slate-300"
													}`}
													aria-hidden="true"
												/>
											)}

											<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
												<h3 className="text-base font-bold text-slate-900">
													{pos.title}
												</h3>
												<span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-slate-50 border border-slate-200/80 rounded-full text-xs font-semibold text-slate-700 shrink-0 w-fit">
													<Calendar
														className="w-3 h-3 text-indigo-600"
														aria-hidden="true"
													/>
													{pos.period}
												</span>
											</div>

											<ul className="space-y-1.5 mb-3">
												{pos.responsibilities.slice(0, 2).map((resp) => (
													<li
														key={resp}
														className="flex gap-2 text-xs sm:text-sm text-slate-700 leading-relaxed font-medium"
													>
														<CheckCircle2
															className="w-4 h-4 mt-0.5 text-indigo-600 shrink-0"
															aria-hidden="true"
														/>
														<span>{resp}</span>
													</li>
												))}
											</ul>

											{clippedCount > 0 && (
												<p className="text-xs font-semibold text-indigo-700 mb-3">
													+{clippedCount} more responsibility in full details
												</p>
											)}

											{pos.skills && pos.skills.length > 0 && (
												<div className="flex flex-wrap gap-1.5 pt-1">
													{pos.skills.slice(0, 6).map((skill) => (
														<span
															key={skill}
															className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 text-[11px] font-semibold text-slate-700"
														>
															{skill}
														</span>
													))}
													{pos.skills.length > 6 && (
														<span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-700">
															+{pos.skills.length - 6}
														</span>
													)}
												</div>
											)}
										</div>
									);
								})}
							</div>

							<div className="mt-5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
								<span className="text-xs font-medium text-slate-600">
									{highlightCount > 0
										? `${highlightCount} achievements & full tech details`
										: "Full role scope & tech details"}
								</span>
								<button
									type="button"
									onClick={() => setSelectedExp(exp)}
									aria-label={`Deep dive into ${exp.company}`}
									className="min-h-11 px-4 rounded-xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
								>
									<span>Deep dive</span>
									<ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
								</button>
							</div>
						</motion.article>
					);
				})}
			</motion.div>

			<ExperienceDetailModal
				experience={selectedExp}
				isOpen={Boolean(selectedExp)}
				onClose={() => setSelectedExp(null)}
			/>
		</>
	);
}
