import { expect, test } from "bun:test";
import { Glob } from "bun";

/**
 * The privacy inventory lists every localStorage key the app uses. A key never ends in a hyphen, so
 * a prefix such as the backup file names' `kanatype-backup-` is not mistaken for one.
 */
test("every storage key in the code is listed in docs/PRIVACY_INVENTORY.md", async () => {
	const inventory = await Bun.file("docs/PRIVACY_INVENTORY.md").text();
	const listed = new Set([...inventory.matchAll(/`(kanatype-[a-z0-9-]+)`/g)].map((m) => m[1]));
	const used = new Set<string>();
	for await (const path of new Glob("src/**/*.{ts,tsx}").scan(".")) {
		if (/\.test\.tsx?$/.test(path)) continue;
		const text = await Bun.file(path).text();
		for (const match of text.matchAll(/["'`](kanatype-[a-z0-9-]*[a-z0-9])["'`]/g))
			used.add(match[1]);
	}
	expect(used.size).toBeGreaterThan(5);
	expect([...used].filter((key) => !listed.has(key))).toEqual([]);
	expect([...listed].filter((key) => !used.has(key))).toEqual([]);
});
