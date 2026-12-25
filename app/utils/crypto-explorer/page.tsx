import type { Metadata } from "next";
import CryptoExplorerView from "@/features/utils/stock-tools/crypto-explorer/components/View";

export const metadata: Metadata = {
	title: "Crypto Swing Explorer | Utilities",
	description:
		"1x Spot Dual-Playbook crypto swing scanner, ALT/BTC relative strength, spot taker CVD, perpetual funding filter, and paper simulator.",
};

export default function CryptoExplorerPage() {
	return <CryptoExplorerView />;
}
