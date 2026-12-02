//! What can go wrong when the API calls a data source (Tiny Plates or Primat). Both answer errors as
//! `{"error":{"code":"…","message":"…"}}`, so one classifier reads either.

use serde::Deserialize;

#[derive(Debug, PartialEq, Eq)]
pub enum UpstreamError {
    /// 429: a minute, day or row quota is used up. `message` is the source's own, when it sent one.
    RateLimited {
        message: Option<String>,
        retry_after: Option<String>,
    },
    /// 401/403: our key was refused; `code` is the source's own, such as `invalid_api_key`.
    Unauthorized { status: u16, code: Option<String> },
    /// Any other status, with the source's error code when it sent one.
    Status { status: u16, code: Option<String> },
    /// 200 with a body that is not the documented shape.
    BadResponse(String),
}

#[derive(Deserialize)]
struct ErrorEnvelope {
    error: ErrorDetail,
}

#[derive(Deserialize)]
struct ErrorDetail {
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    message: Option<String>,
}

fn error_detail(body: &str) -> Option<ErrorDetail> {
    serde_json::from_str::<ErrorEnvelope>(body)
        .ok()
        .map(|envelope| envelope.error)
}

pub fn classify_failure(status: u16, body: &str, retry_after: Option<String>) -> UpstreamError {
    let detail = error_detail(body);
    let code = detail.as_ref().and_then(|detail| detail.code.clone());
    match status {
        429 => UpstreamError::RateLimited {
            message: detail.and_then(|detail| detail.message),
            retry_after,
        },
        401 | 403 => UpstreamError::Unauthorized { status, code },
        _ => UpstreamError::Status { status, code },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_quota_message_and_retry_after_from_a_429() {
        let body =
            r#"{"error":{"code":"daily_limit_reached","message":"Daily limit of 50 reached."}}"#;

        assert_eq!(
            classify_failure(429, body, Some("3600".into())),
            UpstreamError::RateLimited {
                message: Some("Daily limit of 50 reached.".into()),
                retry_after: Some("3600".into()),
            }
        );
    }

    #[test]
    fn keeps_the_sources_code_on_a_refused_key() {
        let body = r#"{"error":{"code":"tryout_expired","message":"Your tryout has ended."}}"#;

        assert_eq!(
            classify_failure(401, body, None),
            UpstreamError::Unauthorized {
                status: 401,
                code: Some("tryout_expired".into())
            }
        );
        assert_eq!(
            classify_failure(403, "not json", None),
            UpstreamError::Unauthorized {
                status: 403,
                code: None
            }
        );
    }

    #[test]
    fn other_statuses_keep_their_code_when_there_is_one() {
        assert_eq!(
            classify_failure(402, r#"{"error":{"code":"trial_required"}}"#, None),
            UpstreamError::Status {
                status: 402,
                code: Some("trial_required".into())
            }
        );
        assert_eq!(
            classify_failure(500, "oops", None),
            UpstreamError::Status {
                status: 500,
                code: None
            }
        );
    }
}
