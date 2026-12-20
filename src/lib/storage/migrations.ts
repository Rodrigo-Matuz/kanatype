import type { SqlDriver, SqlRow } from "./sql";

/** One step of the schema: plain statements, run together in one transaction. */
export type Migration = { version: number; statements: readonly string[] };

/**
 * Thrown by `migrate` when the database cannot be brought up to date. `kind` "newer" means the
 * file's version is higher than any known migration, and `version` is that file version. `kind`
 * "failed" means a step failed and was rolled back, and `version` is that step's version.
 */
export class MigrationError extends Error {
	constructor(
		message: string,
		readonly kind: "failed" | "newer",
		readonly version: number,
	) {
		super(message);
		this.name = "MigrationError";
	}
}

/** The schema version stored in the database file (0 for a new file). */
export async function schemaVersion(driver: SqlDriver): Promise<number> {
	const rows = await driver.select<SqlRow>("PRAGMA user_version");
	return Number(rows[0]?.user_version ?? 0);
}

/**
 * Brings the database up to the newest migration. Each step and its version bump are one
 * transaction (SQLite schema changes are transactional), so a step that fails leaves the file at
 * the version before it, unchanged. A file from a newer app is left alone: opening it with older
 * code could corrupt what it knows.
 */
export async function migrate(
	driver: SqlDriver,
	migrations: readonly Migration[],
): Promise<{ from: number; to: number }> {
	const ordered = [...migrations].sort((a, b) => a.version - b.version);
	const latest = ordered[ordered.length - 1]?.version ?? 0;
	const from = await schemaVersion(driver);
	if (from > latest) {
		throw new MigrationError(
			`The database is version ${from}, newer than this app knows (${latest})`,
			"newer",
			from,
		);
	}
	let current = from;
	for (const step of ordered) {
		if (step.version <= current) continue;
		try {
			await driver.transaction(async (tx) => {
				for (const statement of step.statements) await tx.execute(statement);
				// PRAGMA takes no bound values; the version is a number we control.
				await tx.execute(`PRAGMA user_version = ${Math.trunc(step.version)}`);
			});
		} catch (error) {
			throw new MigrationError(
				`Migration to version ${step.version} failed: ${error instanceof Error ? error.message : String(error)}`,
				"failed",
				step.version,
			);
		}
		current = step.version;
	}
	return { from, to: current };
}
