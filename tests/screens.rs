use laravel::testing::prelude::*;

#[laravel::test]
async fn guest_screens_render_pomodoro(app: Application) {
    for path in [
        "/",
        "/focus",
        "/projects",
        "/templates",
        "/settings",
        "/reports?period=week",
    ] {
        app.get(path)
            .await
            .assert_ok()
            .assert_inertia()
            .component("pomodoro")
            .equals("canonicalUrl", serde_json::Value::Null);
    }
}

#[laravel::test]
async fn unknown_screen_returns_not_found(app: Application) {
    app.get("/missing-screen").await.assert_not_found();
}

#[laravel::test]
async fn guest_does_not_have_server_workspace(app: Application) {
    app.get("/api/session")
        .await
        .assert_ok()
        .assert_json_path("user", serde_json::Value::Null);
    app.get("/api/workspace").await.assert_unauthorized();
    app.get("/auth/login").await.assert_not_found();
    app.get("/auth/authorize").await.assert_not_found();
}

fn accounts() -> Application {
    app::testing::configure()
        .with_envs([
            ("AUTH_MODE", "true"),
            ("APP_URL", "https://pomodoro.yopem.com"),
            ("OIDC_CLIENTS_CLIENT_ID", "test-client"),
            ("OIDC_CLIENTS_CLIENT_SECRET", "test-secret"),
            (
                "OIDC_REDIRECT_URI",
                "https://pomodoro.yopem.com/auth/callback",
            ),
        ])
        .refresh_database()
        .create()
}

#[laravel::test(app = accounts)]
async fn guests_can_use_pomodoro_with_accounts_enabled(app: Application) {
    for path in [
        "/",
        "/focus",
        "/projects",
        "/templates",
        "/settings",
        "/reports?period=week",
    ] {
        app.get(path)
            .await
            .assert_ok()
            .assert_inertia()
            .component("pomodoro")
            .equals("authEnabled", true);
    }
    app.get("/api/session")
        .await
        .assert_ok()
        .assert_json_path("user", serde_json::Value::Null);
    app.get("/api/workspace").await.assert_unauthorized();
}

#[laravel::test(app = accounts)]
async fn account_session_returns_profile(app: Application) {
    let id = "account00000000000001";
    let session = serde_json::json!({
        "pomodoro_user": id,
        "pomodoro_user_name": "Ayu Pratama",
        "pomodoro_user_email": "ayu@example.com",
    });
    for path in [
        "/",
        "/focus",
        "/projects",
        "/templates",
        "/settings",
        "/reports?period=week",
    ] {
        app.get(path)
            .with_session(session.clone())
            .await
            .assert_ok()
            .assert_dont_see("Ayu Pratama")
            .assert_dont_see("ayu@example.com")
            .assert_dont_see(id);
    }
    let signed_in = app.get("/api/session").with_session(session).await;
    signed_in
        .assert_ok()
        .assert_header("cache-control", "no-store")
        .assert_json_path("user.id", id)
        .assert_json_path("user.name", "Ayu Pratama")
        .assert_json_path("user.email", "ayu@example.com");

    let logout = app
        .post("/auth/logout")
        .with_cookies_from(&signed_in)
        .header("X-Pomodoro-User", id)
        .await;
    logout.assert_status(204);
    app.get("/")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "document")
        .with_cookies_from(&logout)
        .await
        .assert_ok();
    app.get("/auth/login")
        .with_cookies_from(&logout)
        .await
        .assert_redirect_contains("https://accounts.yopem.com/authorize?");
    app.get("/api/session")
        .with_cookies_from(&signed_in)
        .await
        .assert_ok()
        .assert_json_path("user", serde_json::Value::Null);

    app.get("/api/session")
        .with_session(serde_json::json!({ "pomodoro_user": id }))
        .await
        .assert_ok()
        .assert_json_path("user.id", id)
        .assert_json_path("user.name", serde_json::Value::Null)
        .assert_json_path("user.email", serde_json::Value::Null);

    app.get("/api/session")
        .with_session(serde_json::json!({
            "pomodoro_user_name": "Ayu Pratama",
            "pomodoro_user_email": "ayu@example.com",
        }))
        .await
        .assert_ok()
        .assert_json_path("user", serde_json::Value::Null);
}

#[laravel::test(app = accounts)]
async fn login_goes_directly_to_accounts(app: Application) {
    for path in ["/auth/login", "/auth/authorize"] {
        let response = app.get(path).await;
        assert!(!response.header("location").unwrap().contains("prompt="));
        response
            .assert_status(303)
            .assert_header_contains("location", "https://accounts.yopem.com/authorize?")
            .assert_header_contains(
                "location",
                "redirect_uri=https%3A%2F%2Fpomodoro.yopem.com%2Fauth%2Fcallback",
            )
            .assert_header_contains("location", "scope=openid+profile+email")
            .assert_header_contains("location", "code_challenge_method=S256")
            .assert_header_contains("cache-control", "no-store");
    }
}

#[laravel::test(app = accounts)]
async fn document_checks_accounts_then_renders_guest_without_a_loop(app: Application) {
    let path = "/reports?period=week";
    let start = app
        .get(path)
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "empty")
        .await;
    start
        .assert_status(303)
        .assert_redirect_contains("https://accounts.yopem.com/authorize?")
        .assert_redirect_contains("prompt=none")
        .assert_redirect_contains("code_challenge_method=S256")
        .assert_header("cache-control", "no-store");
    let url = openidconnect::url::Url::parse(start.header("location").unwrap()).unwrap();
    let (_, state) = url.query_pairs().find(|(key, _)| key == "state").unwrap();
    let callback = format!("/auth/callback?error=login_required&state={state}");
    app.get(&callback).await.assert_status(400);
    app.get("/auth/callback?error=login_required&state=wrong")
        .with_cookies_from(&start)
        .await
        .assert_status(400);
    let guest = app.get(&callback).with_cookies_from(&start).await;
    guest.assert_status(303).assert_redirect_to(path);
    app.get(&callback)
        .with_cookies_from(&guest)
        .await
        .assert_status(400);
    let page = app
        .get(path)
        .with_cookies_from(&guest)
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "document")
        .await;
    page.assert_ok().assert_inertia().component("pomodoro");
    app.get(path)
        .with_cookies_from(&page)
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "document")
        .await
        .assert_redirect_contains("prompt=none");
}

#[laravel::test(app = accounts)]
async fn background_and_signed_in_requests_do_not_start_accounts_checks(app: Application) {
    for (mode, destination) in [("cors", "empty"), ("navigate", "iframe")] {
        app.get("/")
            .header("sec-fetch-mode", mode)
            .header("sec-fetch-dest", destination)
            .await
            .assert_ok()
            .assert_session_missing("yopem_login");
    }
    app.get("/")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "document")
        .header("sec-purpose", "prefetch;prerender")
        .await
        .assert_ok()
        .assert_session_missing("yopem_login");
    app.get("/")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-dest", "document")
        .with_session(serde_json::json!({ "pomodoro_user": "test-account" }))
        .await
        .assert_ok()
        .assert_session_missing("yopem_login");
}
