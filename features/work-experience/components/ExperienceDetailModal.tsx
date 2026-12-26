"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
	X,
	Calendar,
	MapPin,
	CheckCircle2,
	Award,
	Building2,
	Cpu,
	ShieldCheck,
	LayoutDashboard,
	GraduationCap,
	type LucideIcon,
} from "lucide-react";
import type { Experience, ExperienceIconKey } from "../data";

export const EXPERIENCE_ICONS: Record<ExperienceIconKey, LucideIcon> = {
	cpu: Cpu,
	shield: ShieldCheck,
	layout: LayoutDashboard,
	graduation: GraduationCap,
};

interface ExperienceDetailModalProps {
	experience: Experience | null;
	isOpen: boolean;
	onClose: () => void;
}

export default function ExperienceDetailModal({
	experience,
	isOpen,
	onClose,
}: ExperienceDetailModalProps) {
	const reduceMotion = useReducedMotion();
	const titleId = useId();
	const modalRef = useRef<HTMLDivElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!isOpen || !experience) return;

		const previousFocus = document.activeElement as HTMLElement | null;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		const focusTimer = window.requestAnimationFrame(() => {
			closeButtonRef.current?.focus();
		});

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", handleKeyDown);

		return () => {
			window.cancelAnimationFrame(focusTimer);
			window.removeEventListener("keydown", handleKeyDown);
			document.body.style.overflow = previousOverflow;
			previousFocus?.focus();
		};
	}, [isOpen, experience, onClose]);

	const handleKeyDownTrap = useCallback((e: React.KeyboardEvent) => {
		if (e.key !== "Tab" || !modalRef.current) return;
		const focusable = modalRef.current.querySelectorAll<HTMLElement>(
			'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
		);
		if (focusable.length === 0) return;

		const first = focusable[0];
		const last = focusable[focusable.length - 1];

		if (e.shiftKey && document.activeElement === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && document.activeElement === last) {
			e.preventDefault();
			first.focus();
		}
	}, []);

	const Icon = experience ? EXPERIENCE_ICONS[experience.iconKey] : Cpu;

	return (
		<AnimatePresence>
			{isOpen && experience && (
				<div
					ref={modalRef}
					role="dialog"
					aria-modal="true"
					aria-labelledby={titleId}
					onKeyDown={handleKeyDownTrap}
					className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain"
				>
					<motion.div
						initial={reduceMotion ? false : { opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
						className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
						onClick={onClose}
					/>

					<motion.div
						initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 16 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={
							reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 16 }
						}
						transition={
							reduceMotion
								? { duration: 0 }
								: { duration: 0.2, ease: "easeOut" }
						}
						className="relative w-full max-w-2xl bg-white border border-slate-200/90 rounded-[2rem] shadow-xl shadow-slate-900/15 overflow-hidden z-10 my-auto"
					>
						<button
							ref={closeButtonRef}
							type="button"
							onClick={onClose}
							aria-label={`Close ${experience.company} details`}
							className="absolute top-4 right-4 min-w-11 min-h-11 rounded-xl flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors z-20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
						>
							<X className="w-5 h-5" aria-hidden="true" />
						</button>

						<div className="p-6 sm:p-8 space-y-6 max-h-[85vh] overflow-y-auto">
							<div className="flex items-start gap-4 sm:gap-5 pr-12">
								<div
									className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${experience.color}`}
								>
									<Icon className="w-7 h-7" aria-hidden="true" />
								</div>
								<div className="space-y-1">
									<div className="flex flex-wrap items-center gap-2">
										<h2
											id={titleId}
											className="text-xl! sm:text-2xl! font-bold text-slate-900 tracking-tight"
										>
											{experience.company}
										</h2>
										<span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
											{experience.industry}
										</span>
									</div>
									{experience.legalName && (
										<p className="text-xs text-slate-600 font-medium">
											{experience.legalName}
										</p>
									)}
									<div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 pt-0.5">
										<MapPin className="w-3.5 h-3.5" aria-hidden="true" />
										<span>{experience.location}</span>
									</div>
								</div>
							</div>

							{experience.fullOverview && (
								<div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5">
									<p className="text-slate-700 font-medium text-sm sm:text-base leading-relaxed">
										{experience.fullOverview}
									</p>
								</div>
							)}

							{experience.impact && (
								<div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center gap-3.5 text-indigo-950">
									<div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
										<Building2 className="w-4 h-4" aria-hidden="true" />
									</div>
									<div>
										<p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
											Organizational Impact
										</p>
										<p className="text-xs sm:text-sm font-bold mt-0.5">
											{experience.impact}
										</p>
									</div>
								</div>
							)}

							<div className="space-y-6">
								<h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
									Roles & Responsibilities
								</h3>

								<div className="space-y-5">
									{experience.positions.map((pos) => (
										<div
											key={pos.title}
											className="p-5 bg-slate-50/70 border border-slate-200/80 rounded-2xl space-y-4"
										>
											<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
												<h4 className="text-base font-bold text-slate-900">
													{pos.title}
												</h4>
												<span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-slate-200/80 rounded-full text-xs font-semibold text-slate-700 shrink-0 w-fit">
													<Calendar
														className="w-3.5 h-3.5 text-indigo-600"
														aria-hidden="true"
													/>
													{pos.period}
												</span>
											</div>

											<ul className="space-y-2">
												{pos.responsibilities.map((resp) => (
													<li
														key={resp}
														className="flex gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed font-medium"
													>
														<CheckCircle2
															className="w-4 h-4 mt-0.5 text-indigo-600 shrink-0"
															aria-hidden="true"
														/>
														<span>{resp}</span>
													</li>
												))}
											</ul>

											{pos.highlights && pos.highlights.length > 0 && (
												<div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
													<div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 uppercase tracking-wider">
														<Award
															className="w-4 h-4 text-amber-700"
															aria-hidden="true"
														/>
														<span>Key Achievements</span>
													</div>
													<ul className="space-y-1 list-disc pl-4">
														{pos.highlights.map((h) => (
															<li
																key={h}
																className="text-xs font-semibold text-amber-950 leading-relaxed"
															>
																{h}
															</li>
														))}
													</ul>
												</div>
											)}

											{pos.skills && pos.skills.length > 0 && (
												<div className="pt-2 border-t border-slate-200/60">
													<div className="flex items-center gap-1.5 mb-2 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
														<Cpu className="w-3.5 h-3.5" aria-hidden="true" />
														<span>Technologies & Practices</span>
													</div>
													<div className="flex flex-wrap gap-1.5">
														{pos.skills.map((skill) => (
															<span
																key={skill}
																className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
															>
																{skill}
															</span>
														))}
													</div>
												</div>
											)}
										</div>
									))}
								</div>
							</div>
						</div>
					</motion.div>
				</div>
			)}
		</AnimatePresence>
	);
}
