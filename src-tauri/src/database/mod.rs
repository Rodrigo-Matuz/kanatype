//! The learning database (src/lib/storage), opened on a single SQLite connection.
//!
//! The webview runs `BEGIN IMMEDIATE`, each statement and `COMMIT` as separate calls to
//! `tauri-plugin-sql` (see `createDriver` in src/lib/storage/sql.ts). That is only correct if every
//! call runs on the same connection. The plugin's own `load` command builds a default sqlx pool
//! (up to 10 connections, closed after 30 minutes), which does not promise that. So the app builds
//! the pool itself, with one connection that never expires, and registers it in the plugin's
//! `DbInstances` under the key the webview uses. The webview then talks to it with the plugin's
//! `execute`, `select` and `close`, and never calls the plugin's `load`.

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::SqlitePool;
use std::path::Path;
use std::str::FromStr;
use tauri::Manager;
use tauri_plugin_sql::{DbInstances, DbPool};

/// The key the webview passes to the SQL plugin. It is the connection string the plugin used to be
/// loaded with, so it must match `DATABASE_FILE` in src/lib/storage/tauriSql.ts.
pub const LEARNING_DB: &str = "sqlite:kanatype.db";

/// The file name inside the app's config folder. Existing installs already have it there.
const DATABASE_FILE: &str = "kanatype.db";

/// Opens the database file with ONE connection that never expires. The URL has the same shape the
/// plugin builds (`sqlite:<full path>`), so it is the same file with the same default settings
/// (foreign keys on). The file is created when it is missing, as the plugin does.
async fn open_pool(path: &Path) -> Result<SqlitePool, String> {
    let path = path
        .to_str()
        .ok_or("The data folder path is not valid UTF-8")?;
    let options = SqliteConnectOptions::from_str(&format!("sqlite:{path}"))
        .map_err(|e| e.to_string())?
        .create_if_missing(true);
    SqlitePoolOptions::new()
        .max_connections(1)
        .max_lifetime(None)
        .idle_timeout(None)
        .connect_with(options)
        .await
        .map_err(|e| e.to_string())
}

/// Opens the learning database and registers it with the SQL plugin. Safe to call again (after
/// `close`, or to reset the database): the previous pool is replaced and closed.
#[tauri::command]
pub async fn open_learning_db(app: tauri::AppHandle) -> Result<String, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let pool = open_pool(&dir.join(DATABASE_FILE)).await?;
    let instances = app.state::<DbInstances>();
    let old = instances
        .0
        .write()
        .await
        .insert(LEARNING_DB.to_string(), DbPool::Sqlite(pool));
    if let Some(DbPool::Sqlite(old)) = old {
        old.close().await;
    }
    Ok(LEARNING_DB.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// A database file in the scratch folder, removed (with its WAL files) when dropped.
    struct TempDb(PathBuf);

    impl TempDb {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!(
                "kanatype-learning-db-{}-{name}.db",
                std::process::id()
            ));
            TempDb(path)
        }
    }

    impl Drop for TempDb {
        fn drop(&mut self) {
            for suffix in ["", "-wal", "-shm"] {
                let _ = std::fs::remove_file(format!("{}{suffix}", self.0.display()));
            }
        }
    }

    /// Every statement is its own call with no pause between them, the way the webview sends them.
    /// If a call ever ran on another connection, its COMMIT would fail ("cannot commit - no
    /// transaction is active") or the pool would grow past one connection.
    #[test]
    fn transactions_sent_as_separate_calls_stay_on_one_connection() {
        let db = TempDb::new("transactions");
        tauri::async_runtime::block_on(async {
            let pool = open_pool(&db.0).await.expect("the pool opens");
            sqlx::query("CREATE TABLE attempts (id INTEGER PRIMARY KEY, answer TEXT NOT NULL)")
                .execute(&pool)
                .await
                .expect("the table is created");
            for i in 0..500 {
                sqlx::query("BEGIN IMMEDIATE")
                    .execute(&pool)
                    .await
                    .unwrap_or_else(|e| panic!("BEGIN {i}: {e}"));
                sqlx::query("INSERT INTO attempts (answer) VALUES ('a')")
                    .execute(&pool)
                    .await
                    .unwrap_or_else(|e| panic!("INSERT {i}: {e}"));
                sqlx::query("COMMIT")
                    .execute(&pool)
                    .await
                    .unwrap_or_else(|e| panic!("COMMIT {i}: {e}"));
            }
            let rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM attempts")
                .fetch_one(&pool)
                .await
                .expect("the rows are counted");
            assert_eq!(rows, 500);
            assert_eq!(pool.size(), 1, "the pool opened more than one connection");
            pool.close().await;
        });
    }

    /// A temporary table belongs to one connection, so seeing it from the next call proves both
    /// calls ran on the same connection.
    #[test]
    fn a_temp_table_is_visible_to_the_next_call() {
        let db = TempDb::new("temp-table");
        tauri::async_runtime::block_on(async {
            let pool = open_pool(&db.0).await.expect("the pool opens");
            sqlx::query("CREATE TEMP TABLE scratch (x INTEGER)")
                .execute(&pool)
                .await
                .expect("the temp table is created");
            sqlx::query("INSERT INTO scratch (x) VALUES (1)")
                .execute(&pool)
                .await
                .expect("the temp table is on the same connection");
            pool.close().await;
        });
    }

    /// Foreign keys are on by default for the plugin's pools, and the schema relies on it.
    #[test]
    fn foreign_keys_are_on() {
        let db = TempDb::new("foreign-keys");
        tauri::async_runtime::block_on(async {
            let pool = open_pool(&db.0).await.expect("the pool opens");
            let on: i64 = sqlx::query_scalar("PRAGMA foreign_keys")
                .fetch_one(&pool)
                .await
                .expect("the pragma is read");
            assert_eq!(on, 1);
            pool.close().await;
        });
    }
}
