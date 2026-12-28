use crate::http::handlers::screens;
use crate::http::{self, handlers::session};
use crate::models::workspaces::MAX_WORKSPACE_REQUEST_BYTES;
use laravel::{
    http::middleware::{LimitBody, Throttle},
    prelude::*,
};

pub fn routes(route: &mut Router) {
    for path in [
        "/",
        "/focus",
        "/reports",
        "/settings",
        "/projects",
        "/templates",
    ] {
        route
            .get(path, screens::show)
            .middleware(session::check_accounts);
    }
    for path in ["/auth/login", "/auth/authorize"] {
        route
            .get(path, session::create)
            .middleware(Throttle::per_minute(10).bucket("authorize"));
    }
    route
        .get("/auth/callback", session::callback)
        .middleware(Throttle::per_minute(10).bucket("callback"));
    route
        .post("/auth/logout", session::destroy)
        .middleware(Throttle::per_minute(60).bucket("logout"));
    route
        .get("/api/session", http::session)
        .middleware(Throttle::per_minute(240).bucket("session"));
    route
        .get("/api/workspace", http::load_workspace)
        .middleware(Throttle::per_minute(240).bucket("read"));
    route
        .put("/api/workspace", http::save_workspace)
        .middleware(LimitBody::bytes(MAX_WORKSPACE_REQUEST_BYTES))
        .middleware(Throttle::per_minute(120).bucket("save"));
    route
        .post("/api/workspace/import", http::import_workspace)
        .middleware(LimitBody::bytes(MAX_WORKSPACE_REQUEST_BYTES))
        .middleware(Throttle::per_minute(30).bucket("import"));
}
