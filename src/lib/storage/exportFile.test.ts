import { expect, test } from "bun:test";
import { exportFileName, saveExport, serializeExport } from "./exportFile";
import type { LearningExport } from "./learningStore";

const data: LearningExport = {
	app: "KanaType",
	kind: "learning-data",
	schemaVersion: 1,
	exportedAt: new Date(2026, 0, 5, 9).getTime(),
	meta: {},
	sessions: [],
	attempts: [],
	dailyTotals: [],
	baselines: [],
	textChallenges: [],
	cardReviews: [],
	texts: [],
	cards: [],
};

test("the file name uses the local date", () => {
	expect(exportFileName(data.exportedAt)).toBe("kanatype-history-2026-01-05.json");
});

test("the file is versioned JSON that parses back to the same data", () => {
	const text = serializeExport(data);
	expect(text.endsWith("\n")).toBe(true);
	expect(JSON.parse(text)).toEqual(data);
	expect(JSON.parse(text).schemaVersion).toBe(1);
});

test("saving writes to the chosen path, and cancelling writes nothing", async () => {
	const written: [string, string][] = [];
	const files = {
		writeTextFile: async (path: string, text: string) => void written.push([path, text]),
	};
	let asked: unknown;
	const chosen = {
		save: async (options: unknown) => {
			asked = options;
			return "C:/out/history.json";
		},
	};
	expect(await saveExport(data, { dialog: chosen, files })).toBe("saved");
	expect(written).toEqual([["C:/out/history.json", serializeExport(data)]]);
	expect(asked).toMatchObject({
		defaultPath: "kanatype-history-2026-01-05.json",
		filters: [{ extensions: ["json"] }],
	});
	written.length = 0;
	expect(await saveExport(data, { dialog: { save: async () => null }, files })).toBe("cancelled");
	expect(written).toEqual([]);
});

test("a write failure reaches the caller", async () => {
	const files = { writeTextFile: async () => Promise.reject(new Error("denied")) };
	await expect(
		saveExport(data, { dialog: { save: async () => "x.json" }, files }),
	).rejects.toThrow("denied");
});
