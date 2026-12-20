import { expect, test } from "bun:test";
import { AT_REST, enterFrom, exitTransition, staggerGap, transitionFor, travel } from "./presets";

test("with no motion everything starts at rest and takes no time", () => {
	for (const kind of ["fade", "up", "down", "left", "right", "scale", "pop"] as const) {
		expect(enterFrom(kind, "none")).toEqual({ ...AT_REST });
	}
	expect(transitionFor("none")).toEqual({ duration: 0 });
});

test("reduced motion travels a third as far and does not overshoot", () => {
	expect(travel("reduced")).toBeLessThan(travel("full") / 2);
	expect(enterFrom("up", "reduced").y).toBe(travel("reduced"));
	expect(enterFrom("pop", "reduced").scale).toBeGreaterThan(
		enterFrom("pop", "full").scale as number,
	);
	expect(transitionFor("reduced", "pop")).toEqual({ duration: 0.16, ease: "easeOut" });
	expect(transitionFor("full", "pop")).toMatchObject({ type: "spring" });
	expect(transitionFor("full", "up", 0.2)).toMatchObject({ delay: 0.2 });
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
