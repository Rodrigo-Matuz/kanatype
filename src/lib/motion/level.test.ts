import { afterEach, expect, test } from "bun:test";
import {
	allows,
	applyMotionLevel,
	currentMotionLevel,
	MOTION_LEVELS,
	parseMotionLevel,
	scrollBehaviorFor,
	systemWantsLessMotion,
} from "./level";

afterEach(() => applyMotionLevel("none", undefined));

test("none plays nothing, reduced plays only the main animations, full plays everything", () => {
	expect(MOTION_LEVELS).toEqual(["none", "reduced", "full"]);
	expect([allows("none", "main"), allows("none", "extra")]).toEqual([false, false]);
	expect([allows("reduced", "main"), allows("reduced", "extra")]).toEqual([true, false]);
	expect([allows("full", "main"), allows("full", "extra")]).toEqual([true, true]);
});

test("a stored level wins over the system, and anything else follows the system", () => {
	for (const level of MOTION_LEVELS) {
		expect(parseMotionLevel(level, true)).toBe(level);
		expect(parseMotionLevel(level, false)).toBe(level);
	}
	for (const raw of [null, undefined, "", "off", "FULL", 3, {}]) {
		expect(parseMotionLevel(raw, true)).toBe("reduced");
		expect(parseMotionLevel(raw, false)).toBe("full");
	}
});

test("only full motion scrolls smoothly", () => {
	expect(scrollBehaviorFor("none")).toBe("auto");
	expect(scrollBehaviorFor("reduced")).toBe("auto");
	expect(scrollBehaviorFor("full")).toBe("smooth");
});

test("the level in force is remembered and written to the page", () => {
	const root = { dataset: {} } as unknown as HTMLElement;
	expect(currentMotionLevel()).toBe("none");
	applyMotionLevel("reduced", root);
	expect(currentMotionLevel()).toBe("reduced");
	expect(root.dataset.motion).toBe("reduced");
	applyMotionLevel("full", root);
	expect(root.dataset.motion).toBe("full");
});

test("asking the system never throws", () => {
	const scope = globalThis as unknown as { matchMedia?: unknown };
	const saved = scope.matchMedia;
	try {
		scope.matchMedia = () => ({ matches: true });
		expect(systemWantsLessMotion()).toBe(true);
		scope.matchMedia = () => {
			throw new Error("no");
		};
		expect(systemWantsLessMotion()).toBe(false);
		scope.matchMedia = undefined;
		expect(systemWantsLessMotion()).toBe(false);
	} finally {
		scope.matchMedia = saved;
	}
});
