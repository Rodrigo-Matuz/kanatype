import { expect, test } from "bun:test";
import { MAX_FILE_BYTES } from "@/lib/textTyping/decode";
import {
	createMemoryLibrary,
	deriveTitle,
	MAX_TEXTS,
	prepareText,
	type TextLibrary,
	TITLE_MAX,
} from "@/lib/textTyping/library";
import { createChallengeLog } from "./challengeLog";
import { createLearningStore } from "./learningStore";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import { failingDelete, openTestDriver } from "./testDriver";
import { createSqlTextLibrary } from "./textLibrary";

const T0 = 1_700_000_000_000;

async function sqlLibrary(): Promise<TextLibrary> {
	const db = openTestDriver();
	await migrate(db, migrations);
	let n = 0;
	return createSqlTextLibrary(db, { now: () => T0 + n++, uuid: () => `id${n}` });
}
const memoryLibrary = async (): Promise<TextLibrary> => {
	let n = 0;
	return createMemoryLibrary({ now: () => T0 + n++, uuid: () => `id${n}` });
};

for (const [name, make] of [
	["SQLite", sqlLibrary],
	["memory", memoryLibrary],
] as const) {
	test(`${name}: a pasted text is stored cleaned, with a title taken from its first line`, async () => {
		const library = await make();
		const result = await library.add({
			content: "\uFEFF吾輩は猫である。\r\n名前はまだ無い。  \r\n",
			source: "paste",
		});
		expect(result).toMatchObject({
			ok: true,
			duplicate: false,
			text: { title: "吾輩は猫である。", source: "paste", graphemes: 17 },
		});
		if (!result.ok) throw new Error("not added");
		const record = await library.get(result.text.id);
		expect(record?.content).toBe("吾輩は猫である。\n名前はまだ無い。");
		expect(record?.bytes).toBe(new TextEncoder().encode(record?.content ?? "").length);
		expect(record?.lastPracticedAt).toBeNull();
	});

	test(`${name}: search finds texts by title or content, ignoring case and Latin accents`, async () => {
		const library = await make();
		const poem = await library.add({
			content: "A vida é bela",
			source: "paste",
			title: "Poema",
		});
		const haiku = await library.add({
			content: "古池や 蛙飛び込む",
			source: "paste",
			title: "Haiku",
		});
		if (!poem.ok || !haiku.ok) throw new Error("not added");
		expect(await library.search("VIDA bela")).toEqual([poem.text.id]);
		expect(await library.search("haiku")).toEqual([haiku.text.id]);
		expect(await library.search("蛙")).toEqual([haiku.text.id]);
		expect(await library.search("ebela")).toEqual([]);
		expect((await library.search("  ")).sort()).toEqual([poem.text.id, haiku.text.id].sort());
	});

	test(`${name}: a file's name becomes the title, an explicit title wins`, async () => {
		const library = await make();
		const a = await library.add({
			content: "content one",
			source: "file",
			fileName: "my notes.txt",
		});
		const b = await library.add({
			content: "content two",
			source: "file",
			fileName: "x.txt",
			title: "Chosen",
		});
		expect(a.ok && a.text.title).toBe("my notes");
		expect(b.ok && b.text.title).toBe("Chosen");
	});

	test(`${name}: the same text added twice is kept once and says so`, async () => {
		const library = await make();
		const first = await library.add({ content: "same text", source: "paste" });
		const second = await library.add({
			content: "same text\r\n",
			source: "file",
			fileName: "again.txt",
		});
		expect(first.ok && first.duplicate).toBe(false);
		expect(second).toMatchObject({ ok: true, duplicate: true });
		expect(second.ok && first.ok && second.text.id === first.text.id).toBe(true);
		expect((await library.usage()).count).toBe(1);
	});

	test(`${name}: blank and oversized texts are refused, nothing is stored`, async () => {
		const library = await make();
		expect(await library.add({ content: " \n\t ", source: "paste" })).toEqual({
			ok: false,
			reason: "blank",
		});
		expect(
			await library.add({ content: "あ".repeat(MAX_FILE_BYTES / 3 + 10), source: "paste" }),
		).toEqual({ ok: false, reason: "too-large" });
		expect((await library.usage()).count).toBe(0);
	});

	test(`${name}: the library is full at ${MAX_TEXTS} texts`, async () => {
		const library = await make();
		for (let i = 0; i < MAX_TEXTS; i++) {
			const added = await library.add({ content: `text number ${i}`, source: "paste" });
			if (!added.ok) throw new Error(`refused at ${i}`);
		}
		expect(await library.add({ content: "one too many", source: "paste" })).toEqual({
			ok: false,
			reason: "library-full",
		});
		// A duplicate of something already there is still recognised, not refused as full.
		expect(await library.add({ content: "text number 3", source: "paste" })).toMatchObject({
			ok: true,
			duplicate: true,
		});
	});

	test(`${name}: list is newest first and has no content, rename and remove work`, async () => {
		const library = await make();
		const a = await library.add({ content: "first", source: "paste" });
		const b = await library.add({ content: "second", source: "paste" });
		if (!a.ok || !b.ok) throw new Error("not added");
		const list = await library.list();
		expect(list.map((t) => t.title)).toEqual(["second", "first"]);
		expect("content" in list[0]).toBe(false);
		expect(await library.rename(a.text.id, "  Renamed   title ")).toBe(true);
		expect((await library.get(a.text.id))?.title).toBe("Renamed title");
		expect(await library.rename(a.text.id, "   ")).toBe(false);
		expect(await library.rename("missing", "x")).toBe(false);
		expect(await library.remove(b.text.id)).toBe(true);
		expect(await library.remove(b.text.id)).toBe(false);
		expect(await library.get(b.text.id)).toBeNull();
		expect((await library.list()).length).toBe(1);
	});

	test(`${name}: update changes the content and size, keeps the rest, and refuses what would clash`, async () => {
		const library = await make();
		const a = await library.add({ content: "桜が咲いた", source: "paste", title: "Spring" });
		const b = await library.add({ content: "犬が走る", source: "file" });
		if (!a.ok || !b.ok) throw new Error("not added");
		await library.markPracticed(a.text.id, 99);
		const done = await library.update(a.text.id, {
			content: "桜が咲いた。\r\n春がきた。  \r\n",
		});
		if (!done.ok) throw new Error("not updated");
		expect(done.text).toMatchObject({ title: "Spring", source: "paste", lastPracticedAt: 99 });
		expect(done.text.graphemes).toBe(12);
		const saved = await library.get(a.text.id);
		expect(saved?.content).toBe("桜が咲いた。\n春がきた。");
		expect(saved?.bytes).toBe(new TextEncoder().encode("桜が咲いた。\n春がきた。").length);
		expect(saved?.createdAt).toBe(a.text.createdAt);
		expect(await library.usage()).toEqual({
			count: 2,
			bytes: (saved?.bytes ?? 0) + b.text.bytes,
		});
		// A title alone leaves the content; a blank title is ignored.
		expect(await library.update(a.text.id, { title: "  New   name " })).toMatchObject({
			ok: true,
			text: { title: "New name", graphemes: 12 },
		});
		expect((await library.update(a.text.id, { title: "   " })).ok).toBe(true);
		expect((await library.get(a.text.id))?.title).toBe("New name");
		expect((await library.get(a.text.id))?.content).toBe("桜が咲いた。\n春がきた。");
		// Refusals change nothing.
		expect(await library.update(a.text.id, { content: "犬が走る" })).toEqual({
			ok: false,
			reason: "duplicate",
		});
		expect(await library.update(a.text.id, { content: "  \n " })).toEqual({
			ok: false,
			reason: "blank",
		});
		expect(await library.update(a.text.id, { content: "あ".repeat(MAX_FILE_BYTES) })).toEqual({
			ok: false,
			reason: "too-large",
		});
		expect(await library.update("missing", { title: "x" })).toEqual({
			ok: false,
			reason: "not-found",
		});
		expect((await library.get(a.text.id))?.content).toBe("桜が咲いた。\n春がきた。");
		// Saving the same content again is not a clash with itself.
		expect((await library.update(a.text.id, { content: "桜が咲いた。\n春がきた。" })).ok).toBe(
			true,
		);
	});

	test(`${name}: practising notes the date, usage counts bytes, removeAll empties`, async () => {
		const library = await make();
		const a = await library.add({ content: "abc", source: "paste" });
		const b = await library.add({ content: "日本", source: "paste" });
		if (!a.ok || !b.ok) throw new Error("not added");
		await library.markPracticed(a.text.id, T0 + 500);
		expect((await library.get(a.text.id))?.lastPracticedAt).toBe(T0 + 500);
		expect(await library.usage()).toEqual({ count: 2, bytes: 3 + 6 });
		expect(await library.removeAll()).toBe(2);
		expect(await library.usage()).toEqual({ count: 0, bytes: 0 });
	});
}

