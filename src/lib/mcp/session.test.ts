import { expect, test } from "bun:test";
import { createMemoryCardLibrary } from "@/lib/cards/library";
import { createMemoryLibrary } from "@/lib/textTyping/library";
import {
	CONFIRM_MS,
	confirmation,
	createRequestHandler,
	type McpRequest,
	type Shown,
} from "./session";
import type { ToolOutcome } from "./tools";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function setup(alwaysAllow = false, ms = 80) {
	const library = createMemoryCardLibrary();
	const changedLog: string[] = [];
	const replies: { id: number; outcome: ToolOutcome }[] = [];
	const shownLog: Shown[] = [];
	let visible: Shown | null = null;
	const ask = confirmation(
		(shown) => {
			visible = shown;
			shownLog.push(shown);
		},
		() => {
			visible = null;
		},
		ms,
	);
	const handle = createRequestHandler({
		library,
		texts: createMemoryLibrary(),
		alwaysAllow: () => alwaysAllow,
		ask,
		reply: (id, outcome) => {
			replies.push({ id, outcome });
		},
		changed: () => {
			changedLog.push("changed");
		},
	});
	return {
		library,
		changedLog,
		replies,
		shownLog,
		visible: () => visible,
		handle: (request: McpRequest) => handle(request),
		setAlways: (value: boolean) => {
			alwaysAllow = value;
		},
	};
}

const add = (id: number, question: string): McpRequest => ({
	id,
	method: "add_cards",
	params: { cards: [{ question, answers: ["x"] }] },
});

test("a confirmation stays until it is answered, then reports the answer and goes away", async () => {
	const s = setup(false, 5000);
	s.handle(add(1, "犬"));
	await wait(10);
	expect(s.visible()?.change.kind).toBe("add");
	expect(s.replies).toHaveLength(0);
	expect((await s.library.list()).length).toBe(0);
	s.visible()?.decide("allow");
	await wait(10);
	expect(s.visible()).toBeNull();
	expect(s.replies).toEqual([
		{
			id: 1,
			outcome: { ok: true, result: { added: 1, alreadyThere: 0, notAddedLibraryFull: 0 } },
		},
	]);
	expect((await s.library.list()).map((c) => c.front)).toEqual(["犬"]);
});

test("declining changes nothing, and a second answer to the same question does nothing", async () => {
	const s = setup(false, 5000);
	s.handle(add(1, "犬"));
	await wait(10);
	const shown = s.visible() as Shown;
	shown.decide("deny");
	shown.decide("allow");
	await wait(10);
	expect((await s.library.list()).length).toBe(0);
	expect(s.replies).toHaveLength(1);
	const outcome = s.replies[0].outcome;
	expect(outcome.ok === false && outcome.error.code).toBe("denied");
});

test("an unanswered confirmation gives up on its own with a timeout the assistant can read", async () => {
	const s = setup(false, 40);
	s.handle(add(1, "犬"));
	await wait(120);
	expect(s.visible()).toBeNull();
	const outcome = s.replies[0].outcome;
	expect(outcome.ok === false && outcome.error.code).toBe("timeout");
	expect((await s.library.list()).length).toBe(0);
	// It never waits longer than most assistants do.
	expect(CONFIRM_MS).toBeLessThan(60_000);
});

test("the deadline shown to the learner is when the question gives up", async () => {
	const s = setup(false, 5000);
	const before = Date.now();
	s.handle(add(1, "犬"));
	await wait(10);
	const deadline = (s.visible() as Shown).deadline;
	expect(deadline).toBeGreaterThanOrEqual(before + 5000);
	expect(deadline).toBeLessThan(before + 6000);
	s.visible()?.decide("deny");
});

test("changes wait their turn, so two confirmations never overlap", async () => {
	const s = setup(false, 5000);
	s.handle(add(1, "犬"));
	s.handle(add(2, "猫"));
	await wait(10);
	expect(s.shownLog).toHaveLength(1);
	s.visible()?.decide("allow");
	await wait(20);
	expect(s.shownLog).toHaveLength(2);
	s.visible()?.decide("deny");
	await wait(10);
	expect(s.replies.map((r) => [r.id, r.outcome.ok])).toEqual([
		[1, true],
		[2, false],
	]);
	expect((await s.library.list()).map((c) => c.front)).toEqual(["犬"]);
});

test("reading is answered at once, even while a confirmation is open", async () => {
	const s = setup(false, 5000);
	s.handle(add(1, "犬"));
	await wait(10);
	s.handle({ id: 2, method: "list_folders", params: {} });
	await wait(20);
	expect(s.replies.map((r) => r.id)).toEqual([2]);
	s.visible()?.decide("deny");
});

test("Always allow is read at each request and skips the confirmation", async () => {
	const s = setup(false, 5000);
	s.setAlways(true);
	s.handle(add(1, "犬"));
	await wait(20);
	expect(s.shownLog).toHaveLength(0);
	expect(s.replies[0].outcome.ok).toBe(true);
	s.setAlways(false);
	s.handle(add(2, "猫"));
	await wait(10);
	expect(s.shownLog).toHaveLength(1);
	s.visible()?.decide("deny");
});

test("an unknown request is answered with an error, never run", async () => {
	const s = setup(true);
	for (const [id, method] of [
		[1, "eval"],
		[2, "list_memory"],
		[3, ""],
		[4, "__proto__"],
	] as const) {
		s.handle({ id, method, params: {} });
	}
	await wait(20);
	expect(s.replies.map((r) => r.outcome.ok)).toEqual([false, false, false, false]);
});

test("a failing reply cannot stop later requests", async () => {
	const library = createMemoryCardLibrary();
	let calls = 0;
	const handle = createRequestHandler({
		library,
		texts: createMemoryLibrary(),
		alwaysAllow: () => true,
		ask: async () => "allow",
		reply: () => {
			calls++;
			throw new Error("app gone");
		},
	});
	handle(add(1, "犬"));
	handle(add(2, "猫"));
	await wait(30);
	expect(calls).toBe(2);
	expect((await library.list()).length).toBe(2);
});

test("pages are told after a change goes through, never for a decline, a read or a failure", async () => {
	const s = setup(true);
	s.handle({ id: 1, method: "list_cards", params: {} });
	await wait(10);
	expect(s.changedLog).toEqual([]);
	s.handle(add(2, "犬"));
	await wait(10);
	expect(s.changedLog).toEqual(["changed"]);
	s.handle({ id: 3, method: "delete_cards", params: { ids: ["no-such-card"] } });
	await wait(10);
	expect(s.replies.find((reply) => reply.id === 3)?.outcome.ok).toBe(false);
	expect(s.changedLog).toEqual(["changed"]);
	s.handle({
		id: 4,
		method: "add_text",
		params: { title: "猫", content: "ねこがいます。" },
	});
	await wait(10);
	expect(s.changedLog).toEqual(["changed", "changed"]);

	const asking = setup(false, 5000);
	asking.handle(add(5, "鳥"));
	await wait(10);
	asking.visible()?.decide("deny");
	await wait(10);
	expect(asking.changedLog).toEqual([]);
});
