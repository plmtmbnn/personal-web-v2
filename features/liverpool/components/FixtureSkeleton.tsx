"use client";

export default function FixtureSkeleton() {
	return (
		<div
			aria-hidden="true"
			className="mx-auto w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white shadow-xs"
		>
			<div className="px-5 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-7">
				<div className="flex items-center justify-between gap-2">
					<div className="h-4 w-36 rounded bg-slate-200" />
					<div className="h-6 w-14 rounded-lg bg-slate-200" />
				</div>
				<div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:mt-6 sm:gap-6">
					<div className="flex flex-col items-center gap-2.5">
						<div className="size-16 rounded-2xl bg-slate-200 sm:size-20" />
						<div className="h-5 w-20 max-w-full rounded bg-slate-200 sm:w-28" />
					</div>
					<div className="h-4 w-5 rounded bg-slate-200" />
					<div className="flex flex-col items-center gap-2.5">
						<div className="size-16 rounded-2xl bg-slate-200 sm:size-20" />
						<div className="h-5 w-20 max-w-full rounded bg-slate-200 sm:w-28" />
					</div>
				</div>
			</div>
			<div className="flex flex-col items-center gap-2 border-t border-slate-100 px-5 py-5 sm:px-8 sm:py-6">
				<div className="h-7 w-64 max-w-full rounded bg-slate-200" />
				<div className="h-4 w-28 rounded bg-slate-200" />
				<div className="mt-2 h-9 w-56 max-w-full rounded-xl bg-slate-100" />
			</div>
			<div className="border-t border-slate-100 px-5 py-3.5 sm:flex sm:justify-end sm:px-8">
				<div className="h-11 w-full rounded-xl bg-slate-200 sm:w-48" />
			</div>
		</div>
	);
}

export function LiverpoolSkeleton() {
	return (
		<main
			role="status"
			aria-label="Loading Liverpool FC matchday hub"
			className="min-h-[100dvh] bg-slate-50/80 px-4 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+5.5rem))] pt-4 sm:px-6 sm:pb-32 sm:pt-6"
		>
			<div className="mx-auto flex min-h-[calc(100dvh-7.5rem)] w-full max-w-4xl flex-col animate-pulse motion-reduce:animate-none sm:min-h-[calc(100dvh-9.5rem)]">
				<div
					aria-hidden="true"
					className="flex items-start justify-between gap-3"
				>
					<div>
						<div className="h-11 w-32 rounded bg-slate-200" />
						<div className="mt-1 h-8 w-48 rounded bg-slate-200 sm:mt-2 sm:h-9 sm:w-64" />
					</div>
					<div className="h-11 w-24 rounded-xl bg-slate-200" />
				</div>
				<div className="flex flex-1 flex-col justify-center py-4 sm:py-6">
					<FixtureSkeleton />
				</div>
			</div>
		</main>
	);
}
