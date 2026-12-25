/**
 * Centralized Investment & Risk Thresholds.
 * Used across the engine, regime scorers, permissions matrix, and alerts.
 */

export interface InvestmentThresholds {
	// Global Liquidity
	dxy: {
		strong: number;
		neutral: number;
		weak: number;
		fallbackWeak: number;
		fallbackStrong: number;
		overnightRallyPct: number;
	};
	us10y: {
		stress: number;
		neutral: number;
	};
	realYield: {
		benign: number;
		restrictive: number;
	};
	hySpread: {
		healthy: number;
		stress: number;
		rampLow: number;
		rampHigh: number;
	};
	vix: {
		calm: number;
		elevated: number;
		panic: number;
		rampLow: number;
		rampHigh: number;
	};

	// Indonesia / IHSG
	ihsg: {
		correctionDrawdownPct: number;
		bearDrawdownPct: number;
		overnightSelloffPct: number;
		foreignFlow5dBullIdr: number;
		foreignFlow5dBearIdr: number;
		downsideVolCapPct: number;
	};
	usdIdr: {
		stressLevel: number;
		watchLevel: number;
		ma50WatchPct: number;
		ma50StressPct: number;
		roc20StressPct: number;
		overnightSurgePct: number;
	};

	// Crypto
	crypto: {
		overnightShockPct: number;
		fundingOverheated: number;
		fundingHeavilyNegative: number;
		fundingNeutralScore: number;
		stablecoinExpansionPct: number;
		stablecoinContractionPct: number;
		altcoinBtcDominanceMax: number;
		altcoinAdjustedBtcDominanceMax: number;
		downsideVolCapPct: number;
		mvrv: {
			accumulation: number;
			fairValueMax: number;
			overheat: number;
			extremeOverheat: number;
		};
	};

	// Technical Filters & Buffers
	technical: {
		maHysteresisPct: number;
		ihsgMaHysteresisPct: number;
		cryptoMaHysteresisPct: number;
	};

	// Macro Liquidity & Policy Indicators
	macro: {
		m2YoY: {
			contraction: number;
			expansion: number;
		};
		cpiYoY: {
			benign: number;
			sticky: number;
		};
		biRate: {
			restrictive: number;
			neutral: number;
		};
	};

	// Scoring & Coverage
	scoring: {
		riskOnMin: number;
		selectiveMin: number;
		defensiveMin: number;
		minCoverageFull: number;
		minCoveragePartial: number;
	};
}

export const DEFAULT_THRESHOLDS: InvestmentThresholds = {
	dxy: {
		strong: 104.5,
		neutral: 101.5,
		weak: 100.0,
		fallbackWeak: 98.0,
		fallbackStrong: 107.0,
		overnightRallyPct: 0.7,
	},
	us10y: {
		stress: 4.5,
		neutral: 3.8,
	},
	realYield: {
		benign: 0.5,
		restrictive: 2.4,
	},
	hySpread: {
		healthy: 3.8,
		stress: 5.0,
		rampLow: 3.2,
		rampHigh: 5.5,
	},
	vix: {
		calm: 16.0,
		elevated: 22.0,
		panic: 28.0,
		rampLow: 14.0,
		rampHigh: 30.0,
	},
	macro: {
		m2YoY: {
			contraction: 0.0,
			expansion: 4.0,
		},
		cpiYoY: {
			benign: 2.5,
			sticky: 3.5,
		},
		biRate: {
			restrictive: 6.0,
			neutral: 5.5,
		},
	},
	ihsg: {
		correctionDrawdownPct: 10.0,
		bearDrawdownPct: 20.0,
		overnightSelloffPct: -1.5,
		foreignFlow5dBullIdr: 2.5e12,
		foreignFlow5dBearIdr: -2.5e12,
		downsideVolCapPct: 16.0,
	},
	usdIdr: {
		stressLevel: 16400,
		watchLevel: 15900,
		ma50WatchPct: 0.5,
		ma50StressPct: 2.0,
		roc20StressPct: 3.0,
		overnightSurgePct: 0.6,
	},
	crypto: {
		overnightShockPct: 5.0,
		fundingOverheated: 0.035, // 0.035% per 8h (7D rolling avg)
		fundingHeavilyNegative: -0.015,
		fundingNeutralScore: 55,
		stablecoinExpansionPct: 2.0,
		stablecoinContractionPct: -1.5,
		altcoinBtcDominanceMax: 59.0,
		altcoinAdjustedBtcDominanceMax: 63.0,
		downsideVolCapPct: 36.0,
		mvrv: {
			accumulation: 1.0,
			fairValueMax: 2.4,
			overheat: 2.8,
			extremeOverheat: 3.2,
		},
	},
	technical: {
		maHysteresisPct: 1.0,
		ihsgMaHysteresisPct: 1.0,
		cryptoMaHysteresisPct: 3.0,
	},
	scoring: {
		riskOnMin: 65,
		selectiveMin: 45,
		defensiveMin: 30,
		minCoverageFull: 0.7,
		minCoveragePartial: 0.5,
	},
};
