import { requireAuth } from "@/features/auth/server";
import { getMovementStateAction } from "@/features/movement/actions";
import MovementView from "@/features/movement/components/MovementView";
import { createMetadata } from "@/lib/shared/metadata";
import type { Metadata } from "next";

export const metadata: Metadata = createMetadata({
	title: "Daily Movement Snacks | Admin Hub",
	description:
		"Lightweight daily activity tracker for desk work movement breaks, habits, and active recovery.",
	path: "/admin/movement",
	noIndex: true,
});

export const dynamic = "force-dynamic";

export default async function AdminMovementPage() {
	await requireAuth({ requireAdmin: true, redirectTo: "/admin/movement" });

	const initialState = await getMovementStateAction();

	return (
		<main className="min-h-screen bg-slate-50/80 relative overflow-x-hidden pt-20 sm:pt-24 pb-32 sm:pb-36">
			<div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
				<MovementView initialState={initialState} />
			</div>
		</main>
	);
}
