import { expect, test } from "bun:test";
import { type CardLibrary, createMemoryCardLibrary } from "@/lib/cards/library";
import { NEW_MEMORY } from "@/lib/cards/memory";
import {
	type Ask,
	type Change,
	MAX_BATCH,
	MAX_LIST,
	type McpMethod,
	PREVIEW_CARDS,
	runTool,
	type Verdict,
} from "./tools";

/** Records every confirmation asked and answers each with `verdict`. */
function asker(verdict: Verdict = "allow") {
	const asked: Change[] = [];
	const ask: Ask = async (change) => {
		asked.push(change);
		return verdict;
	};
	return { ask, asked };
}

const library = (): CardLibrary => {
	let n = 0;
	return createMemoryCardLibrary({ uuid: () => `id-${++n}` });
};

async function seed(lib: CardLibrary) {
	await lib.addMany([
		{ deck: ["Food"], tags: ["n5"], front: "すし", answers: ["sushi"] },
		{ deck: ["Food"], tags: [], front: "ごはん", answers: ["rice", "meal"] },
		{ deck: ["Animals"], tags: ["n5"], front: "犬", answers: ["dog"] },
		{ deck: [], tags: [], front: "桜", answers: [] },
	]);
}

const call = (
	lib: CardLibrary,
	method: McpMethod,
	params: unknown,
	verdict: Verdict = "allow",
	always = false,
) => {
	const { ask, asked } = asker(verdict);
	return runTool(lib, method, params, ask, always).then((outcome) => ({ outcome, asked }));
};

const result = (outcome: Awaited<ReturnType<typeof call>>["outcome"]) => {
	if (!outcome.ok) throw new Error(`failed: ${outcome.error.message}`);
	return outcome.result as Record<string, unknown>;
};

test("folders and cards are read without asking, and show only the card's content", async () => {
	const lib = library();
	await seed(lib);
	const folders = await call(lib, "list_folders", {});
	expect(result(folders.outcome)).toEqual({
		cards: 4,
		folders: [
			{ folder: "Animals", cards: 1, total: 1 },
			{ folder: "Food", cards: 2, total: 2 },
		],
	});
	const cards = await call(lib, "list_cards", {});
	const list = result(cards.outcome);
	expect(list.total).toBe(4);
	expect(list.cards).toEqual([
		{ id: "id-1", question: "すし", answers: ["sushi"], folder: "Food", labels: ["n5"] },
		{ id: "id-2", question: "ごはん", answers: ["rice", "meal"], folder: "Food", labels: [] },
		{ id: "id-3", question: "犬", answers: ["dog"], folder: "Animals", labels: ["n5"] },
		{ id: "id-4", question: "桜", answers: [], folder: "", labels: [] },
	]);
	expect(folders.asked.length + cards.asked.length).toBe(0);
});

test("what an assistant reads never includes how well a card is known or when it was made", async () => {
	const lib = library();
	await seed(lib);
	await lib.saveMemory("id-1", { ...NEW_MEMORY, seen: 9, strength: 0.1, times: [1200] });
	const { outcome } = await call(lib, "list_cards", {});
	const json = JSON.stringify(outcome);
	for (const word of ["memory", "seen", "strength", "times", "createdAt"]) {
		expect(json, word).not.toContain(`"${word}"`);
	}
	for (const card of result(outcome).cards as object[]) {
		expect(Object.keys(card).sort()).toEqual(["answers", "folder", "id", "labels", "question"]);
	}
});

