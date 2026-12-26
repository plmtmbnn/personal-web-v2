export default function BlogEditorLoading() {
	return (
		<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pt-20 sm:pt-24 pb-32 sm:pb-36">
			<div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8 animate-pulse">
				<div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-3">
					<div className="h-4 w-56 bg-slate-200 rounded" />
					<div className="h-8 w-48 bg-slate-200 rounded-lg" />
					<div className="h-4 w-80 max-w-full bg-slate-200 rounded" />
				</div>
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
					<div className="lg:col-span-8 space-y-4">
						<div className="h-14 bg-white border border-slate-200 rounded-xl" />
						<div className="h-12 bg-white border border-slate-200 rounded-xl" />
						<div className="h-96 bg-white border border-slate-200 rounded-2xl" />
					</div>
					<div className="lg:col-span-4 space-y-4">
						<div className="h-96 bg-white border border-slate-200 rounded-2xl" />
					</div>
				</div>
			</div>
		</main>
	);
}
