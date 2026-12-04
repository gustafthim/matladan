//! The error responses the API sends: `{"error":{"code":"…","message":"…"}}`.

use serde::Serialize;

use crate::feedback::{COOLDOWN_SECONDS, FeedbackError};
use crate::primat::OffersQueryError;
use crate::query::QueryError;
use crate::upstream::UpstreamError;

#[derive(Debug, PartialEq, Eq)]
pub struct ApiError {
    pub status: u16,
    pub code: &'static str,
    pub message: String,
    /// Passed on from the source on a 429.
    pub retry_after: Option<String>,
}

/// The data source behind an endpoint; it names the error codes and messages.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    /// Tiny Plates, behind `/recipes`.
    Recipes,
    /// Primat, behind `/stores` and `/offers`.
    Prices,
}

struct SourceNames {
    quota_reached: &'static str,
    refused: &'static str,
    failed: &'static str,
    not_configured: &'static str,
    /// "Receptkällan", "Priskällan".
    name: &'static str,
}

impl Source {
    fn names(self) -> SourceNames {
        match self {
            Self::Recipes => SourceNames {
                quota_reached: "recipe_quota_reached",
                refused: "recipe_source_refused",
                failed: "recipe_source_failed",
                not_configured: "recipe_source_not_configured",
                name: "Receptkällan",
            },
            Self::Prices => SourceNames {
                quota_reached: "price_quota_reached",
                refused: "price_source_refused",
                failed: "price_source_failed",
                not_configured: "price_source_not_configured",
                name: "Priskällan",
            },
        }
    }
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
        Self::new(
            404,
            "not_found",
            "Det finns inget här. Prova GET /recipes, /stores eller /offers.",
        )
    }

    /// Primat data is for this app only: browsers on other sites get no answer.
    pub fn origin_not_allowed() -> Self {
        Self::new(
            403,
            "origin_not_allowed",
            "Prisdata serveras bara till Matlådan.",
        )
    }

    /// Feedback is for this app's visitors only: browsers on other sites get no answer.
    pub fn feedback_origin_not_allowed() -> Self {
        Self::new(
            403,
            "origin_not_allowed",
            "Omdömen tas bara emot från Matlådan.",
        )
    }

    /// The same client sent feedback less than a cooldown ago.
    pub fn feedback_too_soon() -> Self {
        Self {
            retry_after: Some(COOLDOWN_SECONDS.to_string()),
            ..Self::new(
                429,
                "feedback_too_soon",
                "Du skickade nyss ett omdöme. Vänta en minut och försök igen.",
            )
        }
    }

    /// KV refused the write: the feedback is lost unless the visitor sends it again.
    pub fn feedback_not_saved() -> Self {
        Self::new(
            503,
            "feedback_not_saved",
            "Omdömet kunde inte sparas just nu. Försök igen.",
        )
    }

    /// The source's key is not set as a Worker secret.
    pub fn not_configured(source: Source) -> Self {
        let names = source.names();
        Self::new(
            503,
            names.not_configured,
            format!("{} är inte konfigurerad: API-nyckeln saknas.", names.name),
        )
    }

    pub fn upstream(source: Source, error: UpstreamError) -> Self {
        let names = source.names();
        match error {
            UpstreamError::RateLimited {
                message,
                retry_after,
            } => Self {
                status: 429,
                code: names.quota_reached,
                message: match message {
                    Some(detail) => {
                        format!("{}s kvot är slut för tillfället. {detail}", names.name)
                    }
                    None => format!("{}s kvot är slut för tillfället.", names.name),
                },
                retry_after,
            },
            UpstreamError::Unauthorized { status, code } => Self::new(
                502,
                names.refused,
                format!(
                    "{} nekade vår API-nyckel (HTTP {status}, {}).",
                    names.name,
                    code.as_deref().unwrap_or("ingen felkod")
                ),
            ),
            UpstreamError::Status { status, code } => Self::new(
                502,
                names.failed,
                match code {
                    Some(code) => format!("{} svarade med HTTP {status} ({code}).", names.name),
                    None => format!("{} svarade med HTTP {status}.", names.name),
                },
            ),
            UpstreamError::BadResponse(message) => Self::new(502, names.failed, message),
        }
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

impl From<OffersQueryError> for ApiError {
    fn from(error: OffersQueryError) -> Self {
        Self::new(400, "invalid_query", error.message())
    }
}

impl From<FeedbackError> for ApiError {
    fn from(error: FeedbackError) -> Self {
        Self::new(400, "invalid_feedback", error.message())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bad_feedback_is_a_400_with_its_message() {
        let error = ApiError::from(FeedbackError::CommentTooLong(501));

        assert_eq!(error.status, 400);
        assert_eq!(
            error.body(),
            r#"{"error":{"code":"invalid_feedback","message":"Högst 500 tecken i `comment`, fick 501."}}"#
        );
    }

    #[test]
    fn feedback_too_soon_is_a_429_with_the_cooldown_as_retry_after() {
        let error = ApiError::feedback_too_soon();

        assert_eq!(error.status, 429);
        assert_eq!(error.code, "feedback_too_soon");
        assert_eq!(error.retry_after.as_deref(), Some("60"));
    }

    #[test]
    fn a_bad_query_is_a_400_with_its_message() {
        let error = ApiError::from(QueryError::MissingIngredients);

        assert_eq!(error.status, 400);
        assert_eq!(
            error.body(),
            r#"{"error":{"code":"invalid_query","message":"Ange minst en ingrediens i `ingredients`."}}"#
        );
        assert_eq!(ApiError::from(OffersQueryError::MissingStore).status, 400);
    }

    #[test]
    fn an_upstream_quota_is_a_429_that_keeps_retry_after() {
        let error = ApiError::upstream(
            Source::Recipes,
            UpstreamError::RateLimited {
                message: Some("Daily limit of 50 reached.".into()),
                retry_after: Some("120".into()),
            },
        );

        assert_eq!(error.status, 429);
        assert_eq!(error.code, "recipe_quota_reached");
        assert_eq!(error.retry_after.as_deref(), Some("120"));
        assert_eq!(
            error.message,
            "Receptkällans kvot är slut för tillfället. Daily limit of 50 reached."
        );
    }

    #[test]
    fn each_source_names_its_own_errors() {
        let refused = |source| {
            ApiError::upstream(
                source,
                UpstreamError::Unauthorized {
                    status: 401,
                    code: Some("tryout_expired".into()),
                },
            )
        };

        assert_eq!(refused(Source::Recipes).code, "recipe_source_refused");
        assert_eq!(refused(Source::Prices).code, "price_source_refused");
        assert_eq!(
            refused(Source::Prices).message,
            "Priskällan nekade vår API-nyckel (HTTP 401, tryout_expired)."
        );
        assert_eq!(
            ApiError::not_configured(Source::Prices).code,
            "price_source_not_configured"
        );
    }

    #[test]
    fn other_upstream_failures_are_502s_that_keep_the_code() {
        let failed = ApiError::upstream(
            Source::Prices,
            UpstreamError::Status {
                status: 402,
                code: Some("trial_required".into()),
            },
        );

        assert_eq!(failed.status, 502);
        assert_eq!(failed.code, "price_source_failed");
        assert_eq!(
            failed.message,
            "Priskällan svarade med HTTP 402 (trial_required)."
        );
    }
}
