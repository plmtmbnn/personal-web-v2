"use client";

import { Skeleton } from "@/features/shared/components/Shimmer";

export default function BlogListLoading() {
	return (
		<main
			className="min-h-screen bg-slate-50/80 bg-dot-pattern relative overflow-x-hidden pb-32 sm:pb-36 pt-20 sm:pt-24"
			role="status"
			aria-live="polite"
			aria-label="Loading blog posts"
		>
			<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs">
					<Skeleton className="w-40 h-4 rounded-md mb-4" />
					<div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
						<div className="flex-1 space-y-3">
							<Skeleton className="w-64 sm:w-80 h-9 sm:h-10 rounded-xl" />
							<Skeleton className="w-full max-w-xl h-4 rounded-md" />
							<Skeleton className="w-3/4 max-w-md h-4 rounded-md" />
						</div>
						<div className="grid grid-cols-3 gap-4 sm:flex sm:items-center sm:gap-5">
							{[1, 2, 3].map((i) => (
								<div key={i} className="space-y-1.5 flex flex-col items-center">
									<Skeleton className="w-12 h-7 rounded-lg" />
									<Skeleton className="w-14 h-3 rounded-md" />
								</div>
							))}
						</div>
					</div>
				</div>

				<div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-xs">
					<div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4">
						<div className="flex flex-wrap items-center gap-1.5">
							{[1, 2, 3, 4, 5].map((i) => (
								<Skeleton key={i} className="w-24 h-11 rounded-xl" />
							))}
						</div>
						<div className="flex items-center gap-2 w-full md:w-auto">
							<Skeleton className="w-full md:w-60 h-11 rounded-xl" />
							<Skeleton className="w-32 h-11 rounded-xl" />
						</div>
					</div>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
					{[1, 2, 3, 4, 5, 6].map((i) => (
						<div
							key={i}
							className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs flex flex-col justify-between"
						>
							<div>
								<Skeleton className="w-full aspect-[16/10] rounded-2xl mb-4" />
								<Skeleton className="w-24 h-3.5 rounded-md mb-2.5" />
								<Skeleton className="w-full h-5 rounded-lg mb-2" />
								<Skeleton className="w-4/5 h-4 rounded-md" />
							</div>
							<div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
								<Skeleton className="w-16 h-3 rounded-md" />
								<Skeleton className="w-24 h-7 rounded-xl" />
							</div>
						</div>
					))}
				</div>
			</div>
		</main>
	);
}
