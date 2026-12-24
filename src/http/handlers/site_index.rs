use laravel::prelude::*;

use crate::config::{accounts::Accounts, public_url};

pub fn public_site() -> bool {
    let config = laravel::config();
    config.app.env.is_production()
        && crate::config::is_public_origin(&config.app.url)
        && !config.section::<Accounts>().enabled()
}

pub async fn robots() -> impl IntoResponse {
    let policy = if public_site() {
        format!(
            "User-agent: *\nAllow: /\nDisallow: /api\nDisallow: /auth\nDisallow: /openapi.json\nDisallow: /health\nDisallow: /ready\nSitemap: {}\n",
            public_url("/sitemap.xml")
        )
    } else {
        "User-agent: *\nDisallow: /\n".to_owned()
    };
    policy.with_header("content-type", "text/plain; charset=utf-8")
}

pub async fn sitemap() -> impl IntoResponse {
    let homepage = public_url("/")
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let entry = if public_site() {
        format!("<url><loc>{homepage}</loc></url>")
    } else {
        String::new()
    };
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
         <urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n\
         {entry}\n</urlset>\n"
    )
    .with_header("content-type", "application/xml; charset=utf-8")
}
