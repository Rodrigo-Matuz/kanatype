import { afterEach, expect, test } from "bun:test";
import { copyText } from "./clipboard";

const scope = globalThis as unknown as Record<string, unknown>;
const saved = { navigator: scope.navigator, document: scope.document };

afterEach(() => {
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete scope[key];
		else scope[key] = value;
	}
});

test("uses the async Clipboard API when available", async () => {
	const written: string[] = [];
	scope.navigator = { clipboard: { writeText: async (text: string) => written.push(text) } };
	expect(await copyText("あ")).toBe(true);
	expect(written).toEqual(["あ"]);
});

test("falls back to execCommand when the Clipboard API is missing or refused", async () => {
	const commands: string[] = [];
	const area = { value: "", style: {}, setAttribute() {}, select() {}, remove() {} };
	scope.navigator = {
		clipboard: {
			writeText: async () => {
				throw new Error("NotAllowedError");
			},
		},
	};
	scope.document = {
		body: { append() {} },
		createElement: () => area,
		execCommand: (command: string) => commands.push(command) > 0,
	};
	expect(await copyText("漢")).toBe(true);
	expect(area.value).toBe("漢");
	expect(commands).toEqual(["copy"]);
});

test("reports failure when no copy mechanism exists", async () => {
	scope.navigator = {};
	scope.document = undefined;
	expect(await copyText("ア")).toBe(false);
});
