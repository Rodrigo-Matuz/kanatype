/**
 * A small SQL interface the learning store is written against. The app implements it over
 * tauri-plugin-sql (desktop and Android); tests implement it over bun:sqlite. Everything here
 * is platform neutral and holds no SQL of its own.
 */
export type SqlValue = string | number | null;
export type SqlRow = Record<string, unknown>;
export type ExecResult = { rowsAffected: number };

/** What a backend has to provide: single statements, one at a time. */
export interface RawSql {
	execute(sql: string, params: readonly SqlValue[]): Promise<ExecResult>;
	select(sql: string, params: readonly SqlValue[]): Promise<SqlRow[]>;
	close(): Promise<void>;
}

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
 * Wraps a backend so every call runs strictly one after another. The tauri plugin keeps a pool of
 * connections and does not promise that two calls use the same one; strictly sequential calls
 * reuse the single idle connection, which is what makes BEGIN ... COMMIT across calls safe. This
 * queue is the only way to reach the database, so that stays true.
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
