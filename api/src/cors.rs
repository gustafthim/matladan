//! CORS: only the app's own origins may call the API from a browser.

/// Returns the request's origin when it is in `allowed`, a comma-separated list of exact origins.
pub fn allowed_origin<'a>(origin: Option<&'a str>, allowed: &str) -> Option<&'a str> {
    let origin = origin?;
    allowed
        .split(',')
        .map(str::trim)
        .any(|candidate| candidate == origin)
        .then_some(origin)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALLOWED: &str = "https://gustafthim.github.io, http://localhost:3000";

    #[test]
    fn allows_listed_origins_exactly() {
        assert_eq!(
            allowed_origin(Some("https://gustafthim.github.io"), ALLOWED),
            Some("https://gustafthim.github.io")
        );
        assert_eq!(
            allowed_origin(Some("http://localhost:3000"), ALLOWED),
            Some("http://localhost:3000")
        );
    }

    #[test]
    fn refuses_other_origins_and_lookalikes() {
        for origin in [
            "https://evil.example",
            "https://gustafthim.github.io.evil.example",
            "http://localhost:3001",
        ] {
            assert_eq!(allowed_origin(Some(origin), ALLOWED), None, "{origin}");
        }
        assert_eq!(allowed_origin(None, ALLOWED), None);
    }
}