test("titles: file name without extension, first non-empty line, cut with an ellipsis, never empty", () => {
	expect(deriveTitle("body", "chapter 1.txt")).toBe("chapter 1");
	expect(deriveTitle("\n\n  First line  \nsecond")).toBe("First line");
	expect(deriveTitle("x".repeat(100))).toBe(`${"x".repeat(TITLE_MAX - 1)}…`);
	expect(deriveTitle("", undefined, "   ")).toBe("Untitled");
	expect(deriveTitle("body", undefined, "Mine")).toBe("Mine");
});

test("prepareText cleans, measures and rejects before storage is touched", () => {
	expect(prepareText({ content: "  ", source: "paste" })).toEqual({ ok: false, reason: "blank" });
	expect(prepareText({ content: "a\r\nb", source: "paste" })).toMatchObject({
		ok: true,
		content: "a\nb",
		bytes: 3,
		graphemes: 3,
	});
});

test("the SQL library keeps texts when the history is deleted, and its runs keep their numbers when a text is deleted", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	const added = await store.texts.add({ content: "abc", source: "paste" });
	if (!added.ok) throw new Error("not added");
	const log = createChallengeLog(db);
	await store.challenges.record({ textId: added.text.id, at: T0, metrics: sampleMetrics() });
	expect((await store.counts()).challenges).toBe(1);
	// Delete all learning data: the typing runs go, the text stays.
	await store.deleteAll();
	expect((await store.counts()).challenges).toBe(0);
	expect((await store.texts.usage()).count).toBe(1);
	// Deleting a text unlinks, not deletes, its runs.
	await log.record({ textId: added.text.id, at: T0, metrics: sampleMetrics() });
	await store.texts.remove(added.text.id);
	const [run] = await log.list();
	expect(run.textId).toBeNull();
	expect(run.characters).toBe(10);
});

