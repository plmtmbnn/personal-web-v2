"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
	X,
	CheckCircle2,
	Cpu,
	TrendingUp,
	Layers,
	UserPlus,
	Fingerprint,
	ShieldCheck,
	PenTool,
	CircleDollarSign,
	Inbox,
	BookText,
	Smartphone,
	LayoutDashboard,
	type LucideIcon,
} from "lucide-react";
import type { PortfolioIconKey, PortfolioItem } from "../data";

export const PORTFOLIO_ICONS: Record<PortfolioIconKey, LucideIcon> = {
	"user-plus": UserPlus,
	fingerprint: Fingerprint,
	"shield-check": ShieldCheck,
	"pen-tool": PenTool,
	"circle-dollar": CircleDollarSign,
	inbox: Inbox,
	"book-text": BookText,
	smartphone: Smartphone,
	"layout-dashboard": LayoutDashboard,
	cpu: Cpu,
	"trending-up": TrendingUp,
};

interface PortfolioDetailModalProps {
	item: PortfolioItem | null;
	isOpen: boolean;
	onClose: () => void;
}

export default function PortfolioDetailModal({
	item,
	isOpen,
	onClose,
}: PortfolioDetailModalProps) {
	const reduceMotion = useReducedMotion();
	const titleId = useId();
	const modalRef = useRef<HTMLDivElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!isOpen || !item) return;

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
	}, [isOpen, item, onClose]);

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

	const isIndigo = item?.themeColor === "indigo";
	const IconComponent = item ? PORTFOLIO_ICONS[item.iconKey] : Cpu;

	return (
		<AnimatePresence>
			{isOpen && item && (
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
							aria-label={`Close ${item.title} details`}
							className="absolute top-4 right-4 min-w-11 min-h-11 rounded-xl flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors z-20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
						>
							<X className="w-5 h-5" aria-hidden="true" />
						</button>

						<div className="p-6 sm:p-8 space-y-6 max-h-[85vh] overflow-y-auto">
							<div className="flex items-start gap-4 sm:gap-5 pr-12">
								<div
									className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0 border ${
										isIndigo
											? "bg-indigo-50 border-indigo-100 text-indigo-700"
											: "bg-purple-50 border-purple-100 text-purple-700"
									}`}
								>
									<IconComponent
										className="w-7 h-7 sm:w-8 sm:h-8"
										aria-hidden="true"
									/>
								</div>
								<div>
									<div className="flex items-center gap-2 mb-1">
										<span
											className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
												isIndigo
													? "bg-indigo-50 border-indigo-200 text-indigo-700"
													: "bg-purple-50 border-purple-200 text-purple-700"
											}`}
										>
											{item.category}
										</span>
									</div>
									<h2
										id={titleId}
										className="text-xl! sm:text-2xl! font-bold text-slate-900 tracking-tight"
									>
										{item.title}
									</h2>
									<p className="text-xs sm:text-sm font-semibold text-slate-600 mt-0.5">
										{item.tagline}
									</p>
								</div>
							</div>

							<div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5">
								<p className="text-slate-700 font-medium text-sm sm:text-base leading-relaxed">
									{item.fullDescription}
								</p>
							</div>

							<div>
								<div className="flex items-center gap-2 mb-3">
									<Layers
										className={`w-4 h-4 shrink-0 ${
											isIndigo ? "text-indigo-700" : "text-purple-700"
										}`}
										aria-hidden="true"
									/>
									<h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
										Key Architecture & Capabilities
									</h3>
								</div>
								<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
									{item.capabilities.map((cap) => (
										<div
											key={cap}
											className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 shadow-xs"
										>
											<CheckCircle2
												className={`w-4 h-4 shrink-0 mt-0.5 ${
													isIndigo ? "text-indigo-700" : "text-purple-700"
												}`}
												aria-hidden="true"
											/>
											<span className="text-xs sm:text-sm font-medium text-slate-700 leading-snug">
												{cap}
											</span>
										</div>
									))}
								</div>
							</div>

							<div>
								<div className="flex items-center gap-2 mb-3">
									<Cpu
										className={`w-4 h-4 shrink-0 ${
											isIndigo ? "text-indigo-700" : "text-purple-700"
										}`}
										aria-hidden="true"
									/>
									<h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
										Technology & Integrations
									</h3>
								</div>
								<div className="flex flex-wrap gap-2">
									{item.techHighlights.map((tech) => (
										<span
											key={tech}
											className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200/70 text-xs font-semibold text-slate-700"
										>
											{tech}
										</span>
									))}
								</div>
							</div>

							{item.metrics && (
								<div
									className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
										isIndigo
											? "bg-indigo-50 border-indigo-100 text-indigo-950"
											: "bg-purple-50 border-purple-100 text-purple-950"
									}`}
								>
									<div
										className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
											isIndigo
												? "bg-indigo-600 text-white"
												: "bg-purple-600 text-white"
										}`}
									>
										<TrendingUp className="w-4 h-4" aria-hidden="true" />
									</div>
									<div>
										<p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
											Impact & Efficiency
										</p>
										<p className="text-xs sm:text-sm font-bold mt-0.5">
											{item.metrics}
										</p>
									</div>
								</div>
							)}
						</div>
					</motion.div>
				</div>
			)}
		</AnimatePresence>
	);
}
