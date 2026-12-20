import type { AnswerFormat } from "@/lib/adaptive/model";
import type { KanaMode } from "@/lib/practice/modes";
import type { ScriptType } from "@/types";

/**
 * What Discord may be told. This is the one place that decides it: an allow-list, not a filter.
 * The builder takes only the fields below, so a prompt character, an answer, a text or its title,
 * accuracy, or the language cannot reach Discord even if the caller holds them.
 */
export type PresenceActivity =
	| {
			kind: "practice";
			scripts: readonly ScriptType[];
			kanaMode: KanaMode;
			format: AnswerFormat;
			/** Correct answers in a row (the practice page's count). */
			streak: number;
	  }
	| { kind: "text" }
	| { kind: "cards" }
	| { kind: "idle" };

/**
 * The user's Discord settings and the start time that shape the status text. `buildPresence` takes
 * them as its second argument.
 */
export type PresenceOptions = {
	/** Say which scripts and which answer mode; otherwise only "Practising Japanese". */
	showMode: boolean;
	showStreak: boolean;
	/** When the status started, in milliseconds since 1970. */
	startedAt: number;
};

/**
 * The Discord status `buildPresence` returns and `updateDiscord` passes to the desktop app's
 * `discord_update` command. `largeImage` and `smallImage` are art-asset names, not URLs, and
 * `startMs` is epoch ms.
 */
export type DiscordPayload = {
	details: string;
	state?: string;
	largeImage: string;
	largeText: string;
	smallImage?: string;
	smallText?: string;
	startMs: number;
	button: { label: string; url: string };
};

/** The address the status button, "View on GitHub", points to. */
export const REPOSITORY_URL = "https://github.com/Rodrigo-Matuz/kanatype";
/** Discord's limits: text 128 bytes, image keys 32 bytes, button labels 32 characters. */
export const TEXT_LIMIT_BYTES = 128;
/** Only a streak of this many or more is worth showing. */
export const MIN_STREAK = 2;

const encoder = new TextEncoder();

/** At most `limit` UTF-8 bytes, never cutting a character in half. */
export function limitBytes(text: string, limit: number = TEXT_LIMIT_BYTES): string {
	if (encoder.encode(text).length <= limit) return text;
	let out = "";
	for (const char of text) {
		if (encoder.encode(out + char).length > limit) break;
		out += char;
	}
	return out;
}

/** The mode icon as the large image, with the app logo as the small one. */
function withLogo(modeImage: string, modeText: string) {
	return {
		largeImage: modeImage,
		largeText: modeText,
		smallImage: "logo",
		smallText: "KanaType",
	};
}

const SCRIPT_NAMES: Record<ScriptType, string> = {
	hiragana: "Hiragana",
	katakana: "Katakana",
	kanji: "Kanji",
};
const SCRIPT_ORDER: ScriptType[] = ["hiragana", "katakana", "kanji"];

/**
 * The Discord status for an activity. Reads only the allowed fields of `activity` and `options`.
 * Idle gives "Using KanaType"; with `showMode` off only "Practising Japanese" is shown; otherwise
 * it names the mode, and for practice also the scripts and the answer format. A streak is added
 * only for practice, when `showStreak` is on and it reaches `MIN_STREAK`. Text that varies is cut
 * to 128 bytes, and `startMs` is `startedAt` rounded, at least 1.
 */
export function buildPresence(
	activity: PresenceActivity,
	options: PresenceOptions,
): DiscordPayload {
	// With a mode known, the mode icon is the large image and the app logo the small one; otherwise
	// the logo alone is the large image.
	const base = {
		largeImage: "logo",
		largeText: "KanaType",
		startMs: Math.max(1, Math.round(options.startedAt)),
		button: { label: "View on GitHub", url: REPOSITORY_URL },
	};
	const generic = { ...base, details: "Practising Japanese" };
	if (activity.kind === "idle") return { ...base, details: "Using KanaType" };

	const streak =
		activity.kind === "practice" && options.showStreak && activity.streak >= MIN_STREAK
			? `${Math.floor(activity.streak)} in a row`
			: undefined;
	if (!options.showMode) {
		return { ...generic, ...(streak ? { state: limitBytes(streak) } : {}) };
	}

	if (activity.kind === "text") {
		return {
			...base,
			details: "Typing a custom text",
			...withLogo("mode_text", "Custom text"),
		};
	}

	if (activity.kind === "cards") {
		return {
			...base,
			details: "Studying custom cards",
			...withLogo("mode_cards", "Custom cards"),
		};
	}

	const scripts = SCRIPT_ORDER.filter((script) => activity.scripts.includes(script));
	const hasKana = scripts.includes("hiragana") || scripts.includes("katakana");
	const hasKanji = scripts.includes("kanji");
	const paired =
		activity.kanaMode === "paired" &&
		scripts.includes("hiragana") &&
		scripts.includes("katakana");
	const what = paired
		? "kana pairs"
		: hasKana && hasKanji
			? "kana and kanji"
			: hasKanji
				? "kanji"
				: "kana";
	const choice = activity.format !== "type";
	const mode = choice ? "Multiple choice" : "Typing";
	const names = scripts.map((script) => SCRIPT_NAMES[script]).join(", ");
	const state = [names, streak].filter(Boolean).join(" · ");
	return {
		...base,
		details: limitBytes(`Practising ${what} · ${mode}`),
		...(state ? { state: limitBytes(state) } : {}),
		...withLogo(
			paired ? "mode_pairs" : choice ? "mode_choice" : "mode_typing",
			paired ? "Kana pairs" : mode,
		),
	};
}
