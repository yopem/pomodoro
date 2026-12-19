use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    for sql in [
        "CREATE TABLE users (id TEXT PRIMARY KEY CONSTRAINT users_id_nanoid CHECK (id ~ '^[A-Za-z0-9_-]{21}$'), issuer TEXT NOT NULL, subject TEXT NOT NULL, name TEXT, CONSTRAINT users_identity_unique UNIQUE (issuer, subject))",
        "CREATE TABLE focus_workspaces (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, revision BIGINT NOT NULL CHECK (revision BETWEEN 0 AND 9007199254740991), workspace JSONB NOT NULL)",
        "CREATE TABLE workspace_imports (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, import_id TEXT NOT NULL CONSTRAINT workspace_imports_id_nanoid CHECK (import_id ~ '^[A-Za-z0-9_-]{21}$'), expected_revision BIGINT NOT NULL CHECK (expected_revision BETWEEN 0 AND 9007199254740991), workspace_digest TEXT NOT NULL CHECK (workspace_digest ~ '^[0-9a-f]{64}$'), PRIMARY KEY (user_id, import_id))",
    ] {
        tx.query(sql).statement().await?;
    }
    tx.schema().create("sessions", |table| {
        table.string("id").primary();
        table.string("user_id").nullable().index();
        table.string("ip_address").length(45).nullable();
        table.text("user_agent").nullable();
        table.long_text("payload");
        table.timestamp("last_activity").index();
    }).await
}
