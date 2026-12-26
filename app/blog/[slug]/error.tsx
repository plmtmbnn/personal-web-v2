"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { AlertTriangle, RefreshCw, ArrowLeft } from "lucide-react";
import { useEffect } from "react";

export default function BlogDetailError({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	useEffect(() => {
		if (process.env.NODE_ENV === "production") {
			Sentry.captureException(error);
		}
	}, [error]);

	return (
		<main className="min-h-screen bg-slate-50/80 bg-dot-pattern flex items-center justify-center p-4 pb-28 sm:pb-36">
			<div className="max-w-md w-full">
				<div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xs sm:shadow-md space-y-6 text-center">
					<div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 border border-rose-100/80 flex items-center justify-center text-rose-600 shadow-2xs">
						<AlertTriangle className="w-6 h-6" aria-hidden="true" />
					</div>

					<div className="space-y-1.5">
						<h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
							Failed to Load Article
						</h1>
						<p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed">
							We could not render this entry. Try again or return to the blog
							index.
						</p>
					</div>

					{process.env.NODE_ENV === "development" && (
						<div className="p-3.5 bg-rose-50 border border-rose-100 rounded-xl text-left">
							<p className="text-xs font-mono text-rose-800 break-all">
								{error.message}
							</p>
							{error.digest && (
								<p className="text-xs font-mono text-rose-600 mt-1.5">
									Digest: {error.digest}
								</p>
							)}
						</div>
					)}

					<div className="flex flex-col sm:flex-row gap-3 justify-center">
						<button
							type="button"
							onClick={reset}
							className="min-h-11 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-slate-800 transition-colors shadow-xs cursor-pointer active:scale-95"
						>
							<RefreshCw className="w-4 h-4" aria-hidden="true" />
							<span>Try Again</span>
						</button>
						<Link
							href="/blog"
							className="min-h-11 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-slate-200/80 text-slate-700 rounded-2xl text-xs font-bold uppercase tracking-wider hover:border-slate-300 transition-colors !no-underline"
						>
							<ArrowLeft className="w-4 h-4" aria-hidden="true" />
							<span>Back to Journal</span>
						</Link>
					</div>
				</div>
			</div>
		</main>
	);
}
