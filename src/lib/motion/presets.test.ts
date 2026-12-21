import { expect, test } from "bun:test";
import {
	AT_REST,
	CARD_TRAVEL,
	cardDirection,
	cardEnter,
	cardLeave,
	enterFrom,
	exitTransition,
	leaveTo,
	restAt,
	SCRUB_FROM,
	SWAP_FROM,
	staggerGap,
	transitionFor,
	travel,
	verdictKeyframes,
	verdictTransition,
} from "./presets";

test("with no motion everything starts at rest and takes no time", () => {
	for (const kind of ["fade", "up", "down", "left", "right", "scale", "pop"] as const) {
		expect(enterFrom(kind, "none")).toEqual({ ...AT_REST });
	}
	expect(transitionFor("none")).toEqual({ duration: 0 });
});

test("reduced motion only fades: nothing travels, scales or overshoots", () => {
	expect(travel("reduced")).toBe(0);
	for (const kind of ["fade", "up", "down", "left", "right", "scale", "pop"] as const) {
		expect(enterFrom(kind, "reduced")).toEqual({ opacity: 0 });
	}
	expect(leaveTo("reduced")).toEqual({ opacity: 0 });
	expect(leaveTo("full")).toMatchObject({ opacity: 0, scale: 0.94 });
	expect(transitionFor("reduced", "pop")).toEqual({ duration: 0.16, ease: "easeOut" });
	expect(transitionFor("full", "pop")).toMatchObject({ type: "spring" });
	expect(transitionFor("full", "up", 0.2)).toMatchObject({ delay: 0.2 });
});

test("a thing that replaces another starts part way at reduced motion, so the area never blinks empty", () => {
	expect(enterFrom("up", "reduced", true)).toEqual({ opacity: SWAP_FROM });
	expect(SWAP_FROM).toBeGreaterThan(0);
	expect(SWAP_FROM).toBeLessThan(1);
	// Full motion moves instead, and keeps starting from nothing.
	expect(enterFrom("up", "full", true)).toEqual(enterFrom("up", "full"));
	expect(enterFrom("up", "none", true)).toEqual({ ...AT_REST });
});

test("each entrance moves the way its name says", () => {
	expect(enterFrom("fade", "full")).toEqual({ opacity: 0 });
	expect(enterFrom("up", "full").y).toBeGreaterThan(0);
	expect(enterFrom("down", "full").y).toBeLessThan(0);
	expect(enterFrom("left", "full").x).toBeGreaterThan(0);
	expect(enterFrom("right", "full").x).toBeLessThan(0);
	expect(enterFrom("scale", "full").scale).toBeLessThan(1);
});

test("leaving is quick, and a list staggers only at full motion", () => {
	expect(exitTransition("full")).toMatchObject({ duration: 0.16 });
	expect(exitTransition("reduced")).toMatchObject({ duration: 0.12 });
	expect(staggerGap("full")).toBeGreaterThan(0);
	expect(staggerGap("reduced")).toBe(0);
	expect(staggerGap("none")).toBe(0);
});

test("a verdict animates only where motion is allowed, and a repeated shake goes the other way", () => {
	expect(verdictKeyframes("wrong", "none")).toBeUndefined();
	expect(verdictKeyframes("right", "none")).toBeUndefined();
	const full = verdictKeyframes("wrong", "full", 0) as { x: number[] };
	const again = verdictKeyframes("wrong", "full", 1) as { x: number[] };
	expect(full.x[0]).toBe(0);
	expect(full.x[full.x.length - 1]).toBe(0);
	expect(again.x[1]).toBe(-full.x[1] as number);
	const reduced = verdictKeyframes("wrong", "reduced") as { x: number[] };
	expect(Math.max(...reduced.x.map(Math.abs))).toBeLessThan(Math.max(...full.x.map(Math.abs)));
	expect(verdictKeyframes("right", "full")).toEqual({ scale: [1, 1.06, 1] });
	expect(verdictKeyframes("right", "reduced")).toEqual({ scale: [1, 1.02, 1] });
	expect(verdictTransition("reduced")).toMatchObject({ duration: 0.22 });
});

test("at reduced motion the element is only ever given an opacity", () => {
	expect(restAt("reduced")).toEqual({ opacity: 1 });
	expect(restAt("full")).toEqual({ ...AT_REST });
	expect(restAt("none")).toEqual({ ...AT_REST });
});

test("a card comes in from the side it lies on and the old one leaves the other way", () => {
	expect(cardDirection(3, 4)).toBe(1);
	expect(cardDirection(4, 3)).toBe(-1);
	expect(cardDirection(0, 0)).toBe(1);
	expect(cardEnter(1).x).toBe(CARD_TRAVEL);
	expect(cardEnter(-1).x).toBe(-CARD_TRAVEL);
	expect(cardLeave(1).x).toBeLessThan(0);
	expect(cardLeave(-1).x).toBeGreaterThan(0);
	// It leaves a shorter way than it came, and faded.
	expect(Math.abs(cardLeave(1).x ?? 0)).toBeLessThan(CARD_TRAVEL);
	expect(cardEnter(1).opacity).toBe(0);
	expect(cardLeave(1).opacity).toBe(0);
});

test("while scrubbing a card never starts from nothing and the old one just goes", () => {
	expect(cardEnter(1, true).opacity).toBe(SCRUB_FROM);
	expect(cardEnter(1, true).opacity).toBeGreaterThan(SWAP_FROM);
	expect(Math.abs(cardEnter(1, true).x ?? 0)).toBeLessThan(CARD_TRAVEL);
	expect(cardLeave(1, true)).toEqual({ opacity: 0 });
});
