import { useState, useCallback, useEffect, useRef } from "react";
import type { Destination } from "../types";
import {
	renderPostcardFrontToCanvas,
	renderPostcardBackToCanvas,
} from "../utils/postcardCanvas";

export function usePostcardActions(destination: Destination | null) {
	const [isCopying, setIsCopying] = useState(false);
	const [isDownloading, setIsDownloading] = useState(false);
	const [isCopied, setIsCopied] = useState(false);
	const [isLinkCopied, setIsLinkCopied] = useState(false);
	const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

	useEffect(() => {
		return () => {
			for (const timer of timersRef.current) {
				clearTimeout(timer);
			}
			timersRef.current = [];
		};
	}, []);

	const scheduleReset = useCallback((fn: () => void, ms: number) => {
		const id = setTimeout(fn, ms);
		timersRef.current.push(id);
	}, []);

	const buildFilename = useCallback(
		(dest: Destination, side: "front" | "back") =>
			`postcard-${dest.name.toLowerCase().replace(/\s+/g, "-")}-${side}.png`,
		[],
	);

	const handleCopyLink = useCallback(async () => {
		if (!destination || isLinkCopied) return;
		if (typeof window === "undefined") return;

		const url = `${window.location.origin}/adventures/travel?postcard=${destination.id}`;

		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(url);
			} else {
				const textarea = document.createElement("textarea");
				textarea.value = url;
				textarea.style.position = "fixed";
				textarea.style.opacity = "0";
				document.body.appendChild(textarea);
				textarea.focus();
				textarea.select();
				document.execCommand("copy");
				document.body.removeChild(textarea);
			}
			setIsLinkCopied(true);
			scheduleReset(() => setIsLinkCopied(false), 2400);
		} catch (err) {
			console.error("Failed to copy postcard share link:", err);
		}
	}, [destination, isLinkCopied, scheduleReset]);

	const handleCopy = useCallback(
		async (side: "front" | "back") => {
			if (!destination || isCopying) return;
			setIsCopying(true);

			try {
				const renderFn =
					side === "front"
						? renderPostcardFrontToCanvas
						: renderPostcardBackToCanvas;
				const canvas = await renderFn(destination, 2);

				await new Promise<void>((resolve, reject) => {
					canvas.toBlob(async (blob) => {
						if (!blob) {
							reject(new Error("Canvas blob conversion failed"));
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
								setIsCopied(true);
								scheduleReset(() => setIsCopied(false), 2400);
								resolve();
							} else {
								const link = document.createElement("a");
								link.download = buildFilename(destination, side);
								link.href = canvas.toDataURL("image/png");
								link.click();
								setIsCopied(true);
								scheduleReset(() => setIsCopied(false), 2400);
								resolve();
							}
						} catch (_err) {
							// Browsers blocking ClipboardItem image writes fall back to direct file download.
							const link = document.createElement("a");
							link.download = buildFilename(destination, side);
							link.href = canvas.toDataURL("image/png");
							link.click();
							setIsCopied(true);
							scheduleReset(() => setIsCopied(false), 2400);
							resolve();
						}
					}, "image/png");
				});
			} catch (err) {
				console.error("Failed to copy postcard image to clipboard:", err);
			} finally {
				setIsCopying(false);
			}
		},
		[destination, isCopying, buildFilename, scheduleReset],
	);

	const handleDownload = useCallback(
		async (side: "front" | "back") => {
			if (!destination || isDownloading) return;
			setIsDownloading(true);

			try {
				const renderFn =
					side === "front"
						? renderPostcardFrontToCanvas
						: renderPostcardBackToCanvas;
				const canvas = await renderFn(destination, 2);
				const link = document.createElement("a");
				link.download = buildFilename(destination, side);
				link.href = canvas.toDataURL("image/png");
				link.click();
			} catch (err) {
				console.error("Failed to download postcard image:", err);
			} finally {
				setIsDownloading(false);
			}
		},
		[destination, isDownloading, buildFilename],
	);

	return {
		handleCopy,
		handleDownload,
		handleCopyLink,
		isCopying,
		isDownloading,
		isCopied,
		isLinkCopied,
	};
}
