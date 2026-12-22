import { useCallback, useSyncExternalStore } from "react";
import type { PracticeSelection } from "@/data/practice-pool";
import type { AdaptiveMode } from "@/lib/adaptive/model";
import { type Appearance, parseAppearance, serializeAppearance } from "@/lib/appearance/theme";
import { type CardSize, DEFAULT_CARD_SIZE, parseCardSize } from "@/lib/cards/textSize";
import { parseStartPage, type StartPage } from "@/lib/core/startPage";
import { clampLevel, DEFAULT_ZOOM_LEVEL, parseFactors, type ZoomLevel } from "@/lib/layout/zoom";
import { type MotionLevel, parseMotionLevel, systemWantsLessMotion } from "@/lib/motion/level";
import { type AnswerSettings, parseAnswerSettings } from "@/lib/practice/choices";
import { type KanaMode, kanaModes } from "@/lib/practice/modes";

/**
 * Device-local preferences. Every preference is a typed definition (storage key, default, how to
 * read and write its stored text), so settings share one place for validation and persistence.
 * Stored in localStorage; components re-render when a preference changes anywhere in the app.
 * Invalid or missing stored text always falls back to the default: a bad value never throws.
 */
export type Preference<T> = {
	/** localStorage key. Existing keys keep their names so users keep their settings. */
	readonly key: string;
	readonly defaultValue: T;
	/** Reads the stored text (null when absent). Must return a valid value for any input. */
	readonly parse: (raw: string | null) => T;
	/** Stored text for a value, or null to remove the key (the default is stored as absent). */
	readonly serialize: (value: T) => string | null;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const listeners = new Map<string, Set<() => void>>();
/** Runs the listeners subscribed to `key`, so components reading that preference update. */
const notify = (key: string) => {
	for (const listener of listeners.get(key) ?? []) listener();
};
/**
 * A subscribe function for one key, in the shape `useSyncExternalStore` takes; the function it
 * returns unsubscribes.
 */
const subscribeTo = (key: string) => (listener: () => void) => {
	const set = listeners.get(key) ?? new Set();
	set.add(listener);
	listeners.set(key, set);
	return () => {
		set.delete(listener);
	};
};

/**
 * The stored text for `key`, or null when it is absent, there is no storage or reading it throws.
 */
function rawValue(key: string, storage: StorageLike | undefined): string | null {
	try {
		return storage?.getItem(key) ?? null;
	} catch {
		return null;
	}
}

/**
 * The current value of a preference, or its default when nothing is stored or the text cannot be
 * parsed. Never throws; `storage` defaults to localStorage.
 */
export function readPreference<T>(
	preference: Preference<T>,
	storage: StorageLike | undefined = globalThis.localStorage,
): T {
	try {
		return preference.parse(rawValue(preference.key, storage));
	} catch {
		return preference.defaultValue;
	}
}

/**
 * Saves a value (removing the key when `serialize` gives null) and notifies subscribers of the
 * key. Storage errors are ignored, so the value may then not be saved; subscribers are notified
 * either way.
 */
export function writePreference<T>(
	preference: Preference<T>,
	value: T,
	storage: StorageLike | undefined = globalThis.localStorage,
) {
	try {
		const text = preference.serialize(value);
		if (text === null) storage?.removeItem(preference.key);
		else storage?.setItem(preference.key, text);
	} catch {
		/* Storage disabled or full: the choice lasts until the app closes. */
	}
	notify(preference.key);
}

type Cache = { raw: string | null; has: boolean; value: unknown };
const caches = new WeakMap<object, Cache>();

/**
 * The preference's current value and a setter; re-renders on change. Values are cached by their
 * stored text, so object values keep one identity until they really change (a requirement of
 * `useSyncExternalStore`).
 */
export function usePreference<T>(preference: Preference<T>): [T, (value: T) => void] {
	let cache = caches.get(preference);
	if (!cache) {
		cache = { raw: null, has: false, value: undefined };
		caches.set(preference, cache);
	}
	const entry = cache;
	const value = useSyncExternalStore(
		subscribeTo(preference.key),
		() => {
			const raw = rawValue(preference.key, globalThis.localStorage);
			if (!entry.has || entry.raw !== raw) {
				entry.raw = raw;
				entry.has = true;
				entry.value = readPreference(preference);
			}
			return entry.value as T;
		},
		() => preference.defaultValue,
	);
	const set = useCallback((next: T) => writePreference(preference, next), [preference]);
	return [value, set];
}

/** Whether the desktop header shows minimize, maximize and close (default: shown). */
export const windowButtons: Preference<boolean> = {
	key: "kanatype-window-buttons",
	defaultValue: true,
	parse: (raw) => raw !== "hidden",
	serialize: (shown) => (shown ? null : "hidden"),
};

/** Parses stored JSON text; a missing or damaged value gives null instead of throwing. */
function parseJson(raw: string | null): unknown {
	try {
		return JSON.parse(raw ?? "null");
	} catch {
		return null;
	}
}

/** Kanji level and scope for practice. */
export const practiceSelection: Preference<PracticeSelection> = {
	key: "kanatype-practice-selection",
	defaultValue: { level: 5, scope: "through" },
	parse: (raw) => {
		const saved = parseJson(raw) as Partial<PracticeSelection> | null;
		// Older versions also saved a `mode` (curated readings vs meanings); it is ignored.
		if (
			saved &&
			[1, 2, 3, 4, 5].includes(saved.level as number) &&
			["through", "exact"].includes(saved.scope as string)
		) {
			return { level: saved.level, scope: saved.scope } as PracticeSelection;
		}
		return { level: 5, scope: "through" };
	},
	serialize: (value) => JSON.stringify(value),
};

/** Typing or multiple choice, and the number of choices. */
export const answerSettings: Preference<AnswerSettings> = {
	key: "kanatype-answer-settings",
	defaultValue: parseAnswerSettings(null),
	parse: (raw) => parseAnswerSettings(parseJson(raw)),
	serialize: (value) => JSON.stringify(value),
};

/** Whether the app looks for a new version by itself when it starts (default: yes). */
export const autoUpdateCheck: Preference<boolean> = {
	key: "kanatype-auto-update",
	defaultValue: true,
	parse: (raw) => raw !== "off",
	serialize: (on) => (on ? null : "off"),
};

/**
 * Whether hints about keyboard shortcuts are shown (default: yes). They never show on touch
 * screens, whatever this says: there is no keyboard to use them with.
 */
export const keyboardHints: Preference<boolean> = {
	key: "kanatype-keyboard-hints",
	defaultValue: true,
	parse: (raw) => raw !== "off",
	serialize: (on) => (on ? null : "off"),
};

/**
 * Whether answers are recorded in the local history database (default: no). Nothing is written
 * to the database while this is off.
 */
export const recordHistory: Preference<boolean> = {
	key: "kanatype-record-history",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/**
 * Set once the history database has been created on this device, so the data page knows there
 * is something to show or delete without opening (and so creating) a database when there never was.
 */
export const historyCreated: Preference<boolean> = {
	key: "kanatype-history-created",
	defaultValue: false,
	parse: (raw) => raw === "yes",
	serialize: (yes) => (yes ? "yes" : null),
};

/** Whether Results shows the daily streak (days in a row with practice). Off by default. */
export const showStreak: Preference<boolean> = {
	key: "kanatype-results-streak",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** The page the app opens on (default Practice; any page of the app). */
export const startPage: Preference<StartPage> = {
	key: "kanatype-start-page",
	defaultValue: "/",
	parse: parseStartPage,
	serialize: (path) => (path === "/" ? null : path),
};

/** Whether tapping a reference card copies the whole card (level, readings, meanings), not only the character (off by default). */
export const referenceCopyAll: Preference<boolean> = {
	key: "kanatype-reference-copy-all",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** How large card text is shown when looking through or revising cards, 0 to 4 (2 is normal; absent means normal). */
export const cardTextSize: Preference<CardSize> = {
	key: "kanatype-card-size",
	defaultValue: DEFAULT_CARD_SIZE,
	parse: parseCardSize,
	serialize: (size) => (size === DEFAULT_CARD_SIZE ? null : String(size)),
};

/** How large the practice prompt is, 0 to 4, stored like the card text size (absent means normal). */
export const practiceTextSize: Preference<CardSize> = {
	key: "kanatype-practice-size",
	defaultValue: DEFAULT_CARD_SIZE,
	parse: parseCardSize,
	serialize: (size) => (size === DEFAULT_CARD_SIZE ? null : String(size)),
};

/** How large a text being typed is, 0 to 4, stored like the card text size (absent means normal). */
export const textTypingSize: Preference<CardSize> = {
	key: "kanatype-text-size",
	defaultValue: DEFAULT_CARD_SIZE,
	parse: parseCardSize,
	serialize: (size) => (size === DEFAULT_CARD_SIZE ? null : String(size)),
};

/** The learner's own colours and corners (absent means the app's look). */
export const appearancePreference: Preference<Appearance> = {
	key: "kanatype-appearance",
	defaultValue: {},
	parse: parseAppearance,
	serialize: serializeAppearance,
};

/**
 * Whether the Discord status is shown on the user's Discord profile (desktop only). Off by default:
 * absent means no, and only an explicit "on" turns it on. (Before 2.3 it was on by default and the
 * stored value was "off"; that old value still reads as off.)
 */
export const discordStatus: Preference<boolean> = {
	key: "kanatype-discord",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** Whether the Discord status names the scripts and the answer mode (absent means yes). */
export const discordMode: Preference<boolean> = {
	key: "kanatype-discord-mode",
	defaultValue: true,
	parse: (raw) => raw !== "off",
	serialize: (on) => (on ? null : "off"),
};

/** Whether the Discord status shows the correct-answers-in-a-row count (absent means no). */
export const discordStreak: Preference<boolean> = {
	key: "kanatype-discord-streak",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** Whether AI assistants may connect to KanaType (desktop app only; off by default). */
export const mcpEnabled: Preference<boolean> = {
	key: "kanatype-mcp",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** Whether changes an assistant asks for are made without asking first (off by default). */
export const mcpAlwaysAllow: Preference<boolean> = {
	key: "kanatype-mcp-always-allow",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/** The desktop zoom level, 1 to 5 (level 2 is the normal size). */
export const zoomLevel: Preference<ZoomLevel> = {
	key: "kanatype-zoom",
	defaultValue: DEFAULT_ZOOM_LEVEL,
	parse: (raw) =>
		raw === null || raw.trim() === "" ? DEFAULT_ZOOM_LEVEL : clampLevel(Number(raw)),
	serialize: (level) => (level === DEFAULT_ZOOM_LEVEL ? null : String(level)),
};

/** Development only: try other zoom factors without rebuilding (ignored in production builds). */
export const zoomFactorsDev: Preference<number[] | null> = {
	key: "kanatype-zoom-factors",
	defaultValue: null,
	parse: (raw) => parseFactors(parseJson(raw)),
	serialize: (value) => (value ? JSON.stringify(value) : null),
};

/** How the two kana scripts are practised together: mixed in one pool, or as pairs. */
export const kanaMode: Preference<KanaMode> = {
	key: "kanatype-kana-mode",
	defaultValue: "mixed",
	parse: (raw) => kanaModes.find((mode) => mode === raw) ?? "mixed",
	serialize: (mode) => (mode === "mixed" ? null : mode),
};

/**
 * How much of a text one typing run covers: one paragraph, a passage of about 300 characters
 * (`chars`, the default), or the whole text. Stored by the `textLength` preference.
 */
export type TextLength = "paragraph" | "chars" | "whole";
/** Every `TextLength`, used by `textLength` to check a stored value. */
export const textLengths: readonly TextLength[] = ["paragraph", "chars", "whole"];

/** How much of a text one typing run covers: a paragraph, about 300 characters, or the whole text. */
export const textLength: Preference<TextLength> = {
	key: "kanatype-text-length",
	defaultValue: "chars",
	parse: (raw) => textLengths.find((length) => length === raw) ?? "chars",
	serialize: (length) => (length === "chars" ? null : length),
};

/** Whether line breaks in a text are typed as spaces instead of Enter. */
export const textLinesAsSpaces: Preference<boolean> = {
	key: "kanatype-text-lines-as-spaces",
	defaultValue: false,
	parse: (raw) => raw === "on",
	serialize: (on) => (on ? "on" : null),
};

/**
 * How hard adaptive practice leans on mistakes: `normal` (nothing stored) or `aggressive`, which
 * brings a miss back at once and until it is answered right on the first try. See `AdaptiveMode`.
 */
export const adaptiveMode: Preference<AdaptiveMode> = {
	key: "kanatype-adaptive",
	defaultValue: "normal",
	parse: (raw) => (raw === "aggressive" ? "aggressive" : "normal"),
	serialize: (mode) => (mode === "aggressive" ? "aggressive" : null),
};

/**
 * How much the app animates: `none`, `reduced` or `full` (see `MotionLevel`). Nothing stored means
 * the system's setting: `reduced` when the system asks for less motion, `full` otherwise.
 */
export const motionLevel: Preference<MotionLevel> = {
	key: "kanatype-motion",
	defaultValue: "full",
	parse: (raw) => parseMotionLevel(raw, systemWantsLessMotion()),
	serialize: (value) => value,
};

/**
 * What the learner answered to the "Back up your data?" question: `later` (asked again at `nextAt`,
 * epoch ms) or `ignored` (never asked again). `snoozed` counts the times they chose "Remind me
 * later". Absent means the question has not been asked yet.
 */
export type BackupPromptRecord = { answer: "later" | "ignored"; snoozed: number; nextAt: number };

/** The answer to the backup question, or null while it has not been asked. */
export const backupPrompt: Preference<BackupPromptRecord | null> = {
	key: "kanatype-backup-prompt",
	defaultValue: null,
	parse: (raw) => {
		const saved = parseJson(raw) as Partial<BackupPromptRecord> | null;
		if (
			saved &&
			(saved.answer === "later" || saved.answer === "ignored") &&
			Number.isFinite(saved.snoozed) &&
			Number.isFinite(saved.nextAt)
		) {
			return {
				answer: saved.answer,
				snoozed: Math.max(0, Math.floor(saved.snoozed as number)),
				nextAt: saved.nextAt as number,
			};
		}
		return null;
	},
	serialize: (value) => (value ? JSON.stringify(value) : null),
};

/**
 * The app version for which the KanaType Plus notice was closed (absent means not closed). The
 * notice comes back with the next version.
 */
export const plusNoticeClosed: Preference<string> = {
	key: "kanatype-plus-notice",
	defaultValue: "",
	parse: (raw) => (raw && raw.length <= 32 ? raw : ""),
	serialize: (version) => (version === "" ? null : version),
};
