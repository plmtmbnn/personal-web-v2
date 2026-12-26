import type { Metadata } from "next";
import { createMetadata } from "@/lib/shared/metadata";
import { requireAuth } from "@/features/auth/server";
import { connection } from "next/server";

export const metadata: Metadata = createMetadata({
	title: "Stock Registry Manager",
	description: "Administrative IDX market registry and cache controls.",
	path: "/utils/stock-explorer/admin",
	noIndex: true,
});

/**
 * Stock Admin Server Layout:
 * Enforces centralized server-side authentication before the client page loads.
 */
export default async function StockAdminLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	await connection();
	await requireAuth({
		requireAdmin: true,
		redirectTo: "/utils/stock-explorer/admin",
	});

	return <>{children}</>;
}
