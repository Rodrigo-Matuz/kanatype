import { expect, test } from "bun:test";
import {
	adaptiveMode,
	answerSettings,
	autoUpdateCheck,
	discordStatus,
	kanaMode,
	type Preference,
	practiceSelection,
	readPreference,
	showStreak,
	windowButtons,
	writePreference,
} from "./preferences";

function memoryStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	};
}

test("window buttons are shown unless the user hid them", () => {
	const storage = memoryStorage();
	expect(readPreference(windowButtons, storage)).toBe(true);
	writePreference(windowButtons, false, storage);
	expect(storage.values.get("kanatype-window-buttons")).toBe("hidden");
	expect(readPreference(windowButtons, storage)).toBe(false);
	writePreference(windowButtons, true, storage);
	expect(storage.values.has("kanatype-window-buttons")).toBe(false);
	expect(readPreference(windowButtons, storage)).toBe(true);
	expect(readPreference(windowButtons, undefined)).toBe(true);
});

test("the Discord status is on until the user turns it off", () => {
	const storage = memoryStorage();
	// Off until the user turns it on: nothing stored means no.
	expect(readPreference(discordStatus, storage)).toBe(false);
	writePreference(discordStatus, true, storage);
	expect(storage.values.get("kanatype-discord")).toBe("on");
	expect(readPreference(discordStatus, storage)).toBe(true);
	writePreference(discordStatus, false, storage);
	expect(storage.values.has("kanatype-discord")).toBe(false);
	expect(readPreference(discordStatus, storage)).toBe(false);
	// The value an earlier version stored for "off" still means off.
	storage.values.set("kanatype-discord", "off");
	expect(readPreference(discordStatus, storage)).toBe(false);
});

test("a throwing parser or broken storage falls back to the default", () => {
	const broken: Preference<number> = {
		key: "x",
		defaultValue: 7,
		parse: () => {
			throw new Error("bad");
		},
		serialize: (value) => String(value),
	};
	expect(readPreference(broken, memoryStorage({ x: "1" }))).toBe(7);
	const failing = {
		getItem: () => {
			throw new Error("denied");
		},
		setItem: () => {
			throw new Error("denied");
		},
		removeItem: () => {
			throw new Error("denied");
		},
	};
	expect(readPreference(windowButtons, failing)).toBe(true);
	expect(() => writePreference(windowButtons, false, failing)).not.toThrow();
});

test("practice selection reads 1.6.1 values, ignores the old mode field and rejects junk", () => {
	const read = (raw: string) =>
		readPreference(practiceSelection, memoryStorage({ "kanatype-practice-selection": raw }));
	expect(read('{"mode":"meaning","level":3,"scope":"exact"}')).toEqual({
		level: 3,
		scope: "exact",
	});
	expect(read('{"level":9,"scope":"exact"}')).toEqual({ level: 5, scope: "through" });
	expect(read('{"level":2,"scope":"all"}')).toEqual({ level: 5, scope: "through" });
	expect(read("not json")).toEqual({ level: 5, scope: "through" });
	expect(readPreference(practiceSelection, memoryStorage())).toEqual({
		level: 5,
		scope: "through",
	});
});

test("answer settings round-trip and fall back per field", () => {
	const storage = memoryStorage({ "kanatype-answer-settings": '{"style":"choice","choices":9}' });
	expect(readPreference(answerSettings, storage)).toEqual({
		style: "choice",
		choices: 9,
		kanji: "meaning",
	});
	writePreference(
		answerSettings,
		{ style: "type" as const, choices: 4 as const, kanji: "romaji" as const },
		storage,
	);
	expect(JSON.parse(storage.values.get("kanatype-answer-settings") ?? "")).toEqual({
		style: "type",
		choices: 4,
		kanji: "romaji",
	});
	const partial = memoryStorage({ "kanatype-answer-settings": '{"style":"choice","choices":5}' });
	expect(readPreference(answerSettings, partial).style).toBe("choice");
	expect(readPreference(answerSettings, partial).choices).toBe(
		answerSettings.defaultValue.choices,
	);
});

test("update checks are automatic unless turned off", () => {
	const storage = memoryStorage();
	expect(readPreference(autoUpdateCheck, storage)).toBe(true);
	writePreference(autoUpdateCheck, false, storage);
	expect(storage.values.get("kanatype-auto-update")).toBe("off");
	expect(readPreference(autoUpdateCheck, storage)).toBe(false);
	writePreference(autoUpdateCheck, true, storage);
	expect(storage.values.has("kanatype-auto-update")).toBe(false);
});

test("the kana mode is mixed unless paired is chosen, and a bad value falls back", () => {
	const storage = memoryStorage();
	expect(readPreference(kanaMode, storage)).toBe("mixed");
	writePreference(kanaMode, "paired", storage);
	expect(storage.values.get("kanatype-kana-mode")).toBe("paired");
	expect(readPreference(kanaMode, storage)).toBe("paired");
	writePreference(kanaMode, "mixed", storage);
	expect(storage.values.has("kanatype-kana-mode")).toBe(false);
	expect(readPreference(kanaMode, memoryStorage({ "kanatype-kana-mode": "both" }))).toBe("mixed");
});

test("the daily streak is hidden unless switched on", () => {
	const storage = memoryStorage();
	expect(readPreference(showStreak, storage)).toBe(false);
	writePreference(showStreak, true, storage);
	expect(storage.values.get("kanatype-results-streak")).toBe("on");
	expect(readPreference(showStreak, storage)).toBe(true);
	writePreference(showStreak, false, storage);
	expect(storage.values.has("kanatype-results-streak")).toBe(false);
	expect(readPreference(showStreak, memoryStorage({ "kanatype-results-streak": "yes" }))).toBe(
		false,
	);
});

test("adaptive practice is normal unless aggressive is chosen, and a bad value falls back", () => {
	const storage = memoryStorage();
	expect(readPreference(adaptiveMode, storage)).toBe("normal");
	writePreference(adaptiveMode, "aggressive", storage);
	expect(storage.values.get("kanatype-adaptive")).toBe("aggressive");
	expect(readPreference(adaptiveMode, storage)).toBe("aggressive");
	writePreference(adaptiveMode, "normal", storage);
	expect(storage.values.has("kanatype-adaptive")).toBe(false);
	expect(readPreference(adaptiveMode, memoryStorage({ "kanatype-adaptive": "extreme" }))).toBe(
		"normal",
	);
});
