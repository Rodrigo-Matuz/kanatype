import { expect, test } from "bun:test";
import en from "@/i18n/locales/en.json";
import { capabilities } from "@/lib/platform/platform";
import { eligibleTips, newTipHistory, PROMO_CHANCE, pickTip, type Tip, tips } from "./tips";

const desktop = capabilities({ tauri: true, userAgent: "Windows" });
const browser = capabilities({ tauri: false, userAgent: "Windows" });
const mouse = { capabilities: desktop, touch: false };

/** A deterministic random source cycling through the given values. */
const cycle = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length];
};

test("every tip has text in English and a unique id", () => {
	expect(new Set(tips.map((tip) => tip.id)).size).toBe(tips.length);
	for (const tip of tips) expect(tip.key in en).toBe(true);
	for (const kind of ["usage", "learning", "motivation", "support", "contribute"]) {
		expect(tips.some((tip) => tip.kind === kind)).toBe(true);
	}
});

test("tips need their capabilities and the right pointer", () => {
	const ids = (context: Parameters<typeof eligibleTips>[1]) =>
		eligibleTips(tips, context).map((tip) => tip.id);
	expect(ids(mouse)).toContain("windowDrag");
	expect(ids(mouse)).toContain("choiceDigits");
	expect(ids({ capabilities: browser, touch: false })).not.toContain("windowDrag");
	expect(ids({ capabilities: desktop, touch: true })).not.toContain("choiceDigits");
});

test("a tip does not repeat until the recent window passes", () => {
	const history = newTipHistory();
	const random = cycle(0.5, 0.2, 0.9, 0.4, 0.7);
	const seen: string[] = [];
	for (let i = 0; i < 40; i++) {
		const picked = pickTip(tips, mouse, history, random);
		if (!picked) throw new Error("no tip");
		expect(seen.slice(-3)).not.toContain(picked.id);
		seen.push(picked.id);
	}
});

test("support and contribute messages appear at most once per session", () => {
	const history = newTipHistory();
	// 0.05 < PROMO_CHANCE: every draw asks for a promo tip.
	const picks = Array.from({ length: 12 }, () => pickTip(tips, mouse, history, cycle(0.05, 0.3)));
	const promo = picks.filter(
		(tip) => tip && (tip.kind === "support" || tip.kind === "contribute"),
	);
	expect(promo.length).toBe(1);
	expect(PROMO_CHANCE).toBeLessThan(0.2);
});

test("most picks are not promotional", () => {
	const history = newTipHistory();
	const first = pickTip(tips, mouse, history, cycle(0.9, 0.3));
	expect(first?.kind).not.toBe("support");
	expect(history.promoShown).toBe(false);
});

test("a single remaining tip is still returned, and no tips gives null", () => {
	const only: Tip[] = [{ id: "a", kind: "usage", key: "tips.choiceMode" }];
	const history = newTipHistory();
	expect(pickTip(only, mouse, history)?.id).toBe("a");
	expect(pickTip(only, mouse, history)?.id).toBe("a");
	expect(pickTip([], mouse, newTipHistory())).toBeNull();
});
