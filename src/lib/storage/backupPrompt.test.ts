import { expect, test } from "bun:test";
import { type BackupPromptRecord, backupPrompt } from "@/lib/core/preferences";
import {
	FIRST_REMINDER_MS,
	ignoreForever,
	REMINDER_MS,
	remindLater,
	shouldAsk,
} from "./backupPrompt";

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);
const base = { now: NOW, hasData: true, folderChosen: false };

test("a learner with something stored and no folder is asked the first time", () => {
	expect(shouldAsk({ ...base, record: null })).toBe(true);
});

test("nothing is asked when there is nothing to lose, or a folder is already chosen", () => {
	expect(shouldAsk({ ...base, record: null, hasData: false })).toBe(false);
	expect(shouldAsk({ ...base, record: null, folderChosen: true })).toBe(false);
});

test("Ignore means never again, whatever the time", () => {
	const record = ignoreForever(null);
	expect(shouldAsk({ ...base, record })).toBe(false);
	expect(shouldAsk({ ...base, record, now: NOW + 365 * 24 * 60 * 60 * 1000 })).toBe(false);
	expect(ignoreForever({ answer: "later", snoozed: 2, nextAt: NOW }).snoozed).toBe(2);
});

test("Remind me later asks again after 3 days, then after a week each time", () => {
	const first = remindLater(null, NOW);
	expect(first).toEqual({ answer: "later", snoozed: 1, nextAt: NOW + FIRST_REMINDER_MS });
	expect(FIRST_REMINDER_MS).toBe(3 * 24 * 60 * 60 * 1000);
	const second = remindLater(first, first.nextAt);
	expect(second.nextAt - first.nextAt).toBe(REMINDER_MS);
	expect(REMINDER_MS).toBe(7 * 24 * 60 * 60 * 1000);
	const third = remindLater(second, second.nextAt);
	expect(third).toEqual({ answer: "later", snoozed: 3, nextAt: second.nextAt + REMINDER_MS });
});

test("a snoozed question waits until its time, and is due exactly then", () => {
	const record = remindLater(null, NOW);
	expect(shouldAsk({ ...base, record })).toBe(false);
	expect(shouldAsk({ ...base, record, now: record.nextAt - 1 })).toBe(false);
	expect(shouldAsk({ ...base, record, now: record.nextAt })).toBe(true);
});

test("a time further away than any reminder (the clock was set back) counts as due", () => {
	const record: BackupPromptRecord = {
		answer: "later",
		snoozed: 1,
		nextAt: NOW + REMINDER_MS + 1,
	};
	expect(shouldAsk({ ...base, record })).toBe(true);
	expect(shouldAsk({ ...base, record: { ...record, nextAt: NOW + REMINDER_MS } })).toBe(false);
});

test("the answer is stored as JSON and a damaged value reads as not asked yet", () => {
	const record = remindLater(null, NOW);
	expect(backupPrompt.parse(backupPrompt.serialize(record))).toEqual(record);
	expect(backupPrompt.serialize(null)).toBeNull();
	for (const raw of [
		null,
		"",
		"nope",
		"[]",
		"{}",
		'{"answer":"yes","snoozed":1,"nextAt":1}',
		'{"answer":"later","snoozed":"x","nextAt":1}',
		'{"answer":"later","snoozed":1}',
	]) {
		expect(backupPrompt.parse(raw)).toBeNull();
	}
	expect(backupPrompt.parse('{"answer":"later","snoozed":-3.7,"nextAt":5}')).toEqual({
		answer: "later",
		snoozed: 0,
		nextAt: 5,
	});
});
