import type { TranslationKey } from "@/i18n/translation";
import type { Capabilities } from "@/lib/platform/platform";

/**
 * Footer tips. Adding a tip is one entry here plus its text in every language file
 * (`tips.<id>`): the picker takes care of the rest.
 */
export type TipKind = "usage" | "learning" | "motivation" | "support" | "contribute";

/**
 * One footer tip in the catalogue. `key` is the translation key of its text, and `needs` and
 * `pointer` limit which devices see it.
 */
export type Tip = {
	id: string;
	kind: TipKind;
	key: TranslationKey;
	/** Shown only when all of these capabilities are present. */
	needs?: readonly (keyof Capabilities)[];
	/** Shown only with a mouse and keyboard (shortcut tips), or only on touch screens. */
	pointer?: "fine" | "touch";
};

/** A catalogue entry whose text key is `tips.<id>`; `extra` sets `needs` or `pointer`. */
const tip = (id: string, kind: TipKind, extra: Partial<Tip> = {}): Tip => ({
	id,
	kind,
	key: `tips.${id}` as TranslationKey,
	...extra,
});

/**
 * The footer tips catalogue; `pickTip` chooses from it. Each entry needs its `tips.<id>` text in
 * every language file.
 */
export const tips: readonly Tip[] = [
	tip("tabHint", "usage", { pointer: "fine" }),
	tip("zoomKeys", "usage", { needs: ["zoom"], pointer: "fine" }),
	tip("choiceDigits", "usage", { pointer: "fine" }),
	tip("choiceMode", "usage"),
	tip("pairedKana", "usage"),
	tip("levels", "usage"),
	tip("referenceCopy", "usage"),
	tip("languageTheme", "usage"),
	tip("windowDrag", "usage", { needs: ["windowControls"] }),
	tip("littleOften", "learning"),
	tip("recall", "learning"),
	tip("saidAloud", "learning"),
	tip("hiraganaFirst", "learning"),
	tip("missedReturn", "learning"),
	tip("oneStep", "motivation"),
	tip("slowThenSudden", "motivation"),
	tip("missedIsLearning", "motivation"),
	tip("support", "support", { needs: ["donations"] }),
	tip("contribute", "contribute"),
];

/**
 * What `eligibleTips` checks a tip against: the platform capabilities and whether the device is a
 * touch screen.
 */
export type TipContext = { capabilities: Capabilities; touch: boolean };

/** What was shown so far this session. */
export type TipHistory = { recent: string[]; promoShown: boolean };

/** An empty history: no tip shown yet, no support or contribute message shown. */
export const newTipHistory = (): TipHistory => ({ recent: [], promoShown: false });

/** Support and contribute tips are the ones `pickTip` shows rarely. */
const isPromo = (tip: Tip) => tip.kind === "support" || tip.kind === "contribute";
/** Chance that a pick is a support or contribute message, when one is still allowed. */
export const PROMO_CHANCE = 0.1;
const RECENT_LIMIT = 4;

/**
 * The tips that suit this device: every capability in `needs` is present and, when `pointer` is
 * set, it matches `context.touch`. Keeps the catalogue order.
 */
export function eligibleTips(catalogue: readonly Tip[], context: TipContext): Tip[] {
	return catalogue.filter(
		(tip) =>
			(tip.needs ?? []).every((need) => context.capabilities[need]) &&
			(tip.pointer === undefined || (tip.pointer === "touch") === context.touch),
	);
}

/**
 * The next tip: never one of the last few shown, and support or contribute messages at most
 * once per session and only now and then. Updates `history`. Returns null with no tips.
 */
export function pickTip(
	catalogue: readonly Tip[],
	context: TipContext,
	history: TipHistory,
	random: () => number = Math.random,
): Tip | null {
	const eligible = eligibleTips(catalogue, context);
	if (eligible.length === 0) return null;
	const wantsPromo = !history.promoShown && random() < PROMO_CHANCE;
	const regular = eligible.filter((tip) => !isPromo(tip));
	let pool = wantsPromo ? eligible.filter(isPromo) : regular;
	if (pool.length === 0) pool = regular.length > 0 ? regular : eligible;
	const fresh = pool.filter((tip) => !history.recent.includes(tip.id));
	const choices = fresh.length > 0 ? fresh : pool;
	const chosen = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
	history.recent = [...history.recent, chosen.id].slice(-RECENT_LIMIT);
	if (isPromo(chosen)) history.promoShown = true;
	return chosen;
}
