import type { Metadata } from "next";
import { createMetadata } from "@/lib/shared/metadata";
import AdminStockExplorerView from "@/features/utils/stock-tools/stock-explorer/components/AdminStockExplorerView";

export const metadata: Metadata = createMetadata({
	title: "Stock Explorer Manager",
	description: "Manage IDX stock dataset and Redis cache.",
	path: "/utils/stock-explorer/admin",
	noIndex: true,
});

export default function StockExplorerAdminPage() {
	return <AdminStockExplorerView />;
}
