import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const tauriSql = read("./tauriSql.ts");
const rust = read("../../../src-tauri/src/learning_db.rs");
const lib = read("../../../src-tauri/src/lib.rs");

// A regression guard: the plugin's own `load` builds a default pool that can use several
// connections, which splits a BEGIN ... COMMIT sent as separate calls (see sql.ts).
test("the learning database is opened by its own command, never by the plugin's load", () => {
	expect(tauriSql).not.toMatch(/\.load\s*\(/);
	expect(tauriSql).toContain('invoke<string>("open_learning_db")');
	expect(tauriSql).toContain("Database.get(");
	expect(lib).toContain("learning_db::open_learning_db");
});

test("the webview and the Rust command agree on the database file and key", () => {
	const file = /DATABASE_FILE = "([^"]+)"/.exec(tauriSql)?.[1];
	expect(file).toBeDefined();
	expect(rust).toContain(`const DATABASE_FILE: &str = "${file}";`);
	expect(rust).toContain(`pub const LEARNING_DB: &str = "sqlite:${file}";`);
});

test("the pool has one connection that never expires", () => {
	expect(rust).toContain(".max_connections(1)");
	expect(rust).toContain(".max_lifetime(None)");
	expect(rust).toContain(".idle_timeout(None)");
});
