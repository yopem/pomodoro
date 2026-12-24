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
            ("TINYAUTH_OIDC_CLIENTS_POMODORO_CLIENTID", "test-client"),
            ("TINYAUTH_OIDC_CLIENTS_POMODORO_CLIENTSECRET", "test-secret"),
            (
                "TINYAUTH_OIDC_REDIRECTURI",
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
            .assert_header_contains("location", "code_challenge_method=S256")
            .assert_header_contains("cache-control", "no-store");
    }
}
