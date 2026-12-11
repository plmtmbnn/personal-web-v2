export interface ExternalCheckItem {
	id: string;
	label: string;
	provider: string;
	url: string;
	readingRule: string;
}

export type ExternalCheckGroup = "macro" | "indonesia" | "crypto";

export const EXTERNAL_CHECKS: Record<ExternalCheckGroup, ExternalCheckItem[]> =
	{
		macro: [
			{
				id: "cme-fedwatch",
				label: "CME FedWatch Rate Probabilities",
				provider: "CME Group",
				url: "https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html",
				readingRule:
					"Markets reprice on > 25 bps shifts in forward cut/hike odds, not static FEDFUNDS prints.",
			},
		],
		indonesia: [
			{
				id: "id10y-spread",
				label: "INDOGB 10Y & ID10Y-US10Y Spread",
				provider: "TradingView",
				url: "https://www.tradingview.com/symbols/TVC-ID10Y/",
				readingRule:
					"Spread < 200 bps signals Rupiah capital-flight risk; > 275 bps provides a foreign carry cushion.",
			},
			{
				id: "indonesia-5y-cds",
				label: "Indonesia 5Y Sovereign CDS",
				provider: "WorldGovernmentBonds",
				url: "https://www.worldgovernmentbonds.com/cds-historical-data/indonesia/",
				readingRule:
					"< 75 bps indicates calm sovereign risk; > 100 bps warns of foreign risk-off.",
			},
			{
				id: "idx-rg-lq45",
				label: "IDX Regular Market Flow & LQ45 Valuation",
				provider: "IDX / Stockbit",
				url: "https://www.idx.co.id/en/market-data/trading-summary/stock-summary/",
				readingRule:
					"Confirm foreign flow is Regular Market (RG) rather than one-off Nego crossings; check LQ45 P/E (< 12x value, > 16x stretched).",
			},
			{
				id: "id-export-commodities",
				label: "Newcastle Coal, CPO & LME Nickel",
				provider: "TradingEconomics",
				url: "https://tradingeconomics.com/commodities",
				readingRule:
					"Coal, palm oil, and nickel drive Indonesia's real trade surplus and commodity miner earnings.",
			},
			{
				id: "bi-srbi-reserves",
				label: "BI SRBI Yields & FX Reserves",
				provider: "Bank Indonesia",
				url: "https://www.bi.go.id/en/statistik/indikator/data-cadangan-devisa.aspx",
				readingRule:
					"High SRBI yields defend USD/IDR but tighten domestic banking liquidity.",
			},
		],
		crypto: [
			{
				id: "spot-btc-etf-flows",
				label: "US Spot BTC & ETH ETF Net Flows",
				provider: "Farside Investors",
				url: "https://farside.co.uk/btc/",
				readingRule:
					"Sustained 5-day ETF net outflows override bullish short-term chart breakouts.",
			},
			{
				id: "sth-realized-nupl",
				label: "STH Realized Price & NUPL",
				provider: "Checkonchain",
				url: "https://charts.checkonchain.com/",
				readingRule:
					"Healthy bull trends hold above Short-Term Holder realized cost basis; losing it risks multi-week flushes.",
			},
			{
				id: "coinglass-liquidations",
				label: "Aggregate Funding & Liquidation Heatmap",
				provider: "Coinglass",
				url: "https://www.coinglass.com/FundingRate",
				readingRule:
					"Verify OI-weighted multi-exchange funding and nearby liquidation clusters before swing entries.",
			},
		],
	};
