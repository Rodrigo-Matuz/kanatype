import { expect, test } from "bun:test";
import {
	DEFAULT_BASELINE_MS,
	HISTORY_LENGTH,
	MAX_TIME_MS,
	NEW_MEMORY,
	simpleResult,
	timeScore,
	updateMemory,
} from "./memory";

test("a quick remember is 1, a slow one about half, in between is gradual", () => {
	expect(timeScore(2000, [])).toBe(1);
	expect(timeScore(DEFAULT_BASELINE_MS * 3, [])).toBe(0.5);
	const middle = timeScore(DEFAULT_BASELINE_MS, []);
	expect(middle).toBeLessThan(1);
	expect(middle).toBeGreaterThan(0.5);
	expect(timeScore(8000, [])).toBeLessThan(timeScore(5000, []));
});

test("once a card has its own history, speed is judged against it", () => {
	const usuallyFast = [1000, 1100, 900];
	const usuallySlow = [9000, 10_000, 11_000];
	// The same five seconds is slow for one card and quick for the other.
	expect(timeScore(5000, usuallyFast)).toBe(0.5);
	expect(timeScore(5000, usuallySlow)).toBe(1);
});

test("weird times never break the score", () => {
	expect(timeScore(Number.NaN, [])).toBe(0.5);
	expect(timeScore(-5, [])).toBe(1);
	expect(timeScore(Number.POSITIVE_INFINITY, [])).toBe(0.5);
	expect(timeScore(MAX_TIME_MS * 10, [])).toBe(0.5);
});

test("a miss is 0 whatever the time; a remember follows the time", () => {
	expect(simpleResult(false, 100, NEW_MEMORY)).toBe(0);
	expect(simpleResult(true, 100, NEW_MEMORY)).toBe(1);
});

test("the first answer sets the strength, later ones move it halfway", () => {
	const first = updateMemory(NEW_MEMORY, 0.8);
	expect(first).toEqual({ strength: 0.8, seen: 1, times: [] });
	const second = updateMemory(first, 0);
	expect(second.strength).toBeCloseTo(0.4, 10);
	expect(second.seen).toBe(2);
	expect(updateMemory(second, 1).strength).toBeCloseTo(0.7, 10);
});

test("results outside 0..1 are clamped and a bad number counts as a miss", () => {
	expect(updateMemory(NEW_MEMORY, 7).strength).toBe(1);
	expect(updateMemory(NEW_MEMORY, -3).strength).toBe(0);
	expect(updateMemory(NEW_MEMORY, Number.NaN).strength).toBe(0);
});

test("only the last timed answers are kept", () => {
	let memory = NEW_MEMORY;
	for (let i = 1; i <= HISTORY_LENGTH + 4; i++) memory = updateMemory(memory, 1, i * 100);
	expect(memory.times.length).toBe(HISTORY_LENGTH);
	expect(memory.times[HISTORY_LENGTH - 1]).toBe((HISTORY_LENGTH + 4) * 100);
	// An answer with no time leaves the history alone.
	expect(updateMemory(memory, 1).times).toEqual(memory.times);
});
