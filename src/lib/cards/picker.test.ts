import { expect, test } from "bun:test";
import { type CardMemory, NEW_MEMORY } from "./memory";
import {
	afterAnswer,
	EMPTY_SESSION,
	MIN_WEIGHT,
	pickNext,
	RECENT,
	RETRY_AFTER,
	weightOf,
} from "./picker";

/** A small seeded generator (mulberry32), so draws are reproducible. */
function seeded(seed: number) {
	let a = seed;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const memory = (strength: number): CardMemory => ({ strength, seen: 3, times: [] });
const card = (id: string, strength: number) => ({ id, memory: memory(strength) });

test("no cards, no pick", () => {
	expect(pickNext([], EMPTY_SESSION, seeded(1))).toBeNull();
});

test("the same seed draws the same session", () => {
	const cards = ["a", "b", "c", "d", "e"].map((id, i) => card(id, i / 5));
	const run = () => {
		const random = seeded(42);
		let session = EMPTY_SESSION;
		const order: string[] = [];
		for (let i = 0; i < 20; i++) {
			const id = pickNext(cards, session, random) as string;
			order.push(id);
			session = afterAnswer(session, id, 0.9);
		}
		return order.join("");
	};
	expect(run()).toBe(run());
});

test("weak cards come up more often than strong ones, and strong ones still do", () => {
	const cards = [
		card("weak", 0.1),
		card("strong", 0.95),
		card("other", 0.5),
		card("other2", 0.5),
	];
	const random = seeded(7);
	const counts: Record<string, number> = { weak: 0, strong: 0, other: 0, other2: 0 };
	let session = EMPTY_SESSION;
	for (let i = 0; i < 4000; i++) {
		const id = pickNext(cards, session, random) as string;
		counts[id]++;
		session = afterAnswer(session, id, 0.9);
	}
	expect(counts.weak).toBeGreaterThan(counts.other);
	expect(counts.other).toBeGreaterThan(counts.strong);
	expect(counts.strong).toBeGreaterThan(0);
});

test("an unseen card is drawn like a fairly weak one", () => {
	expect(weightOf(NEW_MEMORY)).toBeGreaterThan(weightOf(memory(0.8)));
	expect(weightOf(NEW_MEMORY)).toBeLessThan(weightOf(memory(0)));
	expect(weightOf(memory(1))).toBeCloseTo(MIN_WEIGHT, 10);
});

test("the cards just shown are not drawn again at once", () => {
	const cards = ["a", "b", "c", "d"].map((id) => card(id, 0.2));
	const random = seeded(3);
	let session = EMPTY_SESSION;
	let previous: string[] = [];
	for (let i = 0; i < 200; i++) {
		const id = pickNext(cards, session, random) as string;
		expect(previous.slice(-RECENT)).not.toContain(id);
		previous = [...previous, id];
		session = afterAnswer(session, id, 0.9);
	}
});

test("a single card is still drawn every time", () => {
	const only = [card("x", 0.5)];
	let session = EMPTY_SESSION;
	for (let i = 0; i < 5; i++) {
		expect(pickNext(only, session, seeded(i))).toBe("x");
		session = afterAnswer(session, "x", 0.9);
	}
});

test("a card answered badly returns after a few answers, never sooner", () => {
	// "a" is by far the weakest card, so it would be drawn the moment it was allowed.
	const cards = ["a", "b", "c", "d", "e", "f", "g"].map((id) => card(id, id === "a" ? 0 : 0.95));
	const random = seeded(11);
	let session = afterAnswer(EMPTY_SESSION, "a", 0.2); // failed
	for (let step = 1; step <= RETRY_AFTER; step++) {
		const id = pickNext(cards, session, random) as string;
		if (step <= RETRY_AFTER) expect(id).not.toBe("a");
		session = afterAnswer(session, id, 0.9);
	}
	expect(pickNext(cards, session, random)).toBe("a");
	// Answering it well clears it.
	session = afterAnswer(session, "a", 0.9);
	expect(session.retry).toEqual([]);
});

test("a card answered badly twice waits again from the second time", () => {
	let session = afterAnswer(EMPTY_SESSION, "a", 0.1);
	session = afterAnswer(session, "b", 0.9);
	session = afterAnswer(session, "a", 0.1);
	expect(session.retry).toEqual([{ id: "a", wait: RETRY_AFTER }]);
});

test("a good answer does not queue a return, and the history stays short", () => {
	let session = EMPTY_SESSION;
	for (const id of ["a", "b", "c", "d", "e"]) session = afterAnswer(session, id, 0.8);
	expect(session.retry).toEqual([]);
	expect(session.shown).toEqual(["d", "e"]);
});

test("a retry for a card no longer in the deck is ignored", () => {
	const session = { shown: [], retry: [{ id: "gone", wait: 0 }] };
	expect(pickNext([card("a", 0.5)], session, seeded(1))).toBe("a");
});
