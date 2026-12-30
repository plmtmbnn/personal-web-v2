import type { Metadata } from "next";
import { Suspense } from "react";
import UnauthorizedView from "@/features/auth/components/UnauthorizedView";
import { createMetadata } from "@/lib/shared/metadata";

export const metadata: Metadata = createMetadata({
	title: "Access Restricted",
	description:
		"Authorization required to access this restricted administrative portal.",
	path: "/unauthorized",
	noIndex: true,
});

interface UnauthorizedPageProps {
	searchParams?: Promise<{
		message?: string;
	}>;
}

export default async function UnauthorizedPage({
	searchParams,
}: UnauthorizedPageProps) {
	const params = searchParams ? await searchParams : {};

	return (
		<Suspense fallback={null}>
			<UnauthorizedView initialMessage={params?.message} />
		</Suspense>
	);
}
