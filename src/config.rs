pub mod accounts;
mod cors;
mod database;

pub(crate) fn public_url(path: &str) -> String {
    format!(
        "{}{}",
        laravel::config().app.url.trim_end_matches('/'),
        path
    )
}