test("cards can be listed by folder (with the folders inside it) or label, and in pages", async () => {
	const lib = library();
	await seed(lib);
	expect(result((await call(lib, "list_cards", { folder: "Food" })).outcome).total).toBe(2);
	expect(result((await call(lib, "list_cards", { label: "N5" })).outcome).total).toBe(2);
	const page = result((await call(lib, "list_cards", { limit: 1, offset: 3 })).outcome);
	expect(page.returned).toBe(1);
	expect((page.cards as { question: string }[])[0].question).toBe("桜");
	expect(result((await call(lib, "list_cards", { offset: 50 })).outcome).returned).toBe(0);
	// A huge limit is cut down.
	const many = library();
	await many.addMany(
		Array.from({ length: MAX_LIST + 20 }, (_, i) => ({
			deck: [],
			tags: [],
			front: `q${i}`,
			answers: [],
		})),
	);
	const big = result((await call(many, "list_cards", { limit: 100000 })).outcome);
	expect(big.returned).toBe(MAX_LIST);
	expect(big.total).toBe(MAX_LIST + 20);
});

test("adding cards asks first, spells out what will be added, then adds", async () => {
	const lib = library();
	const { outcome, asked } = await call(lib, "add_cards", {
		folder: "Japanese::Food",
		cards: [
			{ question: "すし", answers: ["sushi"], labels: ["N5", "food"] },
			{ question: "犬", answers: ["dog", "hound"], folder: "Animals" },
			{ question: "桜" },
		],
	});
	expect(asked).toEqual([
		{
			kind: "add",
			total: 3,
			folders: ["Japanese::Food", "Animals"],
			sample: [
				{
					question: "すし",
					answers: ["sushi"],
					folder: "Japanese::Food",
					labels: ["n5", "food"],
				},
				{ question: "犬", answers: ["dog", "hound"], folder: "Animals", labels: [] },
				{ question: "桜", answers: [], folder: "Japanese::Food", labels: [] },
			],
		},
	]);
	expect(result(outcome)).toEqual({ added: 3, alreadyThere: 0, notAddedLibraryFull: 0 });
	expect((await lib.list()).map((c) => c.front)).toEqual(["すし", "犬", "桜"]);
	// The same cards again are recognised, not doubled.
	const again = await call(lib, "add_cards", {
		cards: [{ question: "犬", answers: ["dog", "hound"], folder: "Animals" }],
	});
	expect(result(again.outcome)).toEqual({ added: 0, alreadyThere: 1, notAddedLibraryFull: 0 });
});

test("a refusal or a missing answer changes nothing, and tells the assistant what to do", async () => {
	for (const verdict of ["deny", "timeout"] as const) {
		const lib = library();
		await seed(lib);
		const before = JSON.stringify(await lib.list());
		for (const [method, params] of [
			["add_cards", { cards: [{ question: "猫", answers: ["cat"] }] }],
			["update_card", { id: "id-1", question: "すし", answers: ["raw fish"] }],
			["delete_cards", { ids: ["id-1", "id-2"] }],
		] as const) {
			const { outcome, asked } = await call(lib, method, params, verdict);
			expect(asked).toHaveLength(1);
			expect(outcome.ok).toBe(false);
			if (outcome.ok) continue;
			expect(outcome.error.code).toBe(verdict === "deny" ? "denied" : "timeout");
			expect(outcome.error.message).toContain("nothing was changed");
			if (verdict === "timeout") {
				// The assistant is told a confirmation appears and that "Always allow" exists.
				expect(outcome.error.message).toContain("confirmation appears");
				expect(outcome.error.message).toContain("Always allow");
			} else {
				expect(outcome.error.message).toContain("Do not retry");
			}
		}
		expect(JSON.stringify(await lib.list())).toBe(before);
	}
});

test("with Always allow on nothing is asked, and the change is made", async () => {
	const lib = library();
	await seed(lib);
	const added = await call(
		lib,
		"add_cards",
		{ cards: [{ question: "猫", answers: ["cat"] }] },
		"deny",
		true,
	);
	const updated = await call(
		lib,
		"update_card",
		{ id: "id-1", question: "すし", answers: ["raw fish"] },
		"deny",
		true,
	);
	const deleted = await call(lib, "delete_cards", { ids: ["id-2"] }, "deny", true);
	expect(added.asked.length + updated.asked.length + deleted.asked.length).toBe(0);
	expect(result(added.outcome).added).toBe(1);
	expect(result(updated.outcome).changed).toBe(true);
	expect(result(deleted.outcome).deleted).toBe(1);
	expect((await lib.list()).map((c) => c.front)).toEqual(["すし", "犬", "桜", "猫"]);
});

