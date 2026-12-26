import type { LucideIcon } from "lucide-react";

export interface PersonalBestItem {
	id: string;
	distance: string;
	shortLabel?: string;
	distanceKm: number;
	time: string;
	pace: string;
	elevation?: string;
	icon: LucideIcon;
	color: string;
	isHighest?: boolean;
}
