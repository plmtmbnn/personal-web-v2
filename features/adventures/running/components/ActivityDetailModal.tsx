"use client";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
	X,
	Calendar,
	Route,
	Gauge,
	Clock,
	Flame,
	BarChart3,
	Check,
	ImageIcon,
	Loader2,
	Activity as ActivityIcon,
	Mountain,
	Sun,
	Moon,
	Share2,
} from "lucide-react";
import { format } from "date-fns";
import type {
	StravaRunActivity,
	StravaSplitMetric,
} from "@/services/strava/service";
import {
	calculateActivitySplits,
	formatDurationClock,
	formatPaceClock,
	formatStravaSplits,
	parseLocalRunDate,
	type ActivitySplit,
} from "../utils/splits";

interface ActivityDetailModalProps {
	activity: StravaRunActivity | null;
	onClose: () => void;
}

const FONT = {
	hero: "800 72px 'Varela Round', system-ui, sans-serif",
	heroUnit: "700 20px 'Varela Round', system-ui, sans-serif",
	title: "700 16px 'Varela Round', system-ui, sans-serif",
	subtitle: "700 11px 'Varela Round', system-ui, sans-serif",
	label: "700 9px 'Varela Round', system-ui, sans-serif",
	statValue: "800 22px 'Varela Round', system-ui, sans-serif",
	statLabel: "700 9px 'Varela Round', system-ui, sans-serif",
	splitKm: "700 11px 'JetBrains Mono', monospace",
	splitPace: "700 10px 'JetBrains Mono', monospace",
	splitHr: "700 9px 'JetBrains Mono', monospace",
	watermark: "600 9px 'Varela Round', system-ui, sans-serif",
	summaryBold: "800 13px 'Varela Round', system-ui, sans-serif",
	badge: "700 10px 'Varela Round', system-ui, sans-serif",
};

type CanvasTheme = "light" | "dark";

// 2-color theme system: primary (text) + muted (secondary)
const THEME_COLORS = {
	light: {
		primary: "#000000",
		divider: "#000000",
		barTrack: "rgba(0, 0, 0, 0.08)",
		barFill: "#000000",
	},
	dark: {
		primary: "#ffffff",
		divider: "#ffffff",
		barTrack: "rgba(255, 255, 255, 0.12)",
		barFill: "#ffffff",
	},
} as const;

function getColors(theme: CanvasTheme) {
	return THEME_COLORS[theme];
}

