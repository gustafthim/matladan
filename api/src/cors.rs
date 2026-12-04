//! CORS: only the app's own origins may call the API from a browser.

/// The response header that names the build this Worker runs (the commit it was deployed from), so an app
/// built for another build knows to reload (`src/lib/api.ts`).
pub const BUILD_HEADER: &str = "X-Matladan-Build";

/// The headers the app may read: Retry-After on a rate limit, and the build.
pub const EXPOSED_HEADERS: &str = "Retry-After, X-Matladan-Build";

/// The build id from the Worker's `BUILD_ID` var, trimmed; none when the deploy set none (local, tests).
pub fn build_id(raw: Option<&str>) -> Option<&str> {
    raw.map(str::trim).filter(|id| !id.is_empty())
}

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

    #[test]
    fn a_build_id_only_when_the_deploy_set_one() {
        assert_eq!(build_id(Some(" 2f4cbe9 ")), Some("2f4cbe9"));
        assert_eq!(build_id(Some("")), None);
        assert_eq!(build_id(None), None);
    }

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
