use laravel::http::{Next, middleware};
use laravel::prelude::*;

#[middleware]
pub async fn protect_response(request: Request, next: Next) -> Response {
    let nonce = laravel::str::random(32);
    laravel::view::use_csp_nonce(&nonce);
    let auth_path = request.path().starts_with("/auth/");
    let request_private = request.path().starts_with("/api/");
    let referrer_policy = if auth_path {
        "no-referrer"
    } else {
        "strict-origin-when-cross-origin"
    };
    let response = next
        .run(request)
        .await
        .with_header("x-frame-options", "DENY")
        .with_header("referrer-policy", referrer_policy)
        .with_header(
            "permissions-policy",
            "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
        );
    let response = if auth_path || request_private {
        response.with_header("cache-control", "no-store")
    } else {
        response
    };

    if laravel::config().app.env.is_local() {
        return response;
    }
    let policy = format!(
        "default-src 'self'; script-src 'self' 'nonce-{nonce}'; style-src 'self' 'nonce-{nonce}'; style-src-attr 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
    );
    response
        .with_header("content-security-policy", policy)
        .with_header("strict-transport-security", "max-age=31536000")
}
