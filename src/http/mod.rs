pub mod handlers;
pub mod middleware;
pub mod oidc;

use crate::{
    ApiDoc,
    config::accounts::Accounts,
    contract::{
        ErrorResponse, ImportWorkspaceRequest, SaveWorkspaceRequest, SessionResponse, UserDto,
        WorkspaceResponse,
    },
    focus::ValidatedWorkspace,
    models::{
        DbError,
        workspaces::{self, MAX_WORKSPACE_REQUEST_BYTES, StoredWorkspace},
    },
    services::accounts::{SESSION_USER, SESSION_USER_EMAIL, SESSION_USER_NAME},
};
use laravel::{db, prelude::*};
use serde::{Serialize, de::DeserializeOwned};
use utoipa::{OpenApi, ToSchema};

#[derive(Serialize, ToSchema)]
pub struct HealthResponse {
    pub status: String,
}

fn failure(status: StatusCode, message: &str, request_id: Option<&str>) -> Response {
    (
        status,
        Json(ErrorResponse {
            error: message.to_owned(),
            request_id: request_id.map(str::to_owned),
        }),
    )
        .into_response()
}

fn database_failure(error: DbError, id: Option<&str>) -> Response {
    let (status, message) = match error {
        DbError::Conflict => (
            StatusCode::CONFLICT,
            "Account data changed. Review the server version before retrying.",
        ),
        DbError::InvalidData => (StatusCode::BAD_REQUEST, "The workspace is invalid"),
        DbError::WorkspaceTooLarge => (
            StatusCode::PAYLOAD_TOO_LARGE,
            "Account data exceeds the sync size budget. Reduce the workspace before retrying.",
        ),
        DbError::NotFound => (
            StatusCode::NOT_FOUND,
            "The requested account data was not found",
        ),
        DbError::RevisionExhausted => (
            StatusCode::CONFLICT,
            "The account revision limit was reached",
        ),
        DbError::Database => (
            StatusCode::SERVICE_UNAVAILABLE,
            "Account storage is unavailable. Retry later.",
        ),
    };
    failure(status, message, id)
}

fn workspace_response(stored: StoredWorkspace, user_id: String) -> Response {
    Json(WorkspaceResponse {
        user_id,
        workspace: stored.workspace.into_workspace(),
        revision: stored.revision,
    })
    .into_response()
}

fn current_user(request: &Request) -> Option<String> {
    if !laravel::config().section::<Accounts>().enabled() {
        return None;
    }
    request.session().ok()?.get::<String>(SESSION_USER)
}

struct RequestError(StatusCode, &'static str);

impl RequestError {
    fn response(self, request: &Request) -> Response {
        failure(self.0, self.1, request.id())
    }
}

fn account(request: &Request) -> Result<String, RequestError> {
    let Some(user) = current_user(request) else {
        return Err(RequestError(
            StatusCode::UNAUTHORIZED,
            "Sign in to use account data",
        ));
    };
    let mut headers = request.headers().get_all("x-pomodoro-user").iter();
    let expected = headers
        .next()
        .and_then(|v| v.to_str().ok())
        .filter(|v| crate::focus::is_valid_id(v));
    if expected.is_none() || headers.next().is_some() {
        return Err(RequestError(
            StatusCode::BAD_REQUEST,
            "X-Pomodoro-User must identify the expected account",
        ));
    }
    if expected != Some(user.as_str()) {
        return Err(RequestError(
            StatusCode::CONFLICT,
            "The signed-in account changed. Reload before retrying.",
        ));
    }
    Ok(user)
}

fn body<T: DeserializeOwned>(request: &Request) -> Result<T, RequestError> {
    if request
        .header("content-type")
        .and_then(|v| v.split(';').next())
        .is_none_or(|v| !v.trim().eq_ignore_ascii_case("application/json"))
    {
        return Err(RequestError(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "Use application/json",
        ));
    }
    let content = request.content().map_or(&[][..], |b| b.as_ref());
    if content.len() > MAX_WORKSPACE_REQUEST_BYTES {
        return Err(RequestError(
            StatusCode::PAYLOAD_TOO_LARGE,
            "The workspace exceeds the request size limit",
        ));
    }
    serde_json::from_slice(content)
        .map_err(|_| RequestError(StatusCode::BAD_REQUEST, "A valid JSON request is required"))
}

#[utoipa::path(get, path = "/api/session", responses((status = 200, body = SessionResponse), (status = 503, body = ErrorResponse), (status = 400, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn session(request: Request) -> Json<SessionResponse> {
    Json(SessionResponse {
        user: current_user(&request).map(|id| UserDto {
            id,
            name: request
                .session()
                .ok()
                .and_then(|session| session.get(SESSION_USER_NAME)),
            email: request
                .session()
                .ok()
                .and_then(|session| session.get(SESSION_USER_EMAIL)),
        }),
    })
}

