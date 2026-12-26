"use client";

import { useState } from "react";
import Link from "next/link";
import {
	motion,
	AnimatePresence,
	useReducedMotion,
	type Variants,
} from "framer-motion";
import {
	Briefcase,
	Layers,
	ChevronDown,
	ArrowUpRight,
	ArrowRight,
} from "lucide-react";
import type { PortfolioItem } from "../data";
import PortfolioDetailModal, { PORTFOLIO_ICONS } from "./PortfolioDetailModal";

const cardVariants: Variants = {
	hidden: { opacity: 0, y: 12 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { type: "spring", stiffness: 300, damping: 24 },
	},
};

const DONUT_CIRCUMFERENCE = 2 * Math.PI * 80;

export default function PortfolioExplorer({
	losModules,
	otherProjects,
}: {
	losModules: PortfolioItem[];
	otherProjects: PortfolioItem[];
}) {
	const reduceMotion = useReducedMotion();
	const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
	const [expandedSection, setExpandedSection] = useState<string | null>("los");
	const [selectedItem, setSelectedItem] = useState<PortfolioItem | null>(null);

	const totalCount = losModules.length + otherProjects.length;
	const losPct = Math.round((losModules.length / totalCount) * 100);
	const otherPct = 100 - losPct;
	const losArc = Number(
		((losModules.length / totalCount) * DONUT_CIRCUMFERENCE).toFixed(2),
	);
	const otherArc = Number((DONUT_CIRCUMFERENCE - losArc).toFixed(2));

	const focusedSlice =
		hoveredSlice ??
		(expandedSection === "los" ? 0 : expandedSection === "other" ? 1 : null);

	return (
		<>
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				<aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
					<div className="bg-white border border-slate-200/80 p-5 sm:p-6 rounded-2xl shadow-xs">
						<div className="flex items-center gap-2 mb-5">
							<span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
								Expertise Distribution
							</span>
						</div>
						<div className="flex flex-col items-center">
							<figure
								aria-label="Project distribution chart"
								className="relative w-48 h-48 sm:w-52 sm:h-52 mb-6"
							>
								<svg
									viewBox="0 0 200 200"
									className="w-full h-full transform -rotate-90"
								>
									<motion.circle
										cx="100"
										cy="100"
										r="80"
										fill="none"
										stroke="currentColor"
										strokeWidth={30}
										initial={false}
										className="text-indigo-600 cursor-pointer focus-visible:outline-none"
										strokeDasharray={`${losArc} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
										role="button"
										tabIndex={0}
										aria-label={`Show LOS & LMS systems (${losPct}%)`}
										animate={{
											strokeWidth: focusedSlice === 0 ? 38 : 30,
											opacity:
												focusedSlice === null || focusedSlice === 0 ? 1 : 0.25,
										}}
										transition={
											reduceMotion
												? { duration: 0 }
												: { type: "spring", stiffness: 300, damping: 20 }
										}
										onClick={() => setExpandedSection("los")}
										onKeyDown={(e) => {
											if (e.key === "Enter" || e.key === " ") {
												e.preventDefault();
												setExpandedSection("los");
											}
										}}
										onFocus={() => setHoveredSlice(0)}
										onBlur={() => setHoveredSlice(null)}
										onMouseEnter={() => setHoveredSlice(0)}
										onMouseLeave={() => setHoveredSlice(null)}
									/>
									<motion.circle
										cx="100"
										cy="100"
										r="80"
										fill="none"
										stroke="currentColor"
										strokeWidth={30}
										initial={false}
										className="text-purple-600 cursor-pointer focus-visible:outline-none"
										strokeDasharray={`${otherArc} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
										strokeDashoffset={-losArc}
										role="button"
										tabIndex={0}
										aria-label={`Show notable platforms (${otherPct}%)`}
										animate={{
											strokeWidth: focusedSlice === 1 ? 38 : 30,
											opacity:
												focusedSlice === null || focusedSlice === 1 ? 1 : 0.25,
										}}
										transition={
											reduceMotion
												? { duration: 0 }
												: { type: "spring", stiffness: 300, damping: 20 }
										}
										onClick={() => setExpandedSection("other")}
										onKeyDown={(e) => {
											if (e.key === "Enter" || e.key === " ") {
												e.preventDefault();
												setExpandedSection("other");
											}
										}}
										onFocus={() => setHoveredSlice(1)}
										onBlur={() => setHoveredSlice(null)}
										onMouseEnter={() => setHoveredSlice(1)}
										onMouseLeave={() => setHoveredSlice(null)}
									/>
								</svg>

								<div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
									<AnimatePresence mode="wait">
										<motion.div
											key={
												focusedSlice === 0
													? "los"
													: focusedSlice === 1
														? "other"
														: "total"
											}
											initial={
												reduceMotion ? false : { opacity: 0, scale: 0.85 }
											}
											animate={{ opacity: 1, scale: 1 }}
											exit={
												reduceMotion
													? { opacity: 0 }
													: { opacity: 0, scale: 1.1 }
											}
											transition={
												reduceMotion ? { duration: 0 } : { duration: 0.15 }
											}
											className="flex flex-col items-center"
										>
											<span
												className={`text-3xl font-bold tracking-tight ${
													focusedSlice === 0
														? "text-indigo-700"
														: focusedSlice === 1
															? "text-purple-700"
															: "text-slate-900"
												}`}
											>
												{focusedSlice === 0
													? `${losPct}%`
													: focusedSlice === 1
														? `${otherPct}%`
														: totalCount}
											</span>
											<span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 mt-0.5">
												{focusedSlice === 0
													? "Fintech Core"
													: focusedSlice === 1
														? "Platforms"
														: "Total Systems"}
											</span>
										</motion.div>
									</AnimatePresence>
								</div>
							</figure>

							<div className="w-full space-y-2">
								<button
									type="button"
									onClick={() => setExpandedSection("los")}
									onMouseEnter={() => setHoveredSlice(0)}
									onMouseLeave={() => setHoveredSlice(null)}
									className={`w-full min-h-11 flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-[background-color,border-color] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
										expandedSection === "los" || focusedSlice === 0
											? "bg-indigo-50 border-indigo-200"
											: "bg-slate-50 border-slate-200/80 hover:bg-slate-100/70"
									}`}
								>
									<div className="flex items-center gap-2.5">
										<div
											className={`w-2.5 h-2.5 rounded-full ${
												focusedSlice === 0 || expandedSection === "los"
													? "bg-indigo-600"
													: "bg-indigo-300"
											}`}
										/>
										<span className="text-xs font-bold text-slate-900">
											LOS & LMS Systems
										</span>
									</div>
									<span className="text-xs font-bold text-slate-900 tabular-nums">
										{losPct}%
									</span>
								</button>

								<button
									type="button"
									onClick={() => setExpandedSection("other")}
									onMouseEnter={() => setHoveredSlice(1)}
									onMouseLeave={() => setHoveredSlice(null)}
									className={`w-full min-h-11 flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-[background-color,border-color] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
										expandedSection === "other" || focusedSlice === 1
											? "bg-purple-50 border-purple-200"
											: "bg-slate-50 border-slate-200/80 hover:bg-slate-100/70"
									}`}
								>
									<div className="flex items-center gap-2.5">
										<div
											className={`w-2.5 h-2.5 rounded-full ${
												focusedSlice === 1 || expandedSection === "other"
													? "bg-purple-600"
													: "bg-purple-300"
											}`}
										/>
										<span className="text-xs font-bold text-slate-900">
											Notable Platforms
										</span>
									</div>
									<span className="text-xs font-bold text-slate-900 tabular-nums">
										{otherPct}%
									</span>
								</button>
							</div>
						</div>
					</div>

					<nav
						aria-label="Related work pages"
						className="bg-white border border-slate-200/80 p-2 rounded-2xl shadow-xs flex items-center justify-between"
					>
						<Link
							href="/work-experience"
							className="min-h-11 px-3 rounded-xl text-xs font-bold text-slate-700 hover:text-indigo-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 !no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
						>
							<span>Work Experience</span>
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

				<div className="lg:col-span-8 space-y-4">
					<section
						className={`bg-white rounded-2xl border transition-[border-color,box-shadow] duration-300 overflow-hidden shadow-xs ${
							expandedSection === "los"
								? "border-indigo-200 shadow-sm"
								: "border-slate-200/80 hover:shadow-sm"
						}`}
					>
						<h2 className="m-0 text-base! sm:text-lg! font-bold text-slate-900 tracking-tight">
							<button
								type="button"
								onClick={() =>
									setExpandedSection(expandedSection === "los" ? null : "los")
								}
								onMouseEnter={() => setHoveredSlice(0)}
								onMouseLeave={() => setHoveredSlice(null)}
								aria-expanded={expandedSection === "los"}
								className="w-full p-5 sm:p-6 flex items-center justify-between text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-inset rounded-2xl"
							>
								<span className="flex items-center gap-4">
									<span className="w-10 h-10 sm:w-11 sm:h-11 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-center text-indigo-700 shrink-0">
										<Briefcase className="w-5 h-5" aria-hidden="true" />
									</span>
									<span>
										<span className="block text-base sm:text-lg font-bold text-slate-900 tracking-tight">
											Fintech Core Systems
										</span>
										<span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mt-0.5">
											LOS & LMS Architectures ({losModules.length} modules)
										</span>
									</span>
								</span>
								<motion.span
									animate={{ rotate: expandedSection === "los" ? 180 : 0 }}
									transition={
										reduceMotion
											? { duration: 0 }
											: { type: "spring", stiffness: 300, damping: 22 }
									}
									className="p-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 shrink-0 inline-flex"
								>
									<ChevronDown className="w-4 h-4" aria-hidden="true" />
								</motion.span>
							</button>
						</h2>

						<AnimatePresence initial={false}>
							{expandedSection === "los" && (
								<motion.div
									initial={reduceMotion ? false : { height: 0, opacity: 0 }}
									animate={{ height: "auto", opacity: 1 }}
									exit={
										reduceMotion
											? { height: 0, opacity: 0 }
											: { height: 0, opacity: 0 }
									}
									transition={
										reduceMotion
											? { duration: 0 }
											: { duration: 0.3, ease: "easeInOut" }
									}
									style={{ overflow: "hidden" }}
								>
									<div className="px-5 sm:px-6 pb-6 pt-1">
										<motion.div
											className="grid grid-cols-1 sm:grid-cols-2 gap-3"
											initial={reduceMotion ? false : "hidden"}
											animate="visible"
											variants={{
												visible: { transition: { staggerChildren: 0.04 } },
											}}
										>
											{losModules.map((mod) => {
												const Icon = PORTFOLIO_ICONS[mod.iconKey];
												return (
													<motion.button
														type="button"
														variants={cardVariants}
														whileHover={reduceMotion ? undefined : { y: -2 }}
														whileTap={
															reduceMotion ? undefined : { scale: 0.98 }
														}
														key={mod.id}
														onClick={() => setSelectedItem(mod)}
														className="text-left p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl group/item hover:bg-white hover:border-indigo-200 hover:shadow-sm transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
													>
														<div>
															<div className="flex items-center justify-between gap-2 mb-2">
																<div className="flex items-center gap-2.5">
																	<div className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 group-hover/item:scale-105 transition-transform duration-200">
																		<Icon
																			className="w-3.5 h-3.5"
																			aria-hidden="true"
																		/>
																	</div>
																	<span className="font-bold text-slate-900 text-xs sm:text-sm">
																		{mod.title}
																	</span>
																</div>
																<ArrowUpRight
																	className="w-3.5 h-3.5 text-slate-500 group-hover/item:text-indigo-700 transition-colors shrink-0"
																	aria-hidden="true"
																/>
															</div>
															<p className="text-xs text-slate-600 font-medium leading-relaxed">
																{mod.desc}
															</p>
														</div>
														{mod.metrics && (
															<div className="mt-2.5 pt-2.5 border-t border-slate-200/60">
																<p className="text-[11px] font-semibold text-slate-600 group-hover/item:text-indigo-700 transition-colors">
																	{mod.metrics}
																</p>
															</div>
														)}
													</motion.button>
												);
											})}
										</motion.div>
									</div>
								</motion.div>
							)}
						</AnimatePresence>
					</section>

					<section
						className={`bg-white rounded-2xl border transition-[border-color,box-shadow] duration-300 overflow-hidden shadow-xs ${
							expandedSection === "other"
								? "border-purple-200 shadow-sm"
								: "border-slate-200/80 hover:shadow-sm"
						}`}
					>
						<h2 className="m-0 text-base! sm:text-lg! font-bold text-slate-900 tracking-tight">
							<button
								type="button"
								onClick={() =>
									setExpandedSection(
										expandedSection === "other" ? null : "other",
									)
								}
								onMouseEnter={() => setHoveredSlice(1)}
								onMouseLeave={() => setHoveredSlice(null)}
								aria-expanded={expandedSection === "other"}
								className="w-full p-5 sm:p-6 flex items-center justify-between text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-inset rounded-2xl"
							>
								<span className="flex items-center gap-4">
									<span className="w-10 h-10 sm:w-11 sm:h-11 bg-purple-50 border border-purple-100 rounded-xl flex items-center justify-center text-purple-700 shrink-0">
										<Layers className="w-5 h-5" aria-hidden="true" />
									</span>
									<span>
										<span className="block text-base sm:text-lg font-bold text-slate-900 tracking-tight">
											Notable Platforms
										</span>
										<span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mt-0.5">
											Specialized Ecosystems ({otherProjects.length} platforms)
										</span>
									</span>
								</span>
								<motion.span
									animate={{ rotate: expandedSection === "other" ? 180 : 0 }}
									transition={
										reduceMotion
											? { duration: 0 }
											: { type: "spring", stiffness: 300, damping: 22 }
									}
									className="p-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 shrink-0 inline-flex"
								>
									<ChevronDown className="w-4 h-4" aria-hidden="true" />
								</motion.span>
							</button>
						</h2>

						<AnimatePresence initial={false}>
							{expandedSection === "other" && (
								<motion.div
									initial={reduceMotion ? false : { height: 0, opacity: 0 }}
									animate={{ height: "auto", opacity: 1 }}
									exit={{ height: 0, opacity: 0 }}
									transition={
										reduceMotion
											? { duration: 0 }
											: { duration: 0.3, ease: "easeInOut" }
									}
									style={{ overflow: "hidden" }}
								>
									<div className="px-5 sm:px-6 pb-6 pt-1">
										<motion.div
											className="grid grid-cols-1 sm:grid-cols-2 gap-3"
											initial={reduceMotion ? false : "hidden"}
											animate="visible"
											variants={{
												visible: { transition: { staggerChildren: 0.04 } },
											}}
										>
											{otherProjects.map((mod) => {
												const Icon = PORTFOLIO_ICONS[mod.iconKey];
												return (
													<motion.button
														type="button"
														variants={cardVariants}
														whileHover={reduceMotion ? undefined : { y: -2 }}
														whileTap={
															reduceMotion ? undefined : { scale: 0.98 }
														}
														key={mod.id}
														onClick={() => setSelectedItem(mod)}
														className="text-left p-4 bg-slate-50/70 border border-slate-200/80 rounded-xl group/item hover:bg-white hover:border-purple-200 hover:shadow-sm transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600"
													>
														<div>
															<div className="flex items-center justify-between gap-2 mb-2">
																<div className="flex items-center gap-2.5">
																	<div className="p-1.5 rounded-lg bg-purple-50 border border-purple-100 text-purple-700 group-hover/item:scale-105 transition-transform duration-200">
																		<Icon
																			className="w-3.5 h-3.5"
																			aria-hidden="true"
																		/>
																	</div>
																	<span className="font-bold text-slate-900 text-xs sm:text-sm">
																		{mod.title}
																	</span>
																</div>
																<ArrowUpRight
																	className="w-3.5 h-3.5 text-slate-500 group-hover/item:text-purple-700 transition-colors shrink-0"
																	aria-hidden="true"
																/>
															</div>
															<p className="text-xs text-slate-600 font-medium leading-relaxed">
																{mod.desc}
															</p>
														</div>
														{mod.metrics && (
															<div className="mt-2.5 pt-2.5 border-t border-slate-200/60">
																<p className="text-[11px] font-semibold text-slate-600 group-hover/item:text-purple-700 transition-colors">
																	{mod.metrics}
																</p>
															</div>
														)}
													</motion.button>
												);
											})}
										</motion.div>
									</div>
								</motion.div>
							)}
						</AnimatePresence>
					</section>
				</div>
			</div>

			<PortfolioDetailModal
				item={selectedItem}
				isOpen={Boolean(selectedItem)}
				onClose={() => setSelectedItem(null)}
			/>
		</>
	);
}
