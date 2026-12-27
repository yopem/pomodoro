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
        app.get(path)
            .await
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
