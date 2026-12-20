/**
 * A small SQL interface the learning store is written against. The app implements it over
 * tauri-plugin-sql (desktop and Android); tests implement it over bun:sqlite. Everything here
 * is platform neutral and holds no SQL of its own.
 */
export type SqlValue = string | number | null;
/**
 * One row of a query result, by column name. Values are whatever the backend returns, so callers
 * convert them (`Number`, `String`).
 */
export type SqlRow = Record<string, unknown>;
/** What `execute` returns: how many rows the statement changed. */
export type ExecResult = { rowsAffected: number };

/** Ids per statement when a list goes into `IN (...)`: far below SQLite's limit on parameters. */
export const IN_CHUNK = 100;

/** The ids cut into runs of at most `IN_CHUNK`. */
export function inChunks<T>(ids: readonly T[]): T[][] {
	const chunks: T[][] = [];
	for (let start = 0; start < ids.length; start += IN_CHUNK) {
		chunks.push(ids.slice(start, start + IN_CHUNK));
	}
	return chunks;
}

/** `?,?,?` for `count` values. */
export function inList(count: number): string {
	return Array.from({ length: count }, () => "?").join(",");
}

/** What a backend has to provide: single statements, one at a time. */
export interface RawSql {
	execute(sql: string, params: readonly SqlValue[]): Promise<ExecResult>;
	select(sql: string, params: readonly SqlValue[]): Promise<SqlRow[]>;
	close(): Promise<void>;
}

/**
 * The SQL connection the storage code is written against. The app implements it over
 * tauri-plugin-sql and the tests over bun:sqlite.
 */
export interface SqlDriver {
	execute(sql: string, params?: readonly SqlValue[]): Promise<ExecResult>;
	select<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
	/**
	 * Runs `work` in one transaction: it commits if `work` resolves and rolls back, rethrowing, if
	 * it throws. Other calls on this driver wait until it has finished, so nothing else can slip
	 * into the transaction.
	 */
	transaction<T>(work: (tx: SqlTransaction) => Promise<T>): Promise<T>;
	close(): Promise<void>;
}

/** The driver as seen inside a transaction: the same calls, without the queue. */
export type SqlTransaction = Pick<SqlDriver, "execute" | "select">;

/**
 * Wraps a backend so every call runs strictly one after another. BEGIN, each statement and COMMIT
 * are separate calls, so a transaction is only correct if they all run on the same SQLite
 * connection. On desktop and Android that holds because the database is opened by the
 * `open_learning_db` command (src-tauri/src/database/mod.rs) with a pool of exactly one connection
 * that never expires; tauri-plugin-sql's own default pool does not promise it. This queue is the
 * only way to reach the database, so calls never overlap either.
 */
export function createDriver(raw: RawSql): SqlDriver {
	let tail: Promise<unknown> = Promise.resolve();
	const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
		const result = tail.then(task, task);
		tail = result.catch(() => undefined);
		return result;
	};
	const direct: SqlTransaction = {
		execute: (sql, params = []) => raw.execute(sql, params),
		select: <T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) =>
			raw.select(sql, params) as Promise<T[]>,
	};
	return {
		execute: (sql, params = []) => enqueue(() => raw.execute(sql, params)),
		select: <T extends SqlRow>(sql: string, params: readonly SqlValue[] = []) =>
			enqueue(() => raw.select(sql, params) as Promise<T[]>),
		transaction: <T>(work: (tx: SqlTransaction) => Promise<T>) =>
			enqueue(async () => {
				await raw.execute("BEGIN IMMEDIATE", []);
				try {
					const value = await work(direct);
					await raw.execute("COMMIT", []);
					return value;
				} catch (error) {
					try {
						await raw.execute("ROLLBACK", []);
					} catch {
						/* The original error is the one worth reporting. */
					}
					throw error;
				}
			}),
		close: () => enqueue(() => raw.close()),
	};
}
