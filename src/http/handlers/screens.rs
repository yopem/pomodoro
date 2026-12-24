use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

pub async fn show(request: Request) -> Page {
    let enabled = laravel::config()
        .section::<crate::config::accounts::Accounts>()
        .enabled();
    let canonical_url = (request.path() == "/" && super::site_index::public_site())
        .then(|| crate::config::public_url("/"));
    inertia::render(
        "pomodoro",
        props! { cspNonce => laravel::view::csp_nonce(), authEnabled => enabled, canonicalUrl => canonical_url },
    )
}

pub async fn service_worker() -> impl IntoResponse {
    laravel::http::File::new("public/build/sw.js")
        .content_type("text/javascript; charset=utf-8")
        .with_header("cache-control", "no-cache")
        .with_header("service-worker-allowed", "/")
}
