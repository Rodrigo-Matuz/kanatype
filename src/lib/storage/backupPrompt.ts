import type { BackupPromptRecord } from "@/lib/core/preferences";

/** The first "Remind me later" asks again after 3 days. */
export const FIRST_REMINDER_MS = 3 * 24 * 60 * 60 * 1000;

/** Every later "Remind me later" asks again after a week. */
export const REMINDER_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether to ask "Back up your data?" now. Only when there is something to lose (`hasData`), no
 * backup folder is chosen yet, and the learner has not chosen Ignore; after "Remind me later" only
 * once `nextAt` has passed. A `nextAt` further away than the longest reminder can only come from a
 * clock that was later set back, so it counts as due rather than silencing the question for good.
 */
export function shouldAsk(input: {
	record: BackupPromptRecord | null;
	now: number;
	hasData: boolean;
	folderChosen: boolean;
}): boolean {
	const { record, now, hasData, folderChosen } = input;
	if (folderChosen || !hasData) return false;
	if (!record) return true;
	if (record.answer === "ignored") return false;
	return now >= record.nextAt || record.nextAt - now > REMINDER_MS;
}

/** "Remind me later": 3 days the first time, then a week each time. */
export function remindLater(record: BackupPromptRecord | null, now: number): BackupPromptRecord {
	const snoozed = (record?.snoozed ?? 0) + 1;
	return {
		answer: "later",
		snoozed,
		nextAt: now + (snoozed === 1 ? FIRST_REMINDER_MS : REMINDER_MS),
	};
}

/** "Ignore": the question is never asked again (the Privacy and data page still offers it). */
export function ignoreForever(record: BackupPromptRecord | null): BackupPromptRecord {
	return { answer: "ignored", snoozed: record?.snoozed ?? 0, nextAt: 0 };
}