#[utoipa::path(get, path = "/api/workspace", params(("X-Pomodoro-User" = String, Header)), security(("account_cookie" = [])), responses((status = 200, body = WorkspaceResponse), (status = 400, body = ErrorResponse), (status = 401, body = ErrorResponse), (status = 409, body = ErrorResponse), (status = 503, body = ErrorResponse), (status = 404, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn load_workspace(request: Request) -> laravel::Result<Response> {
    let user = match account(&request) {
        Ok(user) => user,
        Err(error) => return Ok(error.response(&request)),
    };
    Ok(
        match workspaces::load(&db::default_connection()?, &user).await {
            Ok(stored) => workspace_response(stored, user),
            Err(e) => database_failure(e, request.id()),
        },
    )
}

#[utoipa::path(put, path = "/api/workspace", params(("X-Pomodoro-User" = String, Header)), request_body = SaveWorkspaceRequest, security(("account_cookie" = [])), responses((status = 200, body = WorkspaceResponse), (status = 400, body = ErrorResponse), (status = 401, body = ErrorResponse), (status = 403, body = ErrorResponse), (status = 409, body = ErrorResponse), (status = 413, body = ErrorResponse), (status = 503, body = ErrorResponse), (status = 404, body = ErrorResponse), (status = 415, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn save_workspace(request: Request) -> laravel::Result<Response> {
    let user = match account(&request) {
        Ok(user) => user,
        Err(error) => return Ok(error.response(&request)),
    };
    let input = match body::<SaveWorkspaceRequest>(&request) {
        Ok(input) => input,
        Err(error) => return Ok(error.response(&request)),
    };
    let Ok(workspace) = ValidatedWorkspace::try_from(input.workspace) else {
        return Ok(failure(
            StatusCode::BAD_REQUEST,
            "The workspace is invalid",
            request.id(),
        ));
    };
    Ok(
        match workspaces::save(
            &db::default_connection()?,
            &user,
            input.expected_revision,
            workspace,
        )
        .await
        {
            Ok(stored) => workspace_response(stored, user),
            Err(e) => database_failure(e, request.id()),
        },
    )
}

#[utoipa::path(post, path = "/api/workspace/import", params(("X-Pomodoro-User" = String, Header)), request_body = ImportWorkspaceRequest, security(("account_cookie" = [])), responses((status = 200, body = WorkspaceResponse), (status = 400, body = ErrorResponse), (status = 401, body = ErrorResponse), (status = 403, body = ErrorResponse), (status = 409, body = ErrorResponse), (status = 413, body = ErrorResponse), (status = 503, body = ErrorResponse), (status = 404, body = ErrorResponse), (status = 415, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn import_workspace(request: Request) -> laravel::Result<Response> {
    let user = match account(&request) {
        Ok(user) => user,
        Err(error) => return Ok(error.response(&request)),
    };
    let input = match body::<ImportWorkspaceRequest>(&request) {
        Ok(input) => input,
        Err(error) => return Ok(error.response(&request)),
    };
    let Ok(workspace) = ValidatedWorkspace::try_from(input.workspace) else {
        return Ok(failure(
            StatusCode::BAD_REQUEST,
            "The workspace is invalid",
            request.id(),
        ));
    };
    Ok(
        match workspaces::r#import(
            &db::default_connection()?,
            &user,
            input.expected_revision,
            &input.import_id,
            workspace,
        )
        .await
        {
            Ok(stored) => workspace_response(stored, user),
            Err(e) => database_failure(e, request.id()),
        },
    )
}

#[utoipa::path(get, path = "/health", responses((status = 200, body = HealthResponse), (status = 400, body = ErrorResponse)))]
pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok".to_owned(),
    })
}

#[utoipa::path(get, path = "/ready", responses((status = 200, body = HealthResponse), (status = 400, body = ErrorResponse), (status = 503, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn ready(request: Request) -> Response {
    let id = request.id();
    if matches!(
        tokio::time::timeout(
            std::time::Duration::from_secs(2),
            db::query!("SELECT 1").select_one()
        )
        .await,
        Ok(Ok(Some(_)))
    ) {
        Json(HealthResponse {
            status: "ready".to_owned(),
        })
        .into_response()
    } else {
        failure(
            StatusCode::SERVICE_UNAVAILABLE,
            "Account storage is unavailable",
            id,
        )
    }
}

#[utoipa::path(get, path = "/openapi.json", responses((status = 200, description = "Generated OpenAPI specification", content_type = "application/json"), (status = 400, body = ErrorResponse), (status = 429, body = ErrorResponse), (status = 503, body = ErrorResponse), (status = 504, body = ErrorResponse)))]
pub async fn openapi() -> Json<utoipa::openapi::OpenApi> {
    Json(ApiDoc::openapi())
}
