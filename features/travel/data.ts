import type { Destination } from "./types";

export const destinations: Destination[] = [
	{
		id: "16",
		name: "Singapore",
		location: "Marina Bay & Jewel Changi",
		country: "Singapore",
		type: "international",
		visitedDate: "2026-11",
		imageUrl:
			"https://i.pinimg.com/736x/73/8f/1c/738f1c35821167fadd88ebad4daf298e.jpg",
		description:
			"A high-tempo 21-hour transit through Jewel Changi and around the Marina Bay waterfront.",
	},
	{
		id: "15",
		name: "Kuala Lumpur",
		location: "Sepang & City Centre",
		country: "Malaysia",
		type: "international",
		visitedDate: "2026-10",
		imageUrl:
			"https://i.pinimg.com/736x/ba/3c/fc/ba3cfca77cfd0ae09ab737b7f047e362.jpg",
		description:
			"Watched MotoGP live at Sepang International Circuit and spent time exploring Kuala Lumpur's city center.",
	},
	{
		id: "6",
		name: "Bangkok",
		location: "Wat Arun & Phra Nakhon",
		country: "Thailand",
		type: "international",
		visitedDate: "2025-11",
		imageUrl:
			"https://i.pinimg.com/736x/1c/35/44/1c3544bbfa5dbc1c7caa8d6b31bace07.jpg",
		description:
			"I ran my first full marathon in Bangkok on my first trip abroad. It was amazing, and I made so many memories.",
	},
	{
		id: "2",
		name: "Bali",
		location: "Seminyak, Ubud & Denpasar",
		country: "Indonesia",
		type: "domestic",
		visitedDate: "2019-12",
		imageUrl:
			"https://i.pinimg.com/736x/3a/b2/2e/3ab22eb5472fce2c81d00a49daf67a46.jpg",
		description:
			"I finished my first half marathon in Bali, then explored Seminyak, Ubud, and Denpasar.",
	},
];

export function getTravelSummary() {
	return {
		totalDestinations: destinations.length,
		totalCountries: new Set(destinations.map((d) => d.country)).size,
		domesticCount: destinations.filter((d) => d.type === "domestic").length,
		intlCount: destinations.filter((d) => d.type === "international").length,
	};
}
