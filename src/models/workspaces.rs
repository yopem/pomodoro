use std::collections::HashMap;

use crate::focus::{ValidatedWorkspace, Workspace};
use laravel::db::{self, Connection, Transaction};
use sha2::{Digest, Sha256};

use super::DbError;

const MAX_REVISION: i64 = 9_007_199_254_740_991;
const MAX_SAVE_ENVELOPE_BYTES: usize = 51;
const MAX_BROWSER_TIMER_NUMBER_BYTES: usize = 32;

pub const MAX_WORKSPACE_REQUEST_BYTES: usize = 20_000_000;

pub struct StoredWorkspace {
    pub workspace: ValidatedWorkspace,
    pub revision: i64,
}

fn encode(workspace: &ValidatedWorkspace) -> Result<String, DbError> {
    serde_json::to_string(workspace).map_err(|_| DbError::InvalidData)
}

fn compact_save_size_bound(workspace: &ValidatedWorkspace) -> Result<usize, DbError> {
    let serialized = serde_json::to_vec(workspace).map_err(|_| DbError::InvalidData)?;
    let timer_number = serde_json::to_vec(&workspace.as_workspace().timer.remaining_seconds)
        .map_err(|_| DbError::InvalidData)?;
    let structural_bytes = serialized
        .len()
        .checked_sub(timer_number.len())
        .ok_or(DbError::InvalidData)?;
    Ok(structural_bytes.saturating_add(MAX_SAVE_ENVELOPE_BYTES + MAX_BROWSER_TIMER_NUMBER_BYTES))
}

fn decode(value: &str) -> Result<ValidatedWorkspace, DbError> {
    let workspace: Workspace = serde_json::from_str(value).map_err(|_| DbError::Database)?;
    ValidatedWorkspace::try_from(workspace).map_err(|_| DbError::Database)
}

async fn lock_workspace(
    tx: &mut Transaction<'_>,
    user_id: &str,
) -> Result<StoredWorkspace, DbError> {
    let default =
        ValidatedWorkspace::try_from(Workspace::default()).map_err(|_| DbError::InvalidData)?;
    let workspace = encode(&default)?;
    db::query!(
        tx,
        "INSERT INTO focus_workspaces (user_id, revision, workspace) VALUES ({user_id}, 0, {workspace}::text::jsonb) ON CONFLICT (user_id) DO NOTHING"
    )
    .insert()
    .await?;
    let row = db::query!(
        tx,
        "SELECT revision, workspace::text AS workspace FROM focus_workspaces WHERE user_id = {user_id} FOR UPDATE"
    )
    .select_one()
    .await?
    .ok_or(DbError::NotFound)?;
    let revision: i64 = row.try_get("revision")?;
    if !(0..=MAX_REVISION).contains(&revision) {
        return Err(DbError::Database);
    }
    let workspace: String = row.try_get("workspace")?;
    Ok(StoredWorkspace {
        workspace: decode(&workspace)?,
        revision,
    })
}

fn next_revision(current: i64, expected: i64) -> Result<i64, DbError> {
    if !(0..=MAX_REVISION).contains(&expected) {
        return Err(DbError::InvalidData);
    }
    if current != expected {
        return Err(DbError::Conflict);
    }
    if current == MAX_REVISION {
        return Err(DbError::RevisionExhausted);
    }
    Ok(current + 1)
}

async fn write_workspace(
    tx: &mut Transaction<'_>,
    user_id: &str,
    revision: i64,
    workspace: &ValidatedWorkspace,
) -> Result<(), DbError> {
    let workspace = encode(workspace)?;
    let affected = db::query!(
        tx,
        "UPDATE focus_workspaces SET revision = {revision}, workspace = {workspace}::text::jsonb WHERE user_id = {user_id}"
    )
    .update()
    .await?;
    if affected != 1 {
        return Err(DbError::NotFound);
    }
    Ok(())
}

#[tracing::instrument(skip_all, fields(operation = "workspace.load"))]

pub async fn load(db: &Connection, user_id: &str) -> Result<StoredWorkspace, DbError> {
    let mut tx = db.begin().await?;
    let result = lock_workspace(&mut tx, user_id).await?;
    tx.commit().await?;
    Ok(result)
}

#[tracing::instrument(skip_all, fields(operation = "workspace.save"))]