test("runs are counted per text, and a deleted text's runs are no longer counted under it", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	const one = await store.texts.add({ content: "one", source: "paste" });
	const two = await store.texts.add({ content: "two", source: "paste" });
	const never = await store.texts.add({ content: "never practised", source: "paste" });
	if (!one.ok || !two.ok || !never.ok) throw new Error("not added");
	for (const id of [one.text.id, one.text.id, two.text.id])
		await store.challenges.record({ textId: id, at: T0, metrics: sampleMetrics() });
	await store.challenges.record({ textId: null, at: T0, metrics: sampleMetrics() });
	expect(await store.challenges.countsByText()).toEqual({ [one.text.id]: 2, [two.text.id]: 1 });
	await store.texts.remove(one.text.id);
	expect(await store.challenges.countsByText()).toEqual({ [two.text.id]: 1 });
	expect(await store.challenges.count()).toBe(4);
});

for (const [name, make] of [
	["SQLite", sqlLibrary],
	["memory", memoryLibrary],
] as const) {
	test(`${name}: removeMany removes the texts it is given, once each, and counts only those that existed`, async () => {
		const library = await make();
		expect(await library.removeMany([])).toBe(0);
		const added = await Promise.all(
			["one", "two", "three", "four"].map((content) =>
				library.add({ content, source: "paste" }),
			),
		);
		const [one, two, three, four] = added.map((result) => {
			if (!result.ok) throw new Error("not added");
			return result.text.id;
		});
		expect(await library.removeMany([one, one, "ghost", three])).toBe(2);
		expect((await library.list()).map((text) => text.id).sort()).toEqual([two, four].sort());
		expect(await library.get(one)).toBeNull();
		expect(await library.removeMany([one])).toBe(0);
		expect((await library.usage()).count).toBe(2);
	});
}