test("editing replaces the card, shows before and after, and moves it between folders", async () => {
	const lib = library();
	await seed(lib);
	const { outcome, asked } = await call(lib, "update_card", {
		id: "id-3",
		question: "犬",
		answers: ["dog", "puppy"],
		folder: "Food::Pets",
		labels: ["n4"],
	});
	expect(result(outcome)).toEqual({ changed: true });
	expect(asked).toEqual([
		{
			kind: "update",
			before: { question: "犬", answers: ["dog"], folder: "Animals", labels: ["n5"] },
			after: {
				question: "犬",
				answers: ["dog", "puppy"],
				folder: "Food::Pets",
				labels: ["n4"],
			},
		},
	]);
	const card = (await lib.list()).find((c) => c.id === "id-3");
	expect(card?.deck).toEqual(["Food", "Pets"]);
	// Nothing to change: no question, no change.
	const same = await call(lib, "update_card", { id: "id-4", question: "桜" });
	expect(result(same.outcome)).toEqual({ changed: false });
	expect(same.asked).toHaveLength(0);
	// Becoming a copy of another card is refused.
	const copy = await call(lib, "update_card", {
		id: "id-2",
		question: "すし",
		answers: ["sushi"],
		folder: "Food",
		labels: ["n5"],
	});
	expect(copy.outcome.ok).toBe(false);
	if (!copy.outcome.ok) expect(copy.outcome.error.code).toBe("conflict");
	// An unknown card.
	const none = await call(lib, "update_card", { id: "nope", question: "x" });
	if (none.outcome.ok) throw new Error("expected a failure");
	expect(none.outcome.error.code).toBe("not_found");
	expect(none.asked).toHaveLength(0);
});

test("deleting asks with the cards named, reports unknown ids, and removes only what exists", async () => {
	const lib = library();
	await seed(lib);
	const { outcome, asked } = await call(lib, "delete_cards", {
		ids: ["id-1", "id-1", "ghost", "id-4"],
	});
	expect(result(outcome)).toEqual({ deleted: 2, notFound: ["ghost"] });
	const change = asked[0];
	if (change.kind !== "delete") throw new Error("expected a delete");
	expect(change.total).toBe(2);
	expect(change.sample.map((c) => c.question)).toEqual(["すし", "桜"]);
	expect((await lib.list()).map((c) => c.id)).toEqual(["id-2", "id-3"]);
	const none = await call(lib, "delete_cards", { ids: ["ghost"] });
	if (none.outcome.ok) throw new Error("expected a failure");
	expect(none.outcome.error.code).toBe("not_found");
	expect(none.asked).toHaveLength(0);
});

test("a long list in a confirmation is cut to a few cards and counted", async () => {
	const lib = library();
	const cards = Array.from({ length: 30 }, (_, i) => ({ question: `q${i}`, answers: [`a${i}`] }));
	const { asked } = await call(lib, "add_cards", { cards });
	const change = asked[0];
	if (change.kind !== "add") throw new Error("expected an add");
	expect(change.total).toBe(30);
	expect(change.sample).toHaveLength(PREVIEW_CARDS);
});

