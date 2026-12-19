mod app;
pub mod focus;
pub mod models;
pub mod routes;
pub mod services;
pub mod testing;
pub use app::configure;
pub mod config;
pub mod contract;
pub mod http;

use utoipa::{
    Modify, OpenApi,
    openapi::security::{ApiKey, ApiKeyValue, SecurityScheme},
};

struct HttpContract;

impl Modify for HttpContract {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        openapi
            .components
            .get_or_insert_with(Default::default)
            .add_security_scheme(
                "account_cookie",
                SecurityScheme::ApiKey(ApiKey::Cookie(ApiKeyValue::new("pomodoro_session"))),
            );
        let request_id = utoipa::openapi::header::HeaderBuilder::new()
            .schema(
                utoipa::openapi::schema::ObjectBuilder::new()
                    .schema_type(utoipa::openapi::schema::Type::String)
                    .pattern(Some("^[A-Za-z0-9_.:-]{1,128}$")),
            )
            .description(Some("Request correlation ID"))
            .build();
        let retry_after = utoipa::openapi::header::HeaderBuilder::new()
            .schema(<u32 as utoipa::PartialSchema>::schema())
            .description(Some("Seconds before a retry"))
            .build();
        for path in openapi.paths.paths.values_mut() {
            for operation in [
                path.get.as_mut(),
                path.put.as_mut(),
                path.post.as_mut(),
                path.delete.as_mut(),
                path.options.as_mut(),
                path.head.as_mut(),
                path.patch.as_mut(),
                path.trace.as_mut(),
            ]
            .into_iter()
            .flatten()
            {
                for parameter in operation.parameters.iter_mut().flatten() {
                    if parameter.name == "X-Pomodoro-User" {
                        parameter.schema = Some(crate::focus::id_schema());
                    }
                }
                for (status, response) in &mut operation.responses.responses {
                    if let utoipa::openapi::RefOr::T(response) = response {
                        response
                            .headers
                            .insert("X-Request-ID".to_owned(), request_id.clone());
                        if status == "429" {
                            response
                                .headers
                                .insert("Retry-After".to_owned(), retry_after.clone());
                        }
                    }
                }
            }
        }
    }
}

#[derive(OpenApi)]
#[openapi(modifiers(&HttpContract), paths(
    http::session,
    http::load_workspace,
    http::save_workspace,
    http::import_workspace,
    http::health,
    http::ready,
    http::openapi,
    http::handlers::session::create,
    http::handlers::session::callback,
    http::handlers::session::destroy
), components(schemas(
    http::HealthResponse,
    crate::focus::Workspace,
    crate::focus::Task,
    crate::focus::Project,
    crate::focus::ProjectColor,
    crate::focus::Template,
    crate::focus::TemplateTask,
    crate::focus::Session,
    crate::focus::Settings,
    crate::focus::Alarm,
    crate::focus::FocusSound,
    crate::focus::WeekStart,
    crate::focus::HourFormat,
    crate::focus::Theme,
    crate::focus::Timer,
    crate::focus::TimerPhase,
    contract::UserDto,
    contract::SessionResponse,
    contract::WorkspaceResponse,
    contract::SaveWorkspaceRequest,
    contract::ImportWorkspaceRequest,
    contract::ErrorResponse
)))]
pub struct ApiDoc;