test("SQLite: removeMany is one transaction, handles several statements' worth of ids, and unlinks typing runs", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	const ids: string[] = [];
	for (let index = 0; index < 250; index++) {
		const added = await store.texts.add({ content: `text ${index}`, source: "paste" });
		if (!added.ok) throw new Error("not added");
		ids.push(added.text.id);
	}
	await store.challenges.record({ textId: ids[0], at: T0, metrics: sampleMetrics() });

	// 250 ids are three DELETE statements; the second one fails, and nothing is removed.
	const flaky = createSqlTextLibrary(failingDelete(db, 2));
	await expect(flaky.removeMany(ids)).rejects.toThrow("disk full");
	expect((await store.texts.usage()).count).toBe(250);
	expect((await store.challenges.list())[0].textId).toBe(ids[0]);

	// Without the failure all go, and the run stays without a text.
	expect(await store.texts.removeMany(ids)).toBe(250);
	expect((await store.texts.usage()).count).toBe(0);
	const [run] = await store.challenges.list();
	expect(run.textId).toBeNull();
	expect(run.characters).toBe(10);
});

test("the export reads every text in one query, and the records are exactly what list and get give", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	// One fixed time, so the order of texts made at the same moment is decided by the database.
	const store = createLearningStore(db, { now: () => T0 });
	for (const [content, fileName] of [
		["日本語の文章", "a.txt"],
		["二つ目\n\nの文章", undefined],
		["third 🎌", "c.md"],
		["四", undefined],
	] as const) {
		await store.texts.add({ content, source: fileName ? "file" : "paste", fileName });
	}
	const before: unknown[] = [];
	for (const summary of await store.texts.list()) before.push(await store.texts.get(summary.id));

	let textQueries = 0;
	const counting = {
		...db,
		select: async (sql: string, params?: readonly (string | number | null)[]) => {
			if (/FROM texts/.test(sql)) textQueries++;
			return db.select(sql, params);
		},
	} as typeof db;
	const data = await createLearningStore(counting, { now: () => T0 }).exportAll();
	expect(textQueries).toBe(1);
	expect(data.texts).toHaveLength(4);
	expect(JSON.stringify(data.texts)).toBe(JSON.stringify(before));
});

test("a damaged texts table is still reported as unreadable, and the rest of the export goes on", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	await store.texts.add({ content: "abc", source: "paste" });
	const broken = {
		...db,
		select: async (sql: string, params?: readonly (string | number | null)[]) => {
			if (/FROM texts/.test(sql)) throw new Error("database disk image is malformed");
			return db.select(sql, params);
		},
	} as typeof db;
	const { data, unreadable } = await createLearningStore(broken, {
		now: () => T0,
	}).exportReadable();
	expect(unreadable).toEqual(["texts"]);
	expect(data.texts).toEqual([]);
	expect(data.schemaVersion).toBe(4);
});

function sampleMetrics() {
	return {
		characters: 10,
		typed: 10,
		correct: 9,
		incorrect: 1,
		corrected: 0,
		firstTryCorrect: 9,
		firstTryWrong: 1,
		deleted: 0,
		activeMs: 20_000,
		idleMs: 0,
		idleGaps: 0,
		cpm: 27,
		wpm5: null,
		accuracy: 0.9,
		completed: false,
		errorGraphemes: [{ grapheme: "か", count: 1 }],
	};
}

test("the export lists the texts with their content and the typing runs", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	await store.texts.add({ content: "日本語の文章", source: "file", fileName: "a.txt" });
	await store.challenges.record({ textId: null, at: T0, metrics: sampleMetrics() });
	const data = await store.exportAll();
	expect(data.texts.map((t) => [t.title, t.content])).toEqual([["a", "日本語の文章"]]);
	expect(data.textChallenges).toHaveLength(1);
	expect(data.textChallenges[0]).toMatchObject({
		cpm: 27,
		accuracy: 0.9,
		completed: false,
		errorGraphemes: [{ grapheme: "か", count: 1 }],
	});
	expect(data.schemaVersion).toBe(4);
});

test("version 1 databases upgrade to version 2 keeping their history", async () => {
	const db = openTestDriver();
	await migrate(
		db,
		migrations.filter((m) => m.version === 1),
	);
	await db.execute(
		"INSERT INTO sessions (id, kind, started_at, active_ms, scripts, kana_mode, format, jlpt_level, jlpt_scope, language, platform, updated_at) VALUES ('s','practice',1,0,'hiragana','mixed','type',5,'through','en','desktop',1)",
	);
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(1);
	await migrate(db, migrations);
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(4);
	expect((await db.select("SELECT COUNT(*) AS n FROM sessions"))[0].n).toBe(1);
	expect((await db.select("SELECT COUNT(*) AS n FROM texts"))[0].n).toBe(0);
});
