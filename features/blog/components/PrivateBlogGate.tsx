"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import PinGuard from "@/features/auth/PinGuard";

function PrivateContentReloader() {
	const router = useRouter();

	useEffect(() => {
		router.refresh();
	}, [router]);

	return (
		<div className="py-12 text-center text-sm font-medium text-slate-500">
			Loading protected entry...
		</div>
	);
}

export default function PrivateBlogGate() {
	return (
		<PinGuard>
			<PrivateContentReloader />
		</PinGuard>
	);
}
