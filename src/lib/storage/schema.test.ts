import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { migrations } from "./schema";

/**
 * sha256 of each SHIPPED step's statements. Never change a value here: a step that has shipped has
 * already run on people's databases and is skipped for them, so editing it would give new installs a
 * different schema from upgraded ones. Add the next step instead. When a new step ships in a
 * release, add its hash here in the release commit.
 */
const SHIPPED: Record<number, string> = {
	1: "d16aa6d26fc558a2d90c78ad73e73380157b684ffc514c71badf8633450cf25b",
	2: "34688711277d7eff92e20a990fa2acef07a68999323537c182f7148e5b052d51",
	3: "befc465f95764dcdfd2756d71011fe19d1e0e77ef781080ac7192bccdb390a2e",
	4: "5081c8a94beab64a3aed55b6a74330d2cc92335fb6fce495bcbf148fb485e113",
};

// No whitespace is normalised on purpose: any change to a shipped step is the thing to catch.
const digest = (statements: readonly string[]) =>
	createHash("sha256").update(JSON.stringify(statements)).digest("hex");

test("shipped migration steps are never edited", () => {
	for (const [version, hash] of Object.entries(SHIPPED)) {
		const step = migrations.find((m) => m.version === Number(version));
		expect(step, `migration ${version} was removed`).toBeDefined();
		expect(
			digest(step?.statements ?? []),
			`migration ${version} was edited; add a new step instead`,
		).toBe(hash);
	}
});

test("versions are 1..n with no gaps or duplicates", () => {
	expect(migrations.map((m) => m.version)).toEqual(migrations.map((_, i) => i + 1));
});
