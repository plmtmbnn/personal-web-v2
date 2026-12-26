"use client";

import { Skeleton } from "@/features/shared/components/Shimmer";

export default function BlogDetailLoading() {
	return (
		<main
			className="min-h-screen bg-slate-50/80 bg-dot-pattern relative overflow-x-hidden pb-32 print:overflow-visible print:pb-0"
			role="status"
			aria-live="polite"
			aria-label="Loading article"
		>
			<section className="relative w-full">
				<div className="relative w-full h-[36vh] sm:h-[44vh] min-h-[260px] sm:min-h-[380px] max-h-[500px] print:hidden">
					<Skeleton className="h-full w-full" />
				</div>

				<div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-20 -mt-16 sm:-mt-28">
					<div className="bg-white border border-slate-200/80 p-6 sm:p-10 lg:p-12 rounded-3xl shadow-xl shadow-slate-200/50 space-y-6">
						<div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
							<div className="flex items-center gap-3">
								<Skeleton className="w-28 h-6 rounded-md" />
								<Skeleton className="w-16 h-6 rounded-lg" />
							</div>
							<Skeleton className="w-28 h-11 rounded-xl" />
						</div>

						<div className="space-y-3">
							<Skeleton className="w-full h-9 sm:h-11 rounded-xl" />
							<Skeleton className="w-3/4 h-9 sm:h-11 rounded-xl" />
						</div>

						<Skeleton className="w-full max-w-2xl h-5 rounded-md" />

						<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-slate-100">
							<div className="flex items-center gap-3">
								<Skeleton className="w-10 h-10 rounded-2xl" />
								<div className="space-y-1.5">
									<Skeleton className="w-12 h-3 rounded-md" />
									<Skeleton className="w-28 h-4 rounded-md" />
								</div>
							</div>
							<div className="flex items-center gap-2">
								<Skeleton className="w-28 h-8 rounded-xl" />
								<Skeleton className="w-24 h-8 rounded-xl" />
							</div>
						</div>
					</div>
				</div>
			</section>

			<section className="max-w-4xl mx-auto px-4 sm:px-6 relative mt-8 sm:mt-12 space-y-10">
				<div className="w-full bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-10 lg:p-14 shadow-xs space-y-4">
					<Skeleton className="w-full h-4 rounded-full" />
					<Skeleton className="w-5/6 h-4 rounded-full" />
					<Skeleton className="w-full h-4 rounded-full" />
					<Skeleton className="w-4/6 h-4 rounded-full" />
					<Skeleton className="my-8 w-full h-64 rounded-3xl" />
					<Skeleton className="w-full h-4 rounded-full" />
					<Skeleton className="w-3/4 h-4 rounded-full" />
				</div>

				<div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-10 shadow-xs flex flex-col items-center gap-5">
					<Skeleton className="w-56 h-5 rounded-md" />
					<Skeleton className="w-full max-w-md h-11 rounded-2xl" />
				</div>
			</section>
		</main>
	);
}
