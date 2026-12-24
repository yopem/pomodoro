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
        "/auth/login",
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
    app.get("/auth/authorize").await.assert_not_found();
}

fn accounts() -> Application {
    app::testing::configure()
        .with_env("AUTH_MODE", "true")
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
        "/auth/login",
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
