//! The error responses the API sends: `{"error":{"code":"…","message":"…"}}`.

use serde::Serialize;

use crate::query::QueryError;
use crate::tinyplates::UpstreamError;

#[derive(Debug, PartialEq, Eq)]
pub struct ApiError {
    pub status: u16,
    pub code: &'static str,
    pub message: String,
    /// Passed on from Tiny Plates on a 429.
    pub retry_after: Option<String>,
}

#[derive(Serialize)]
struct Envelope<'a> {
    error: Detail<'a>,
}

#[derive(Serialize)]
struct Detail<'a> {
    code: &'a str,
    message: &'a str,
}

impl ApiError {
    pub fn not_found() -> Self {
        Self::new(404, "not_found", "Det finns inget här. Prova GET /recipes.")
    }

    fn new(status: u16, code: &'static str, message: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: message.into(),
            retry_after: None,
        }
    }

    pub fn body(&self) -> String {
        serde_json::to_string(&Envelope {
            error: Detail {
                code: self.code,
                message: &self.message,
            },
        })
        .expect("serializing two strings cannot fail")
    }
}

impl From<QueryError> for ApiError {
    fn from(error: QueryError) -> Self {
        Self::new(400, "invalid_query", error.message())
    }
}

impl From<UpstreamError> for ApiError {
    fn from(error: UpstreamError) -> Self {
        match error {
            UpstreamError::RateLimited {
                message,
                retry_after,
            } => Self {
                status: 429,
                code: "recipe_quota_reached",
                message: format!("Receptkällans kvot är slut för tillfället. {message}"),
                retry_after,
            },
            UpstreamError::Unauthorized { status, code } => Self::new(
                502,
                "recipe_source_refused",
                format!(
                    "Receptkällan nekade vår API-nyckel (HTTP {status}, {}).",
                    code.as_deref().unwrap_or("ingen felkod")
                ),
            ),
            UpstreamError::Status(status) => Self::new(
                502,
                "recipe_source_failed",
                format!("Receptkällan svarade med HTTP {status}."),
            ),
            UpstreamError::BadResponse(message) => Self::new(502, "recipe_source_failed", message),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bad_query_is_a_400_with_its_message() {
        let error = ApiError::from(QueryError::MissingIngredients);

        assert_eq!(error.status, 400);
        assert_eq!(
            error.body(),
            r#"{"error":{"code":"invalid_query","message":"Ange minst en ingrediens i `ingredients`."}}"#
        );
    }

    #[test]
    fn an_upstream_quota_is_a_429_that_keeps_retry_after() {
        let error = ApiError::from(UpstreamError::RateLimited {
            message: "Daily limit of 50 reached.".into(),
            retry_after: Some("120".into()),
        });

        assert_eq!(error.status, 429);
        assert_eq!(error.code, "recipe_quota_reached");
        assert_eq!(error.retry_after.as_deref(), Some("120"));
    }

    #[test]
    fn other_upstream_failures_are_502s() {
        let refused = ApiError::from(UpstreamError::Unauthorized {
            status: 401,
            code: Some("invalid_api_key".into()),
        });
        assert_eq!(refused.status, 502);
        assert_eq!(
            refused.message,
            "Receptkällan nekade vår API-nyckel (HTTP 401, invalid_api_key)."
        );
        assert_eq!(ApiError::from(UpstreamError::Status(500)).status, 502);
    }
}
