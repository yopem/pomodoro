use crate::{http::middleware::protect_response, routes};
use laravel::{Application, foundation::ApplicationBuilder, inertia};

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_routing(|routing, _| {
            routing.web(routes::web::routes).routes(|route| {
                route.get("/health", crate::http::health);
                route.get("/ready", crate::http::ready);
                route.get("/openapi.json", crate::http::openapi);
                route.get("/sw.js", crate::http::handlers::screens::service_worker);
                route.get("/robots.txt", crate::http::handlers::site_index::robots);
                route.get("/sitemap.xml", crate::http::handlers::site_index::sitemap);
            });
        })
        .with_middleware(|middleware, _| {
            middleware.append(protect_response);
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
}

struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    fn error_page(&self) -> Option<&str> {
        Some("pomodoro")
    }
}