// Draw rounded rectangle on canvas 2D
function drawCanvasRoundedRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number,
) {
	ctx.beginPath();
	ctx.moveTo(x + radius, y);
	ctx.lineTo(x + width - radius, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
	ctx.lineTo(x + width, y + height - radius);
	ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
	ctx.lineTo(x + radius, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
	ctx.lineTo(x, y + radius);
	ctx.quadraticCurveTo(x, y, x + radius, y);
	ctx.closePath();
}

// Canvas exporter: overview high-contrast flat sticker
function renderOverviewImageToCanvas(
	activity: StravaRunActivity,
	derived: {
		formattedDate: string;
		formattedTime: string;
		distanceKm: string;
		formattedPace: string;
		formattedMovingDuration: string;
		hasElevation: boolean;
		hasHeartRate: boolean;
	},
	_splits: ActivitySplit[],
	theme: CanvasTheme = "light",
	scale = 2,
): HTMLCanvasElement {
	const W = 420;
	const pad = 28;
	const innerW = W - pad * 2;

	// Count stat rows: always row1 (pace+time), row2 only if elev or HR
	const hasRow2 =
		derived.hasElevation ||
		(derived.hasHeartRate && activity.average_heartrate);

	// Dynamic height calculation
	let contentH = 0;
	contentH += 68; // hero distance
	contentH += 6; // gap
	contentH += 16; // unit "KILOMETERS"
	contentH += 24; // divider gap
	contentH += 1; // divider line
	contentH += 20; // gap below divider
	contentH += 38; // stat row 1 (pace + time)
	if (hasRow2) {
		contentH += 12; // gap between stat rows
		contentH += 38; // stat row 2 (elev + HR)
	}

	const H = contentH + pad * 2;

	const canvas = document.createElement("canvas");
	canvas.width = W * scale;
	canvas.height = H * scale;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas context unavailable");

	const C = getColors(theme);

	ctx.scale(scale, scale);
	ctx.clearRect(0, 0, W, H);

	let y = pad;

	// Hero distance
	ctx.fillStyle = C.primary;
	ctx.font = FONT.hero;
	ctx.fillText(derived.distanceKm, pad - 4, y + 62);
	y += 68 + 6;

	// Unit label
	ctx.fillStyle = C.primary;
	ctx.font = FONT.heroUnit;
	ctx.letterSpacing = "6px";
	ctx.fillText("KILOMETERS", pad, y + 14);
	ctx.letterSpacing = "0px";
	y += 16 + 24;

	// Horizontal divider
	ctx.strokeStyle = C.divider;
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(pad, y);
	ctx.lineTo(pad + innerW, y);
	ctx.stroke();
	y += 1 + 20;

	// Stats row 1: pace and time (always 2 columns)
	const row1ColW = innerW / 2;
	const row1Stats = [
		{ value: derived.formattedPace, label: "PACE" },
		{ value: derived.formattedMovingDuration, label: "TIME" },
	];
	row1Stats.forEach((stat, i) => {
		const sx = pad + i * row1ColW;
		ctx.fillStyle = C.primary;
		ctx.font = FONT.statValue;
		ctx.fillText(stat.value, sx, y + 18);
		ctx.fillStyle = C.primary;
		ctx.font = FONT.statLabel;
		ctx.letterSpacing = "1.5px";
		ctx.fillText(stat.label, sx, y + 34);
		ctx.letterSpacing = "0px";
	});
	y += 38;

	// Stats row 2: elevation and HR (if available)
	if (hasRow2) {
		y += 12;
		const row2Stats: Array<{ value: string; label: string }> = [];

		if (derived.hasElevation) {
			row2Stats.push({
				value: `+${Math.round(activity.total_elevation_gain)}m`,
				label: "ELEVATION",
			});
		}
		if (derived.hasHeartRate && activity.average_heartrate) {
			const avgHr = Math.round(activity.average_heartrate);
			row2Stats.push({
				value: `${avgHr}`,
				label: "AVG HR",
			});
		}

		const row2ColW = innerW / Math.max(row2Stats.length, 1);
		row2Stats.forEach((stat, i) => {
			const sx = pad + i * row2ColW;
			ctx.fillStyle = C.primary;
			ctx.font = FONT.statValue;
			ctx.fillText(stat.value, sx, y + 18);
			ctx.fillStyle = C.primary;
			ctx.font = FONT.statLabel;
			ctx.letterSpacing = "1.5px";
			ctx.fillText(stat.label, sx, y + 34);
			ctx.letterSpacing = "0px";
		});
		y += 38;
	}

	return canvas;
}

// Canvas exporter: splits high-contrast multi-column pace bars
function renderSplitsImageToCanvas(
	_activity: StravaRunActivity,
	_derived: {
		formattedDate: string;
		formattedTime: string;
		distanceKm: string;
		formattedPace: string;
		formattedMovingDuration: string;
	},
	splits: ActivitySplit[],
	theme: CanvasTheme = "light",
	scale = 2,
): HTMLCanvasElement {
	const pad = 24;
	const splitRowH = 24;
	const barH = 16;
	const splitsToRender = splits;

	// Multi-column: every 10 splits gets a new column
	const colCount = Math.max(1, Math.ceil(splitsToRender.length / 10));
	const rowsPerCol = Math.ceil(splitsToRender.length / colCount);

	// Column layout: [KM 28] [gap 4] [bar flex] [gap 6] [pace 44] [gap 4] [HR 32]
	const kmW = 28;
	const paceW = 44;
	const hrW = 34;
	const gaps = 14; // 4+6+4
	const barMaxW = 80;
	const colW = kmW + barMaxW + paceW + hrW + gaps;
	const colGap = 20;
	const innerW = colCount * colW + (colCount - 1) * colGap;
	const W = innerW + pad * 2;

	// Header height & layout
	const headerH = 14 + 8 + 1 + 12; // header text (14) + gap (8) + divider (1) + gap (12)
	const splitsBlockH = rowsPerCol * splitRowH;
	const H = pad * 2 + headerH + splitsBlockH;

	const canvas = document.createElement("canvas");
	canvas.width = W * scale;
	canvas.height = H * scale;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas context unavailable");

	const C = getColors(theme);

	ctx.scale(scale, scale);
	ctx.clearRect(0, 0, W, H);

	let y = pad;

	// Column headers (KM, pace, HR/time)
	const hasHr = splitsToRender.some((s) => Boolean(s.heartrate));
	ctx.fillStyle = C.primary;
	ctx.font = FONT.statLabel;

	for (let col = 0; col < colCount; col++) {
		const colX = pad + col * (colW + colGap);
		const barX = colX + kmW + 4;
		const paceX = barX + barMaxW + 6;
		const rightX = colX + colW;

		// KM header
		ctx.letterSpacing = "1.5px";
		ctx.fillText("KM", colX, y + 11);

		// Pace header
		ctx.fillText("PACE", paceX, y + 11);

		// HR / Time header
		ctx.textAlign = "right";
		ctx.fillText(hasHr ? "HR" : "TIME", rightX, y + 11);
		ctx.textAlign = "left";
		ctx.letterSpacing = "0px";
	}
	y += 14 + 8;

	// Horizontal divider
	ctx.strokeStyle = C.divider;
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(pad, y);
	ctx.lineTo(pad + innerW, y);
	ctx.stroke();
	y += 1 + 12;

	// Compute pace range for bar scaling
	const splitPaces = splitsToRender.map((s) => s.paceSeconds);
	const minPace = splitPaces.length > 0 ? Math.min(...splitPaces) : 0;
	const maxPace = splitPaces.length > 0 ? Math.max(...splitPaces) : 0;
	const paceSpread = Math.max(maxPace - minPace, 1);

	// Splits: multi-column layout with bars
	const splitStartY = y;

	for (let col = 0; col < colCount; col++) {
		const colX = pad + col * (colW + colGap);
		const colSplits = splitsToRender.slice(
			col * rowsPerCol,
			(col + 1) * rowsPerCol,
		);

		colSplits.forEach((item, rowIdx) => {
			const rowY = splitStartY + rowIdx * splitRowH;
			const barCenterY = rowY + (splitRowH - barH) / 2;

			// KM number
			ctx.fillStyle = C.primary;
			ctx.font = FONT.splitKm;
			const kmLabel = item.distanceKm < 1 ? `${item.split}*` : `${item.split}`;
			ctx.fillText(kmLabel, colX, rowY + splitRowH / 2 + 4);

			// Bar (pace-proportional)
			const barX = colX + kmW + 4;
			const paceRatio = 1 - (item.paceSeconds - minPace) / paceSpread;
			const barWidth = Math.max(
				barMaxW * 0.3,
				Math.min(barMaxW, barMaxW * (0.3 + paceRatio * 0.7)),
			);

			// Background track
			drawCanvasRoundedRect(ctx, barX, barCenterY, barMaxW, barH, 3);
			ctx.fillStyle = C.barTrack;
			ctx.fill();

			// Active bar
			drawCanvasRoundedRect(ctx, barX, barCenterY, barWidth, barH, 3);
			ctx.fillStyle = C.barFill;
			ctx.fill();

			// Pace text (after bar)
			const paceX = barX + barMaxW + 6;
			ctx.fillStyle = C.primary;
			ctx.font = FONT.splitPace;
			ctx.fillText(item.paceFormatted, paceX, rowY + splitRowH / 2 + 4);

			// HR or moving time
			ctx.textAlign = "right";
			const rightX = colX + colW;
			ctx.fillStyle = C.primary;
			ctx.font = FONT.splitHr;
			if (item.heartrate) {
				ctx.fillText(`${item.heartrate}`, rightX, rowY + splitRowH / 2 + 4);
			} else {
				ctx.fillText(
					item.movingTimeFormatted,
					rightX,
					rowY + splitRowH / 2 + 4,
				);
			}
			ctx.textAlign = "left";
		});
	}

	return canvas;
}

export default function ActivityDetailModal({
	activity,
	onClose,
}: ActivityDetailModalProps) {
	const [activeTab, setActiveTab] = useState<"overview" | "splits">("overview");
	const [copiedTab, setCopiedTab] = useState<"overview" | "splits" | null>(
		null,
	);
	const [copiedLink, setCopiedLink] = useState(false);
	const [isCopying, setIsCopying] = useState(false);
	const [exportTheme, setExportTheme] = useState<CanvasTheme>("light");
	const [rawSplits, setRawSplits] = useState<StravaSplitMetric[] | null>(null);
	const [isLoadingSplits, setIsLoadingSplits] = useState(false);
	const modalRef = useRef<HTMLDivElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const reduceMotion = useReducedMotion();
	const safeReduceMotion = Boolean(reduceMotion);

	// Reset & fetch real Strava splits when activity opens
	useEffect(() => {
		setActiveTab("overview");
		setCopiedTab(null);
		setIsCopying(false);
		setRawSplits(null);

		if (!activity?.id) return;

		let isMounted = true;
		setIsLoadingSplits(true);

		fetch(`/api/strava/activity/${activity.id}/splits`)
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (
					isMounted &&
					data?.splits &&
					Array.isArray(data.splits) &&
					data.splits.length > 0
				) {
					setRawSplits(data.splits);
				}
			})
			.catch((err) => {
				console.warn("Could not fetch real Strava activity splits:", err);
			})
			.finally(() => {
				if (isMounted) setIsLoadingSplits(false);
			});

		return () => {
			isMounted = false;
		};
	}, [activity?.id]);

	useEffect(() => {
		if (!activity) return;
		const previousFocus = document.activeElement as HTMLElement | null;
		closeButtonRef.current?.focus();
		return () => previousFocus?.focus();
	}, [activity?.id]);

	// Escape key listener and body scroll lock
	useEffect(() => {
		if (!activity) return;
		const previousOverflow = document.body.style.overflow;

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
			} else if (e.key === "Tab") {
				const controls = modalRef.current?.querySelectorAll<HTMLElement>(
					'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
				);
				if (!controls?.length) return;
				const first = controls[0];
				const last = controls[controls.length - 1];
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		document.body.style.overflow = "hidden";

		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.body.style.overflow = previousOverflow;
		};
	}, [activity, onClose]);

	// Real splits from Strava API or fallback proportional splits
	const isEstimatedSplits = !(rawSplits && rawSplits.length > 0);
	const splits = useMemo(() => {
		if (!activity) return [];
		if (rawSplits && rawSplits.length > 0) {
			return formatStravaSplits(rawSplits);
		}
		return calculateActivitySplits(activity);
	}, [activity, rawSplits]);

	// Derived metrics formatting
	const derivedData = useMemo(() => {
		if (!activity) return null;

		const date = parseLocalRunDate(activity.start_date_local);
		const formattedDate = date
			? format(date, "EEEE, MMMM d, yyyy")
			: "Date unavailable";
		const formattedTime = date ? format(date, "h:mm a") : "";
		const distanceKm = (activity.distance / 1000).toFixed(2);

		const paceSeconds =
			activity.distance > 0
				? activity.moving_time / (activity.distance / 1000)
				: 0;
		const clockPace = formatPaceClock(activity.distance, activity.moving_time);
		const formattedPace = clockPace === "N/A" ? "N/A" : `${clockPace}/km`;
		const formattedMovingDuration = formatDurationClock(activity.moving_time);

		const hasElevation =
			typeof activity.total_elevation_gain === "number" &&
			activity.total_elevation_gain > 0;
		const hasHeartRate = Boolean(
			activity.has_heartrate &&
				activity.average_heartrate &&
				activity.average_heartrate > 0,
		);

		return {
			formattedDate,
			formattedTime,
			distanceKm,
			paceSeconds,
			formattedPace,
			formattedMovingDuration,
			hasElevation,
			hasHeartRate,
		};
	}, [activity]);

	// Splits min/max bounds for bar scaling
	const splitPaces = useMemo(() => splits.map((s) => s.paceSeconds), [splits]);
	const minSplitPaceSec = splitPaces.length > 0 ? Math.min(...splitPaces) : 0;
	const maxSplitPaceSec = splitPaces.length > 0 ? Math.max(...splitPaces) : 0;
	const fastestSplit = useMemo(() => splits.find((s) => s.isFastest), [splits]);

	// Copy to clipboard as a rendered visual PNG IMAGE with transparent background
	const handleCopyImage = useCallback(
		async (type: "overview" | "splits") => {
			if (!activity || !derivedData || isCopying) return;

			setIsCopying(true);
			try {
				const canvas =
					type === "overview"
						? renderOverviewImageToCanvas(
								activity,
								derivedData,
								splits,
								exportTheme,
								2,
							)
						: renderSplitsImageToCanvas(
								activity,
								derivedData,
								splits,
								exportTheme,
								2,
							);

				await new Promise<void>((resolve, reject) => {
					canvas.toBlob(async (blob) => {
						if (!blob) {
							reject(new Error("Canvas toBlob generation failed"));
							return;
						}

						try {
							if (
								typeof ClipboardItem !== "undefined" &&
								navigator.clipboard?.write
							) {
								await navigator.clipboard.write([
									new ClipboardItem({ "image/png": blob }),
								]);
								setCopiedTab(type);
								setTimeout(() => setCopiedTab(null), 2200);
								resolve();
							} else {
								const link = document.createElement("a");
								link.download = `strava-run-${type}-${Date.now()}.png`;
								link.href = canvas.toDataURL("image/png");
								link.click();
								setCopiedTab(type);
								setTimeout(() => setCopiedTab(null), 2200);
								resolve();
							}
						} catch (_clipErr) {
							const link = document.createElement("a");
							link.download = `strava-run-${type}-${Date.now()}.png`;
							link.href = canvas.toDataURL("image/png");
							link.click();
							setCopiedTab(type);
							setTimeout(() => setCopiedTab(null), 2200);
							resolve();
						}
					}, "image/png");
				});
			} catch (err) {
				console.error("Failed to copy activity image to clipboard:", err);
			} finally {
				setIsCopying(false);
			}
		},
		[activity, derivedData, splits, isCopying, exportTheme],
	);

	// Share activity via native Web Share API or copy direct link to clipboard
	const handleShare = useCallback(async () => {
		if (!activity || !derivedData) return;

		const shareUrl =
			typeof window !== "undefined"
				? `${window.location.origin}/adventures/running?activity=${activity.id}`
				: `https://polmatambunan.my.id/adventures/running?activity=${activity.id}`;

		const shareText = `${activity.name}: ${derivedData.distanceKm} km in ${derivedData.formattedMovingDuration} (Avg ${derivedData.formattedPace})`;

		if (typeof navigator !== "undefined" && navigator.share) {
			try {
				await navigator.share({
					title: activity.name,
					text: shareText,
					url: shareUrl,
				});
				setCopiedLink(true);
				setTimeout(() => setCopiedLink(false), 2200);
				return;
			} catch (err: unknown) {
				// User dismissed native share sheet
				if (err instanceof Error && err.name === "AbortError") {
					return;
				}
			}
		}

		// Fallback: Copy direct URL to clipboard
		try {
			if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(shareUrl);
			} else {
				const textarea = document.createElement("textarea");
				textarea.value = shareUrl;
				textarea.style.position = "fixed";
				textarea.style.opacity = "0";
				document.body.appendChild(textarea);
				textarea.select();
				document.execCommand("copy");
				document.body.removeChild(textarea);
			}
			setCopiedLink(true);
			setTimeout(() => setCopiedLink(false), 2200);
		} catch (err) {
			console.error("Failed to copy activity link:", err);
		}
	}, [activity, derivedData]);

	const isOpen = Boolean(activity && derivedData);
	const formattedDate = derivedData?.formattedDate ?? "";
	const formattedTime = derivedData?.formattedTime ?? "";
	const distanceKm = derivedData?.distanceKm ?? "0.00";
	const paceSeconds = derivedData?.paceSeconds ?? 0;
	const formattedPace = derivedData?.formattedPace ?? "N/A";
	const formattedMovingDuration =
		derivedData?.formattedMovingDuration ?? "0m 0s";
	const hasElevation = derivedData?.hasElevation ?? false;
	const hasHeartRate = derivedData?.hasHeartRate ?? false;

	return (
		<AnimatePresence>
			{isOpen && activity && (
				<div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
					{/* Backdrop with ambient blur */}
					<motion.div
						initial={safeReduceMotion ? false : { opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
						className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity"
					/>

					{/* Floating Modal Frame */}
					<motion.div
						ref={modalRef}
						role="dialog"
						aria-modal="true"
						aria-labelledby="activity-dialog-title"
						initial={
							safeReduceMotion ? false : { opacity: 0, scale: 0.95, y: 16 }
						}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={
							safeReduceMotion
								? { opacity: 0 }
								: { opacity: 0, scale: 0.95, y: 16 }
						}
						transition={
							safeReduceMotion
								? { duration: 0 }
								: { type: "spring", damping: 28, stiffness: 350 }
						}
						className="relative w-full max-w-md sm:max-w-lg max-h-[calc(100dvh-2rem)] bg-white rounded-[2rem] border border-slate-200/80 shadow-2xl overflow-hidden z-10 text-slate-900 flex flex-col"
						onClick={(e) => e.stopPropagation()}
					>
						<div className="p-5 pb-3.5 border-b border-slate-200/80 bg-white relative z-20 shrink-0">
							<div className="flex items-start justify-between gap-3">
								<div className="flex items-center gap-3 min-w-0">
									{/* Icon Badge */}
									<div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center ring-4 ring-emerald-50 shrink-0 shadow-2xs">
										<ActivityIcon className="w-5 h-5 stroke-[2.5]" />
									</div>

									<div className="min-w-0 space-y-0.5">
										<div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
											<Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
											<span className="truncate">
												{formattedTime
													? `${formattedDate}, ${formattedTime}`
													: formattedDate}
											</span>
										</div>
										<h2
											id="activity-dialog-title"
											className="text-base font-bold text-slate-900 truncate leading-tight tracking-tight"
										>
											{activity.name}
										</h2>
									</div>
								</div>

								<div className="flex items-center gap-1 shrink-0">
									<button
										type="button"
										onClick={handleShare}
										className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer shrink-0 active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-600"
										aria-label={
											copiedLink ? "Activity link copied" : "Share activity"
										}
									>
										{copiedLink ? (
											<Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
										) : (
											<Share2 className="w-4 h-4" />
										)}
									</button>

									<button
										ref={closeButtonRef}
										type="button"
										onClick={onClose}
										className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shrink-0 active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-600"
										aria-label="Close modal"
									>
										<X className="w-4 h-4" />
									</button>
								</div>
							</div>

							{/* Segmented Tab Controls & Copy Image Button */}
							<div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 mt-3.5 pt-0.5">
								{/* Segmented Pill Tabs */}
								<div
									role="tablist"
									aria-label="Activity details"
									className="flex items-center justify-center gap-1 p-1 bg-slate-100/90 rounded-[1.25rem] border border-slate-200/60 shadow-inner"
									onKeyDown={(e) => {
										if (
											e.key === "ArrowLeft" ||
											e.key === "ArrowRight" ||
											e.key === "Home" ||
											e.key === "End"
										) {
											e.preventDefault();
											setActiveTab((prev) =>
												prev === "overview" ? "splits" : "overview",
											);
										}
									}}
								>
									<button
										type="button"
										role="tab"
										id="activity-tab-overview"
										aria-selected={activeTab === "overview"}
										aria-controls="activity-tabpanel"
										tabIndex={activeTab === "overview" ? 0 : -1}
										onClick={() => setActiveTab("overview")}
										className={`relative inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-[color,transform] active:scale-95 cursor-pointer z-10 focus-visible:outline-2 focus-visible:outline-emerald-600 ${
											activeTab === "overview"
												? "text-slate-900 shadow-sm ring-1 ring-slate-900/5"
												: "text-slate-600 hover:text-slate-800"
										}`}
									>
										{activeTab === "overview" && (
											<motion.div
												layoutId={
													safeReduceMotion ? undefined : "activeRunTabBg"
												}
												className="absolute inset-0 bg-white rounded-xl -z-10"
											/>
										)}
										<BarChart3 className="w-3.5 h-3.5" />
										<span>Overview</span>
									</button>

									<button
										type="button"
										role="tab"
										id="activity-tab-splits"
										aria-selected={activeTab === "splits"}
										aria-controls="activity-tabpanel"
										tabIndex={activeTab === "splits" ? 0 : -1}
										onClick={() => setActiveTab("splits")}
										className={`relative inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-[color,transform] active:scale-95 cursor-pointer z-10 focus-visible:outline-2 focus-visible:outline-emerald-600 ${
											activeTab === "splits"
												? "text-slate-900 shadow-sm ring-1 ring-slate-900/5"
												: "text-slate-600 hover:text-slate-800"
										}`}
									>
										{activeTab === "splits" && (
											<motion.div
												layoutId={
													safeReduceMotion ? undefined : "activeRunTabBg"
												}
												className="absolute inset-0 bg-white rounded-xl -z-10"
											/>
										)}
										<BarChart3 className="w-3.5 h-3.5" />
										<span>Splits ({splits.length})</span>
									</button>
								</div>

								{/* Theme Toggle + Copy Image */}
								<div className="flex items-center justify-end gap-1">
									<button
										type="button"
										onClick={() =>
											setExportTheme((t) => (t === "light" ? "dark" : "light"))
										}
										className={`inline-flex min-w-11 min-h-11 items-center justify-center p-1.5 rounded-xl transition-[background-color,color,transform] active:scale-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 ${
											exportTheme === "dark"
												? "bg-slate-800 text-amber-300 shadow-xs"
												: "bg-transparent text-slate-600 hover:text-slate-700 hover:bg-slate-100"
										}`}
										aria-label={`Export as ${exportTheme === "light" ? "dark" : "light"} theme`}
									>
										{exportTheme === "dark" ? (
											<Moon className="w-3.5 h-3.5" />
										) : (
											<Sun className="w-3.5 h-3.5" />
										)}
									</button>

									<button
										type="button"
										disabled={
											isCopying || (activeTab === "splits" && isEstimatedSplits)
										}
										onClick={() => handleCopyImage(activeTab)}
										className="inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-transparent hover:bg-slate-100 text-slate-900 hover:text-indigo-600 text-xs font-bold transition-[background-color,color,transform] active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none group focus-visible:outline-2 focus-visible:outline-emerald-600"
									>
										{isCopying ? (
											<>
												<Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
												<span className="text-emerald-700 font-bold text-xs">
													Generating...
												</span>
											</>
										) : copiedTab === activeTab ? (
											<>
												<Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />
												<span className="text-emerald-700 font-bold text-xs">
													Copied sticker
												</span>
											</>
										) : (
											<>
												<ImageIcon className="w-3.5 h-3.5 text-slate-800 group-hover:text-indigo-600 transition-colors stroke-[2.5]" />
												<span className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
													{activeTab === "overview"
														? "Copy Sticker"
														: "Copy Splits"}
												</span>
											</>
										)}
									</button>
								</div>
							</div>
						</div>

						<div
							id="activity-tabpanel"
							role="tabpanel"
							aria-labelledby={
								activeTab === "overview"
									? "activity-tab-overview"
									: "activity-tab-splits"
							}
							className="p-5 space-y-3.5 min-h-0 flex-1 overflow-y-auto"
						>
							{activeTab === "overview" ? (
								<div className="space-y-4">
									{/* 1. High-Priority Floating Hero Widget */}
									<div className="relative rounded-[2rem] bg-slate-900 p-6 border border-slate-800 shadow-xl overflow-hidden group hover:shadow-2xl hover:border-slate-700/80 transition-all duration-500">
										<div className="flex items-start justify-between gap-4 relative z-10">
											<div className="space-y-1">
												<span className="text-[11px] font-bold uppercase tracking-widest text-slate-300 flex items-center gap-1.5">
													<Route className="w-4 h-4 text-emerald-400" />
													Distance
												</span>
												<div className="flex items-baseline gap-1.5">
													<span className="text-4xl sm:text-5xl font-bold text-white font-mono tracking-tight leading-none">
														{distanceKm}
													</span>
													<span className="text-sm font-bold text-emerald-400 font-mono tracking-tight">
														km
													</span>
												</div>
											</div>

											<div className="text-right space-y-1">
												<span className="text-[11px] font-bold uppercase tracking-widest text-slate-300 flex items-center justify-end gap-1.5">
													<Clock className="w-4 h-4 text-blue-400" />
													Moving Time
												</span>
												<p className="text-2xl sm:text-3xl font-bold text-white font-mono tracking-tight leading-none">
													{formattedMovingDuration}
												</p>
											</div>
										</div>

										{/* Highlight Strip */}
										<div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2 relative z-10">
											<div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/10 text-white border border-white/10">
												<Gauge className="w-3 h-3 text-emerald-400" />
												<span>
													{!isEstimatedSplits && fastestSplit
														? `Best Split: KM ${fastestSplit.split} (${fastestSplit.paceFormatted}/km)`
														: "Strava activity summary"}
												</span>
											</div>
											<div className="text-xs font-bold text-slate-200 font-mono tracking-tight">
												Avg <span className="text-white">{formattedPace}</span>
											</div>
										</div>
									</div>

									{/* 2. Clean Core Metrics Grid */}
									<div
										className={`grid grid-cols-1 ${
											hasHeartRate ? "sm:grid-cols-3" : "sm:grid-cols-2"
										} gap-3`}
									>
										{/* Average Pace */}
										<div className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-200/80 hover:-translate-y-0.5 transition-all duration-300 space-y-1.5">
											<span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 group-hover:text-amber-600 transition-colors flex items-center gap-1.5">
												<Gauge className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
												Avg Pace
											</span>
											<p className="text-lg sm:text-xl font-bold text-slate-900 font-mono tracking-tight">
												{formattedPace}
											</p>
										</div>

										{/* Elevation Gain */}
										<div className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-purple-200/80 hover:-translate-y-0.5 transition-all duration-300 space-y-1.5">
											<span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 group-hover:text-purple-600 transition-colors flex items-center gap-1.5">
												<Mountain className="w-4 h-4 text-purple-500 group-hover:scale-110 transition-transform" />
												Elevation
											</span>
											<p className="text-lg sm:text-xl font-bold text-slate-900 font-mono tracking-tight">
												{hasElevation
													? `+${Math.round(activity.total_elevation_gain)} m`
													: "Flat"}
											</p>
										</div>

										{/* Heart Rate */}
										{hasHeartRate && (
											<div className="group p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-rose-200/80 hover:-translate-y-0.5 transition-all duration-300 space-y-1.5">
												<span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 group-hover:text-rose-600 transition-colors flex items-center gap-1.5">
													<Flame className="w-4 h-4 text-rose-500 group-hover:scale-110 transition-transform" />
													Avg HR
												</span>
												<p className="text-lg sm:text-xl font-bold text-slate-900 font-mono tracking-tight">
													{Math.round(activity.average_heartrate!)}{" "}
													<span className="text-xs font-semibold text-slate-600">
														bpm
													</span>
												</p>
											</div>
										)}
									</div>
								</div>
							) : (
								<div className="space-y-3">
									{isEstimatedSplits && !isLoadingSplits && (
										<div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-900">
											Estimated pacing breakdown. Strava per-kilometer split
											data is unavailable for this run.
										</div>
									)}

									{/* Summary Header Card */}
									<div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between gap-2 text-xs">
										<div className="flex items-center gap-1.5">
											<span className="w-2 h-2 rounded-full bg-emerald-500" />
											<span className="font-bold text-slate-600">Fastest:</span>
											<span className="font-mono font-bold text-emerald-700">
												{fastestSplit
													? `KM ${fastestSplit.split} (${fastestSplit.paceFormatted}/km)`
													: "N/A"}
											</span>
										</div>
										<div className="flex items-center gap-1.5 font-bold text-slate-600">
											<span>Avg:</span>
											<span className="font-mono font-bold text-slate-900">
												{formattedPace}
											</span>
										</div>
									</div>

									{/* Splits Vertical List */}
									{isLoadingSplits && isEstimatedSplits ? (
										<div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-600 text-xs font-bold">
											<Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
											<span>Loading Strava splits...</span>
										</div>
									) : (
										<div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
											{splits.map((item) => {
												const paceSpread = Math.max(
													maxSplitPaceSec - minSplitPaceSec,
													1,
												);
												const paceRatio =
													1 - (item.paceSeconds - minSplitPaceSec) / paceSpread;
												const barWidthPercent = Math.max(
													42,
													Math.min(100, 45 + paceRatio * 55),
												);

												const isFasterThanAvg = item.paceSeconds <= paceSeconds;
												const barBg = item.isFastest
													? "bg-emerald-500 text-white shadow-xs"
													: isFasterThanAvg
														? "bg-purple-500 text-white"
														: "bg-amber-400 text-slate-950";

												return (
													<motion.div
														initial={
															safeReduceMotion ? false : { opacity: 0, y: 10 }
														}
														animate={{ opacity: 1, y: 0 }}
														transition={
															safeReduceMotion
																? { duration: 0 }
																: {
																		duration: 0.3,
																		delay: Math.min(item.split * 0.04, 0.4),
																	}
														}
														key={item.split}
														className="group p-2.5 rounded-2xl bg-white border border-slate-200/70 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3"
													>
														{/* KM Badge */}
														<div className="w-10 shrink-0 text-left">
															<span className="font-bold text-slate-900 text-xs font-mono group-hover:text-indigo-600 transition-colors">
																KM {item.split}
															</span>
															{item.distanceKm < 1.0 && (
																<span className="text-[10px] text-slate-600 font-semibold block">
																	{item.distanceKm}k
																</span>
															)}
														</div>

														{/* Pill Progress Bar Container */}
														<div className="flex-1 bg-slate-100 rounded-xl h-7 relative overflow-hidden flex items-center px-2.5 border border-slate-200/60">
															<motion.div
																initial={
																	safeReduceMotion ? false : { width: 0 }
																}
																animate={{ width: `${barWidthPercent}%` }}
																transition={
																	safeReduceMotion
																		? { duration: 0 }
																		: {
																				duration: 0.4,
																				delay: Math.min(item.split * 0.04, 0.4),
																			}
																}
																className={`absolute left-0 top-0 bottom-0 rounded-xl ${barBg}`}
															/>

															{/* Overlaid Pace Info */}
															<div className="relative z-10 flex items-center justify-between w-full text-[11px] font-bold font-mono">
																<span className="flex items-center gap-1.5">
																	<span>{item.paceFormatted}</span>
																	<span className="text-[10px] opacity-85 font-semibold">
																		/km
																	</span>
																	{item.isFastest && (
																		<span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950 text-amber-300 text-[9px] font-bold uppercase tracking-wider shadow-xs">
																			<Flame className="w-2.5 h-2.5 fill-amber-300" />
																			Top
																		</span>
																	)}
																</span>
															</div>
														</div>

														{/* Right Metric: HR or Moving Duration */}
														{item.heartrate ? (
															<div className="w-16 shrink-0 flex items-center justify-end gap-1 text-[11px] font-bold text-rose-600 font-mono">
																<Flame className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0 group-hover:scale-110 transition-transform" />
																<span>{item.heartrate}</span>
																<span className="text-[10px] text-slate-600 font-normal">
																	bpm
																</span>
															</div>
														) : (
															<div className="w-14 shrink-0 text-right text-[11px] font-bold text-slate-600 font-mono">
																{item.movingTimeFormatted}
															</div>
														)}
													</motion.div>
												);
											})}
										</div>
									)}
								</div>
							)}
						</div>

						<div className="p-4 border-t border-slate-100 bg-white flex shrink-0 items-center justify-between gap-3">
							<span
								role="status"
								aria-live="polite"
								className="text-xs font-semibold text-emerald-700"
							>
								{copiedLink ? "Activity link copied." : ""}
							</span>
							<button
								type="button"
								onClick={onClose}
								className="min-h-11 px-5 py-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-emerald-600"
							>
								Close
							</button>
						</div>
					</motion.div>
				</div>
			)}
		</AnimatePresence>
	);
}
