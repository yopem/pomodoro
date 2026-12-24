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

pub(crate) fn is_public_origin(value: &str) -> bool {
    openidconnect::reqwest::Url::parse(value).is_ok_and(|url| {
        url.scheme() == "https"
            && url.host_str().is_some()
            && url.username().is_empty()
            && url.password().is_none()
            && url.path() == "/"
            && url.query().is_none()
            && url.fragment().is_none()
    })
}

#[cfg(test)]
mod tests {
    use super::is_public_origin;

    #[test]
    fn public_origin_requires_a_bare_https_origin() {
        assert!(is_public_origin("https://pomodoro.example:8443/"));
        assert!(is_public_origin("https://pomodoro.example"));
        for url in [
            "invalid",
            "http://pomodoro.example",
            "https://user@pomodoro.example",
            "https://pomodoro.example/path",
            "https://pomodoro.example/?q",
            "https://pomodoro.example/#id",
        ] {
            assert!(!is_public_origin(url));
        }
    }
}
