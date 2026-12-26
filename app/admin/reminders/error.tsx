"use client";

import { AlertCircle, RotateCw } from "lucide-react";

export default function RemindersError({
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	return (
		<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pt-20 sm:pt-24 pb-32 sm:pb-36">
			<div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
				<div className="flex flex-col items-center justify-center p-10 sm:p-12 bg-white border border-slate-200/80 rounded-3xl shadow-xs text-center">
					<div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200/70 flex items-center justify-center mb-4">
						<AlertCircle className="w-6 h-6 text-rose-600" />
					</div>
					<h2 className="text-lg font-bold text-slate-900 mb-2">
						Could not load reminders
					</h2>
					<p className="text-sm text-slate-600 max-w-sm mb-6">
						Unable to reach the reminder store. Check your connection and try
						again.
					</p>
					<button
						type="button"
						onClick={reset}
						className="inline-flex items-center gap-2 min-h-11 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-xs transition-colors cursor-pointer"
					>
						<RotateCw className="w-4 h-4" />
						Retry
					</button>
				</div>
			</div>
		</main>
	);
}