pub async fn save(
    db: &Connection,
    user_id: &str,
    expected_revision: i64,
    workspace: ValidatedWorkspace,
) -> Result<StoredWorkspace, DbError> {
    let mut tx = db.begin().await?;
    let current = lock_workspace(&mut tx, user_id).await?;
    let revision = next_revision(current.revision, expected_revision)?;
    let size_bound = compact_save_size_bound(&workspace)?;
    if size_bound > MAX_WORKSPACE_REQUEST_BYTES
        && size_bound >= compact_save_size_bound(&current.workspace)?
    {
        return Err(DbError::WorkspaceTooLarge);
    }
    write_workspace(&mut tx, user_id, revision, &workspace).await?;
    tx.commit().await?;
    Ok(StoredWorkspace {
        workspace,
        revision,
    })
}

fn merge_items<T: Clone + PartialEq>(
    account: &mut Vec<T>,
    guest: &[T],
    id: impl Fn(&T) -> &str,
) -> Result<(), DbError> {
    let mut existing: HashMap<String, usize> = account
        .iter()
        .enumerate()
        .map(|(index, item)| (id(item).to_owned(), index))
        .collect();
    for item in guest {
        match existing.get(id(item)) {
            Some(&index) if account[index] != *item => return Err(DbError::Conflict),
            Some(_) => {}
            None => {
                existing.insert(id(item).to_owned(), account.len());
                account.push(item.clone());
            }
        }
    }
    Ok(())
}

fn merge(
    account: ValidatedWorkspace,
    guest: &ValidatedWorkspace,
) -> Result<ValidatedWorkspace, DbError> {
    let mut result = account.into_workspace();
    let guest = guest.as_workspace();
    if result == Workspace::default() {
        return ValidatedWorkspace::try_from(guest.clone()).map_err(|_| DbError::InvalidData);
    }
    if guest
        .timer
        .run_id
        .as_ref()
        .is_some_and(|id| result.sessions.iter().any(|session| &session.id == id))
        || result
            .timer
            .run_id
            .as_ref()
            .is_some_and(|id| guest.sessions.iter().any(|session| &session.id == id))
    {
        return Err(DbError::Conflict);
    }
    merge_items(&mut result.projects, &guest.projects, |item| &item.id)?;
    merge_items(&mut result.tasks, &guest.tasks, |item| &item.id)?;
    merge_items(&mut result.templates, &guest.templates, |item| &item.id)?;
    merge_items(&mut result.sessions, &guest.sessions, |item| &item.id)?;
    ValidatedWorkspace::try_from(result).map_err(|_| DbError::Conflict)
}

#[tracing::instrument(skip_all, fields(operation = "workspace.import"))]

pub async fn r#import(
    db: &Connection,
    user_id: &str,
    expected_revision: i64,
    import_id: &str,
    workspace: ValidatedWorkspace,
) -> Result<StoredWorkspace, DbError> {
    let mut tx = db.begin().await?;
    let current = lock_workspace(&mut tx, user_id).await?;
    let digest = format!(
        "{:x}",
        Sha256::digest(serde_json::to_vec(&workspace).map_err(|_| DbError::InvalidData)?)
    );
    let receipt = db::query!(
        tx,
        "SELECT expected_revision, workspace_digest FROM workspace_imports WHERE user_id = {user_id} AND import_id = {import_id}"
    )
    .select_one()
    .await?;
    if let Some(receipt) = receipt {
        let previous_revision: i64 = receipt.try_get("expected_revision")?;
        let previous_digest: String = receipt.try_get("workspace_digest")?;
        if previous_revision != expected_revision || previous_digest != digest {
            return Err(DbError::Conflict);
        }
        tx.commit().await?;
        return Ok(current);
    }
    let revision = next_revision(current.revision, expected_revision)?;
    let merged = merge(current.workspace, &workspace)?;
    if compact_save_size_bound(&merged)? > MAX_WORKSPACE_REQUEST_BYTES {
        return Err(DbError::WorkspaceTooLarge);
    }
    write_workspace(&mut tx, user_id, revision, &merged).await?;
    db::query!(
        tx,
        "INSERT INTO workspace_imports (user_id, import_id, expected_revision, workspace_digest) VALUES ({user_id}, {import_id}, {expected_revision}, {digest})"
    )
    .insert()
    .await?;
    tx.commit().await?;
    Ok(StoredWorkspace {
        workspace: merged,
        revision,
    })
}
