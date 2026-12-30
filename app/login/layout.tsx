import type { Metadata } from "next";
import { createMetadata } from "@/lib/shared/metadata";

export const metadata: Metadata = createMetadata({
	title: "Sign In",
	description: "Authorized sign-in portal for administrative tools.",
	path: "/login",
	noIndex: true,
});

export default function LoginLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return children;
}
