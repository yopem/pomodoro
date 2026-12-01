use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, DatabaseConnection, EntityTrait, QueryFilter,
    QuerySelect, Set, sea_query::Expr,
};

use crate::DbError;

const DATABASE_NOW_MS: &str = "CAST(EXTRACT(EPOCH FROM clock_timestamp()) * 1000 AS BIGINT)";
const REFRESH_LEASE_MS: i64 = 35_000;

mod session {
    use sea_orm::entity::prelude::*;
    use std::fmt;

    #[derive(Clone, PartialEq, DeriveEntityModel)]
    #[sea_orm(table_name = "auth_sessions")]
    pub struct Model {
        #[sea_orm(primary_key, auto_increment = false)]
        pub id_hash: String,
        pub user_id: String,
        pub sealed_tokens: String,
        pub expires_at_ms: i64,
        pub refresh_until_ms: Option<i64>,
    }

    impl fmt::Debug for Model {
        fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
            formatter.write_str("SessionModel([REDACTED])")
        }
    }

    #[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
    pub enum Relation {}

    impl ActiveModelBehavior for ActiveModel {}
}

#[derive(PartialEq, Eq)]
pub struct SessionRecord {
    pub id_hash: String,
    pub user_id: String,
    pub sealed_tokens: String,
    pub expires_at_ms: i64,
    pub refresh_until_ms: Option<i64>,
}

impl From<session::Model> for SessionRecord {
    fn from(model: session::Model) -> Self {
        Self {
            id_hash: model.id_hash,
            user_id: model.user_id,
            sealed_tokens: model.sealed_tokens,
            expires_at_ms: model.expires_at_ms,
            refresh_until_ms: model.refresh_until_ms,
        }
    }
}

fn valid_hash(value: &str) -> bool {
    !value.trim().is_empty() && value.len() <= 512 && !value.contains('\0')
}

fn valid_tokens(value: &str) -> bool {
    !value.trim().is_empty() && value.len() <= 65_536 && !value.contains('\0')
}

fn same_session(record: &SessionRecord) -> Condition {
    let lease = match record.refresh_until_ms {
        Some(until_ms) => session::Column::RefreshUntilMs.eq(until_ms),
        None => session::Column::RefreshUntilMs.is_null(),
    };
    Condition::all()
        .add(session::Column::IdHash.eq(&record.id_hash))
        .add(session::Column::UserId.eq(&record.user_id))
        .add(session::Column::SealedTokens.eq(&record.sealed_tokens))
        .add(session::Column::ExpiresAtMs.eq(record.expires_at_ms))
        .add(lease)
}

#[tracing::instrument(skip_all, fields(operation = "session.create"))]
pub async fn create(
    db: &DatabaseConnection,
    record: SessionRecord,
    now_ms: i64,
) -> Result<(), DbError> {
    if now_ms < 0
        || !valid_hash(&record.id_hash)
        || !valid_tokens(&record.sealed_tokens)
        || record.expires_at_ms <= now_ms
    {
        return Err(DbError::InvalidData);
    }
    session::Entity::delete_many()
        .filter(session::Column::ExpiresAtMs.lte(now_ms))
        .exec(db)
        .await?;
    session::ActiveModel {
        id_hash: Set(record.id_hash),
        user_id: Set(record.user_id),
        sealed_tokens: Set(record.sealed_tokens),
        expires_at_ms: Set(record.expires_at_ms),
        refresh_until_ms: Set(None),
    }
    .insert(db)
    .await?;
    Ok(())
}

#[tracing::instrument(skip_all, fields(operation = "session.find"))]
pub async fn find(
    db: &DatabaseConnection,
    id_hash: &str,
) -> Result<Option<SessionRecord>, DbError> {
    if !valid_hash(id_hash) {
        return Err(DbError::InvalidData);
    }
    Ok(session::Entity::find_by_id(id_hash.to_owned())
        .one(db)
        .await?
        .map(SessionRecord::from))
}

#[tracing::instrument(skip_all, fields(operation = "session.find_logout_account"))]
pub async fn find_logout_account(
    db: &DatabaseConnection,
    id_hash: &str,
) -> Result<Option<String>, DbError> {
    if !valid_hash(id_hash) {
        return Err(DbError::InvalidData);
    }
    Ok(session::Entity::find_by_id(id_hash.to_owned())
        .select_only()
        .column(session::Column::UserId)
        .filter(Expr::col(session::Column::ExpiresAtMs).gt(Expr::cust(DATABASE_NOW_MS)))
        .into_tuple::<String>()
        .one(db)
        .await?)
}

#[tracing::instrument(skip_all, fields(operation = "session.claim_refresh"))]
pub async fn claim_refresh(
    db: &DatabaseConnection,
    record: &SessionRecord,
) -> Result<Option<SessionRecord>, DbError> {
    let rows = session::Entity::update_many()
        .col_expr(
            session::Column::RefreshUntilMs,
            Expr::cust(format!("{DATABASE_NOW_MS} + {REFRESH_LEASE_MS}")),
        )
        .filter(same_session(record))
        .filter(Expr::col(session::Column::ExpiresAtMs).gt(Expr::cust(DATABASE_NOW_MS)))
        .filter(
            Condition::any()
                .add(session::Column::RefreshUntilMs.is_null())
                .add(Expr::col(session::Column::RefreshUntilMs).lte(Expr::cust(DATABASE_NOW_MS))),
        )
        .exec_with_returning(db)
        .await?;
    Ok(rows.into_iter().next().map(SessionRecord::from))
}

#[tracing::instrument(skip_all, fields(operation = "session.finish_refresh"))]
pub async fn finish_refresh(
    db: &DatabaseConnection,
    claim: &SessionRecord,
    sealed_tokens: Option<String>,
) -> Result<bool, DbError> {
    if claim.refresh_until_ms.is_none()
        || sealed_tokens
            .as_deref()
            .is_some_and(|tokens| !valid_tokens(tokens))
    {
        return Err(DbError::InvalidData);
    }
    let mut update = session::Entity::update_many()
        .col_expr(session::Column::RefreshUntilMs, Expr::value(None::<i64>))
        .filter(same_session(claim))
        .filter(Expr::col(session::Column::ExpiresAtMs).gt(Expr::cust(DATABASE_NOW_MS)))
        .filter(Expr::col(session::Column::RefreshUntilMs).gt(Expr::cust(DATABASE_NOW_MS)));
    if let Some(sealed_tokens) = sealed_tokens {
        update = update.col_expr(session::Column::SealedTokens, Expr::value(sealed_tokens));
    }
    Ok(update.exec(db).await?.rows_affected == 1)
}

#[tracing::instrument(skip_all, fields(operation = "session.delete_current"))]
pub async fn delete_current(
    db: &DatabaseConnection,
    record: &SessionRecord,
) -> Result<bool, DbError> {
    Ok(session::Entity::delete_many()
        .filter(same_session(record))
        .exec(db)
        .await?
        .rows_affected
        == 1)
}

#[tracing::instrument(skip_all, fields(operation = "session.delete_for_logout"))]
pub async fn delete_for_logout(
    db: &DatabaseConnection,
    id_hash: &str,
    user_id: &str,
) -> Result<bool, DbError> {
    if !valid_hash(id_hash) {
        return Err(DbError::InvalidData);
    }
    Ok(session::Entity::delete_by_id(id_hash.to_owned())
        .filter(session::Column::UserId.eq(user_id))
        .filter(Expr::col(session::Column::ExpiresAtMs).gt(Expr::cust(DATABASE_NOW_MS)))
        .exec(db)
        .await?
        .rows_affected
        == 1)
}
