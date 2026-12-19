mod response_headers;
use crate::{config::accounts::Accounts, services::accounts::SESSION_USER};
use laravel::{http::Next, prelude::*};
pub use response_headers::protect_response;

#[laravel::http::middleware]
pub async fn require_account(request: Request, next: Next) -> laravel::Result<Response> {
    if laravel::config().section::<Accounts>().enabled()
        && request.session()?.get::<String>(SESSION_USER).is_none()
    {
        if request.header("x-inertia").is_some() {
            return Ok(laravel::inertia::location("/auth/login")?.into_response());
        }
        return Ok(Redirect::to("/auth/login").into_response());
    }
    Ok(next.run(request).await)
}
