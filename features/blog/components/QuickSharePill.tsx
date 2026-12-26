"use client";

import { useState, useCallback } from "react";
import { Share2, Link2, Check } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

interface QuickSharePillProps {
	title: string;
}

export default function QuickSharePill({ title }: QuickSharePillProps) {
	const [copied, setCopied] = useState(false);
	const reduceMotion = useReducedMotion();

	const handleCopy = useCallback(async () => {
		try {
			await navigator.clipboard.writeText(window.location.href);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// clipboard not available
		}
	}, []);

	const handleNativeShare = useCallback(async () => {
		if (typeof navigator !== "undefined" && navigator.share) {
			try {
				await navigator.share({
					title,
					url: window.location.href,
				});
				return;
			} catch {
				// Fallback to copy if cancelled or rejected
			}
		}
		handleCopy();
	}, [title, handleCopy]);

	return (
		<div className="inline-flex items-center gap-1.5">
			<button
				type="button"
				onClick={handleNativeShare}
				aria-label="Share or copy article link"
				className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-950 border border-slate-200/80 text-xs font-bold transition-[background-color,color] active:scale-95 shadow-2xs cursor-pointer"
			>
				<AnimatePresence mode="wait" initial={false}>
					{copied ? (
						<motion.span
							key="copied"
							initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0.8 }}
							className="inline-flex items-center gap-1.5 text-emerald-600 font-bold"
						>
							<Check className="w-3.5 h-3.5" aria-hidden="true" />
							<span>Copied</span>
						</motion.span>
					) : (
						<motion.span
							key="share"
							initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0.8 }}
							className="inline-flex items-center gap-1.5"
						>
							<Share2
								className="w-3.5 h-3.5 text-slate-500"
								aria-hidden="true"
							/>
							<span>Share</span>
						</motion.span>
					)}
				</AnimatePresence>
			</button>

			<button
				type="button"
				onClick={handleCopy}
				className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/80 transition-[background-color,color] active:scale-90 shadow-2xs cursor-pointer"
				aria-label="Copy article link"
			>
				{copied ? (
					<Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
				) : (
					<Link2 className="w-4 h-4" aria-hidden="true" />
				)}
			</button>
		</div>
	);
}
