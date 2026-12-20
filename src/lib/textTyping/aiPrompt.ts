/**
 * The prompt a learner copies to ask an AI for a text to type. It is only text: nothing is sent
 * anywhere by KanaType. The request comes first, then the length, then the rules for the
 * Japanese, then how to answer.
 */

export const LENGTH_MIN = 50;
/** The longest text the length control lets the learner ask an AI for, in characters. */
export const LENGTH_MAX = 10_000;
/** The length the control starts at, in characters. */
export const LENGTH_DEFAULT = 300;

/**
 * The lengths the slider stops at: fine steps where most texts are, wider ones further up. A
 * linear bar from 50 to 10,000 would squeeze every ordinary text into its first few pixels. The
 * number box takes any exact value in between.
 */
export const LENGTH_STOPS: readonly number[] = (() => {
	const stops: number[] = [];
	const run = (to: number, by: number) => {
		for (
			let at = stops.length === 0 ? LENGTH_MIN : stops[stops.length - 1] + by;
			at <= to;
			at += by
		) {
			stops.push(at);
		}
	};
	run(300, 25);
	run(1000, 50);
	run(3000, 250);
	run(LENGTH_MAX, 500);
	return stops;
})();

/** The slider position (0-based) whose length is closest to `length`. */
export function nearestStop(length: number): number {
	let best = 0;
	for (let index = 1; index < LENGTH_STOPS.length; index++) {
		if (Math.abs(LENGTH_STOPS[index] - length) < Math.abs(LENGTH_STOPS[best] - length))
			best = index;
	}
	return best;
}

/** Up to this length the buttons move by `STEP_SMALL`, above it by `STEP_LARGE`. */
export const LENGTH_STEP_UNTIL = 1000;
const STEP_SMALL = 100;
const STEP_LARGE = 500;

/**
 * The next length on an even grid, up (`1`) or down (`-1`): every 100 characters up to 1,000, then
 * every 500 up to 10,000, so each press moves the same distance wherever the value is. A value
 * between two steps (the box takes any whole number) snaps to the next step in that direction, so
 * the sequence stays round. The ends are the limits. The bar's own arrow keys keep using the
 * finer stops.
 */
export function stepLength(length: number, direction: 1 | -1): number {
	const clamp = (n: number) => Math.min(LENGTH_MAX, Math.max(LENGTH_MIN, n));
	if (direction === 1) {
		const step = length < LENGTH_STEP_UNTIL ? STEP_SMALL : STEP_LARGE;
		return clamp((Math.floor(length / step) + 1) * step);
	}
	const step = length <= LENGTH_STEP_UNTIL ? STEP_SMALL : STEP_LARGE;
	return clamp((Math.ceil(length / step) - 1) * step);
}

/** What was typed in the length box as a length, or null while it is not a whole number in range. */
export function parseLength(text: string): number | null {
	const trimmed = text.trim().replace(/[.,\s]/g, "");
	if (!/^\d{1,6}$/.test(trimmed)) return null;
	const value = Number(trimmed);
	return value >= LENGTH_MIN && value <= LENGTH_MAX ? value : null;
}

/** Past these lengths an AI, a free one on its default effort most of all, tends to fall short. */
export const LENGTH_MAY_FALL_SHORT = 1000;
/**
 * Above this length (in characters) the warning is `several`: ask for the text in several parts.
 */
export const LENGTH_ASK_SEVERAL = 5000;

/** How strongly the length control warns about the requested length, from `lengthWarning`. */
export type LengthWarning = "none" | "short" | "several";

/**
 * How strongly to warn about a requested length: `several` above LENGTH_ASK_SEVERAL, `short` (the
 * AI may fall short) above LENGTH_MAY_FALL_SHORT, otherwise `none`.
 */
export function lengthWarning(length: number): LengthWarning {
	if (length > LENGTH_ASK_SEVERAL) return "several";
	if (length > LENGTH_MAY_FALL_SHORT) return "short";
	return "none";
}

/**
 * The wording `textPrompt` puts around the learner's request, already translated to the interface
 * language.
 */
export type TextPromptText = {
	/** Stands in for the request while it is empty. */
	emptyRequest: string;
	/** Says how long the text should be, with the number already in it. */
	length: string;
	/** The rules for the Japanese, one line each. */
	rules: readonly string[];
	output: string;
};

/**
 * The prompt text: the trimmed request (or `text.emptyRequest` when blank), a blank line, the
 * length line, the rules as `- ` lines, a blank line, then the output line, joined with newlines.
 */
export function textPrompt(request: string, text: TextPromptText): string {
	return [
		request.trim() === "" ? text.emptyRequest : request.trim(),
		"",
		text.length,
		...text.rules.map((rule) => `- ${rule}`),
		"",
		text.output,
	].join("\n");
}

/** Which scripts the text may use. */
export type Scripts = { hiragana: boolean; katakana: boolean; kanji: boolean };
/** The name of one script the text may use; a key of `Scripts`. */
export type ScriptName = keyof Scripts;
/** Every `ScriptName`, in the order the script picker lists them. */
export const SCRIPT_NAMES: readonly ScriptName[] = ["hiragana", "katakana", "kanji"];

/** Today's behaviour: Japanese as it is normally written. */
export const SCRIPTS_DEFAULT: Scripts = { hiragana: true, katakana: true, kanji: true };

/**
 * Flips one script. The last one picked stays picked: a text has to be written in something, so
 * pressing it does nothing.
 */
export function toggleScript(scripts: Scripts, name: ScriptName): Scripts {
	const next = { ...scripts, [name]: !scripts[name] };
	return SCRIPT_NAMES.some((key) => next[key]) ? next : scripts;
}

/** Whether `name` is the only script picked, so that it cannot be switched off. */
export function isLastScript(scripts: Scripts, name: ScriptName): boolean {
	return scripts[name] && SCRIPT_NAMES.filter((key) => scripts[key]).length === 1;
}

/** The seven non-empty choices, named by their letters: h, k, j (kanji), hk, hj, kj, hkj. */
export type ScriptChoice = "h" | "k" | "j" | "hk" | "hj" | "kj" | "hkj";

/** The letters naming the picked scripts; with none picked it gives `hkj`, all three. */
export function scriptChoice(scripts: Scripts): ScriptChoice {
	const letters = `${scripts.hiragana ? "h" : ""}${scripts.katakana ? "k" : ""}${scripts.kanji ? "j" : ""}`;
	return (letters === "" ? "hkj" : letters) as ScriptChoice;
}

/** Kanji alone, or with katakana, still needs the few hiragana that grammar cannot do without. */
export function needsGrammarKana(scripts: Scripts): boolean {
	return scripts.kanji && !scripts.hiragana;
}
