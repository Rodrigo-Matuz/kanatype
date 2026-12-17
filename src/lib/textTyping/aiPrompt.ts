/**
 * The prompt a learner copies to ask an AI for a text to type. It is only text: nothing is sent
 * anywhere by KanaType. The request comes first, then the length, then the rules for the
 * Japanese, then how to answer.
 */

export const LENGTH_MIN = 50;
export const LENGTH_MAX = 10_000;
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
export const LENGTH_ASK_SEVERAL = 5000;

export type LengthWarning = "none" | "short" | "several";

export function lengthWarning(length: number): LengthWarning {
	if (length > LENGTH_ASK_SEVERAL) return "several";
	if (length > LENGTH_MAY_FALL_SHORT) return "short";
	return "none";
}

export type TextPromptText = {
	/** Stands in for the request while it is empty. */
	emptyRequest: string;
	/** Says how long the text should be, with the number already in it. */
	length: string;
	/** The rules for the Japanese, one line each. */
	rules: readonly string[];
	output: string;
};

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
