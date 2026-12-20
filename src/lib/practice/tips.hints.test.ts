import { expect, test } from "bun:test";
import { capabilities } from "@/lib/platform/platform";
import { eligibleTips, tips } from "./tips";

test("with keyboard hints off, no tip about keys is offered", () => {
	const caps = capabilities({ tauri: true, userAgent: "Windows" });
	const shown = eligibleTips(tips, { capabilities: caps, touch: true }).map((tip) => tip.id);
	for (const keyTip of ["tabHint", "choiceDigits", "zoomKeys"])
		expect(shown).not.toContain(keyTip);
	expect(shown).toContain("littleOften");
	const withKeys = eligibleTips(tips, { capabilities: caps, touch: false }).map((tip) => tip.id);
	for (const keyTip of ["tabHint", "choiceDigits", "zoomKeys"])
		expect(withKeys).toContain(keyTip);
});
