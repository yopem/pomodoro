use laravel::config::Section;
use laravel::prelude::*;

use crate::config::accounts::Accounts;
use crate::http::oidc::{Callback, failure, private};
use crate::services::accounts::{
    self, LOGIN_LIFETIME, PendingLogin, SESSION_USER, SESSION_USER_EMAIL, SESSION_USER_NAME,
};

const PENDING_LOGIN: &str = "yopem_login";

#[utoipa::path(get, path = "/auth/authorize", responses((status = 303),(status = 404),(status = 503)))]
pub async fn create(
    settings: Section<Accounts>,
    session: Session,
) -> laravel::Result<impl IntoResponse> {
    let credentials = settings.credentials()?;
    let destination = if session.get::<String>(SESSION_USER).is_some() {
        "/".to_owned()
    } else {
        let (url, login) = accounts::start(credentials)?;
        session.put(PENDING_LOGIN, login);
        url.into()
    };
    Ok(Redirect::to(destination)
        .status(303)
        .with_header("cache-control", "no-store"))
}

#[utoipa::path(get, path = "/auth/callback", responses((status = 303),(status = 400),(status = 403),(status = 502)))]
pub async fn callback(
    settings: Section<Accounts>,
    session: Session,
    Query(input): Query<Callback>,
) -> laravel::Result<impl IntoResponse> {
    let credentials = settings.credentials()?;
    let Some(login) = session.get::<PendingLogin>(PENDING_LOGIN) else {
        return Ok(failure(400));
    };
    if login.expired() {
        session.forget(PENDING_LOGIN);
        return Ok(failure(400));
    }
    if !input.matches_state(&openidconnect::CsrfToken::new(login.state.clone())) {
        return Ok(failure(400));
    }
    session.forget(PENDING_LOGIN);

    // Concurrent callbacks can read the same session before it is saved.
    let replay_store = laravel::cache::store("database")?;
    let claimed = replay_store
        .add(
            &format!("yopem-callback:{}", login.state),
            true,
            LOGIN_LIFETIME,
        )
        .await?;
    if !claimed {
        return Ok(failure(400));
    }
    if input.error.is_some() {
        return Ok(failure(403));
    }
    let Some(code) = input.authorization_code() else {
        return Ok(failure(400));
    };

    let account = accounts::finish(credentials, login, code).await?;
    let user_id = crate::models::users::provision(account.subject).await?;
    session.regenerate()?;
    session.put(SESSION_USER, user_id);
    session.put(SESSION_USER_NAME, account.name);
    session.put(SESSION_USER_EMAIL, account.email);
    Ok(private(Redirect::to("/").status(303).into_response()))
}

#[utoipa::path(post, path = "/auth/logout", params(("X-Pomodoro-User" = String, Header)), security(("account_cookie" = [])), responses((status = 204),(status = 400),(status = 401),(status = 403),(status = 409)))]
pub async fn destroy(session: Session, request: Request) -> laravel::Result<Response> {
    if let Err(error) = crate::http::account(&request) {
        return Ok(error.response(&request));
    }
    session.invalidate()?;
    laravel::inertia::clear_history()?;
    Ok(private(StatusCode::NO_CONTENT.into_response()))
}
