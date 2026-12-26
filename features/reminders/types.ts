export type DueDatePreset = "today" | "tomorrow" | "week" | "custom";

export interface Reminder {
	id: string;
	text: string;
	createdAt: string;
	dueDate: string;
	expiresAt?: string;
}
