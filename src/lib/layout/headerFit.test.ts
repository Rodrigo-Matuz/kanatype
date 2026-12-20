import { expect, test } from "bun:test";
import { requiredHeaderWidth } from "./headerFit";

test("a row needs its items, the gaps between them and the padding", () => {
	expect(
		requiredHeaderWidth({ padding: 96, gap: 24, items: [250, 330, 400], centered: false }),
	).toBe(96 + 980 + 48);
});

test("a centred title reserves the wider side on both sides", () => {
	expect(
		requiredHeaderWidth({ padding: 96, gap: 24, items: [250, 200, 400], centered: true }),
	).toBe(96 + 200 + 800 + 48);
});
