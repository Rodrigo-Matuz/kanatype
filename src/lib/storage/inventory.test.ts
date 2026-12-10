import { expect, test } from "bun:test";
import { migrations, TABLES } from "./schema";

/** The privacy inventory lists every SQLite table and every column the app creates. */
test("every table and column in the schema is listed in docs/PRIVACY_INVENTORY.md", async () => {
	const inventory = await Bun.file("docs/PRIVACY_INVENTORY.md").text();
	const rows = new Map<string, string>();
	for (const line of inventory.split("\n")) {
		const table = /^\| `([a-z_]+)` \|/.exec(line)?.[1];
		if (table) rows.set(table, line);
	}
	const created = new Map<string, string[]>();
	for (const migration of migrations) {
		for (const statement of migration.statements) {
			const match = /CREATE TABLE (\w+) \(([\s\S]*)\)\s*$/.exec(statement);
			if (!match) continue;
			const columns = match[2]
				.split("\n")
				.map((line) => /^\s*([a-z_]+) (?:TEXT|INTEGER|REAL)/.exec(line)?.[1])
				.filter((name): name is string => Boolean(name));
			created.set(match[1], columns);
		}
	}
	// The list the app deletes from stays in step with the schema.
	expect([...created.keys()].sort()).toEqual([...TABLES].sort());
	for (const [table, columns] of created) {
		const row = rows.get(table);
		expect(row, `Missing inventory row for table ${table}`).toBeDefined();
		expect(columns.length).toBeGreaterThan(1);
		for (const column of columns) {
			expect(
				row?.includes(`\`${column}\``),
				`${table}.${column} is not in the inventory`,
			).toBe(true);
		}
		// And nothing is listed that the schema does not have.
		const listed = [...(row?.split("|")[2] ?? "").matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
		expect(listed.sort()).toEqual([...columns].sort());
	}
});
