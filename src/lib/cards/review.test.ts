import { expect, test } from "bun:test";
import type { CardRecord } from "./library";
import { NEW_MEMORY } from "./memory";
import { answerCurrent, sessionLength, startReview, summarize } from "./review";

const card = (id: string): CardRecord => ({
	id,
	deck: [],
	front: id,
	answers: [],
	tags: [],
	createdAt: 0,
	memory: NEW_MEMORY,
});
const seeded = () => {
	let seed = 7;
	return () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
};

test("a session is 20 answers, or two per card in a small deck", () => {
	expect(sessionLength(0)).toBe(0);
	expect(sessionLength(1)).toBe(2);
	expect(sessionLength(3)).toBe(6);
	expect(sessionLength(50)).toBe(20);
});

test("no cards: the session is over before it starts", () => {
	expect(startReview([], seeded()).currentId).toBeNull();
});

test("the session asks a card, takes the answer, and ends after its length", () => {
	const cards = ["a", "b", "c"].map(card);
	const random = seeded();
	let state = startReview(cards, random);
	expect(state.length).toBe(6);
	for (let i = 0; i < 6; i++) {
		expect(state.currentId).not.toBeNull();
		state = answerCurrent(state, cards, 1, { strength: 1, seen: 1, times: [] }, random);
	}
	expect(state.currentId).toBeNull();
	expect(state.answers).toHaveLength(6);
	// Answering a finished session changes nothing.
	expect(answerCurrent(state, cards, 1, NEW_MEMORY, random)).toBe(state);
});

test("answers update the memory the next draw uses, and a badly answered card comes back", () => {
	const cards = ["a", "b", "c", "d", "e"].map(card);
	const random = seeded();
	let state = startReview(cards, random);
	const first = state.currentId as string;
	state = answerCurrent(state, cards, 0, { strength: 0, seen: 1, times: [] }, random);
	expect(state.memories[first].seen).toBe(1);
	const order = [first];
	for (let i = 0; i < 6; i++) {
		order.push(state.currentId as string);
		state = answerCurrent(state, cards, 1, { strength: 1, seen: 1, times: [] }, random);
	}
	// The card answered with 0 returns within a few answers (RETRY_AFTER = 3).
	expect(order.indexOf(first, 1)).toBeGreaterThan(0);
	expect(order.indexOf(first, 1)).toBeLessThanOrEqual(5);
});

test("the summary averages the answers and lists cards still weak, weakest first, once each", () => {
	const cards = ["a", "b", "c"].map(card);
	const random = seeded();
	let state = startReview(cards, random);
	const results = [0.2, 1, 0.4, 0.1];
	for (const result of results) {
		state = answerCurrent(
			state,
			cards,
			result,
			{ strength: result, seen: 1, times: [] },
			random,
		);
	}
	const summary = summarize(state);
	expect(summary.answered).toBe(4);
	expect(summary.average).toBeCloseTo(0.425, 10);
	const asked = state.answers;
	const weak = new Map(asked.map((a) => [a.id, a.result]));
	for (const id of summary.toPractise) expect((weak.get(id) as number) < 0.6).toBe(true);
	expect(new Set(summary.toPractise).size).toBe(summary.toPractise.length);
	const values = summary.toPractise.map((id) => weak.get(id) as number);
	expect([...values].sort((x, y) => x - y)).toEqual(values);
});