test("bad parameters are refused with a plain reason, before anything is asked or changed", async () => {
	const lib = library();
	await seed(lib);
	const before = JSON.stringify(await lib.list());
	const bad: [McpMethod, unknown, string][] = [
		["add_cards", {}, "at least one card"],
		["add_cards", { cards: [] }, "at least one card"],
		["add_cards", { cards: "nope" }, "at least one card"],
		["add_cards", { cards: [{ question: "" }] }, "Card 1: the question is empty"],
		["add_cards", { cards: [{ question: "ok" }, { question: 5 }] }, '"question" must be text'],
		["add_cards", { cards: [{ question: "a", answers: "dog" }] }, "list of text"],
		["add_cards", { cards: [{ question: "a".repeat(501) }] }, "longer than 500"],
		[
			"add_cards",
			{ cards: [{ question: "a", answers: Array(21).fill("x") }] },
			"more than 20 answers",
		],
		["add_cards", { cards: [7] }, "must be an object"],
		["add_cards", { cards: Array(MAX_BATCH + 1).fill({ question: "x" }) }, "at most"],
		["update_card", { question: "x" }, '"id" is required'],
		["delete_cards", {}, "at least one card id"],
		["delete_cards", { ids: [3] }, "list of text"],
		["list_cards", { limit: -1 }, "whole number"],
		["list_cards", { offset: 1.5 }, "whole number"],
		["list_cards", { folder: 4 }, "must be text"],
		["list_cards", [], "must be an object"],
	];
	for (const [method, params, reason] of bad) {
		const { outcome, asked } = await call(lib, method, params);
		expect(outcome.ok, `${method} ${JSON.stringify(params).slice(0, 40)}`).toBe(false);
		if (outcome.ok) continue;
		expect(outcome.error.code).toBe("bad_params");
		expect(outcome.error.message).toContain(reason);
		expect(asked).toHaveLength(0);
	}
	expect(JSON.stringify(await lib.list())).toBe(before);
});

test("a nothing-at-all call to a read tool works", async () => {
	const lib = library();
	expect(result((await call(lib, "list_folders", undefined)).outcome)).toEqual({
		cards: 0,
		folders: [],
	});
	expect(result((await call(lib, "list_cards", null)).outcome).total).toBe(0);
});

test("if the library itself fails, the assistant gets a plain failure, not an exception", async () => {
	const lib = library();
	lib.list = async () => {
		throw new Error("disk on fire");
	};
	const { outcome } = await call(lib, "list_cards", {});
	if (outcome.ok) throw new Error("expected a failure");
	expect(outcome.error.code).toBe("failed");
	expect(outcome.error.message).not.toContain("fire");
});

test("counting, finding one card and deleting cards never list the whole library", async () => {
	const lib = library();
	await seed(lib);
	lib.list = async () => {
		throw new Error("the whole library was read");
	};
	expect(result((await call(lib, "list_folders", {})).outcome).cards).toBe(4);
	const edit = await call(lib, "update_card", {
		id: "id-3",
		question: "犬",
		answers: ["dog", "pup"],
	});
	expect(result(edit.outcome)).toEqual({ changed: true });
	expect((await call(lib, "update_card", { id: "ghost", question: "x" })).outcome.ok).toBe(false);
	const gone = await call(lib, "delete_cards", { ids: ["id-1", "ghost", "id-2"] });
	expect(result(gone.outcome)).toEqual({ deleted: 2, notFound: ["ghost"] });
	expect(await lib.count()).toBe(2);
});

test("deleting cards is one removal: a failure leaves every card, and the assistant is told it failed", async () => {
	const lib = library();
	await seed(lib);
	const removeMany = lib.removeMany;
	let calls = 0;
	lib.removeMany = async () => {
		calls++;
		throw new Error("disk full");
	};
	lib.remove = async () => {
		throw new Error("one at a time is not how it is done");
	};
	const { outcome } = await call(lib, "delete_cards", { ids: ["id-1", "id-2", "id-3"] });
	if (outcome.ok) throw new Error("expected a failure");
	expect(outcome.error.code).toBe("failed");
	expect(calls).toBe(1);
	expect(await lib.count()).toBe(4);
	lib.removeMany = removeMany;
	expect(
		result((await call(lib, "delete_cards", { ids: ["id-1", "id-2", "id-3"] })).outcome),
	).toEqual({
		deleted: 3,
		notFound: [],
	});
});
