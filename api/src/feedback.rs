//! `POST /feedback`: a visitor's rating of the shopping (1 to 5) and an optional short comment, kept in
//! Workers KV. Only what the app sends and what names no one is stored: the rating, the comment, when, the
//! store's chain and whether it was demo mode. Never the IP or anything else about the visitor.

use serde::Serialize;
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

/// A rating and 500 characters fit with room to spare, also in four-byte characters (2 000 bytes).
pub const MAX_BODY_BYTES: usize = 4096;
/// Counted in characters (Unicode scalar values), not bytes: "å" is one.
pub const MAX_COMMENT_CHARS: usize = 500;
/// KV's shortest TTL. One feedback a minute per client is plenty for a person and slows a script down.
pub const COOLDOWN_SECONDS: u64 = 60;
/// Every feedback key starts with it, so the owner's script lists the feedback and not the cooldowns.
pub const KEY_PREFIX: &str = "feedback:";
const COOLDOWN_PREFIX: &str = "cooldown:";
/// Keeps these hashes apart from any other SHA-256 of an IP address.
const COOLDOWN_DOMAIN: &str = "matladan:feedback:cooldown:v1:";

#[derive(Debug, PartialEq, Eq)]
pub struct Feedback {
    pub rating: u8,
    /// Trimmed; None when there was none, or only spaces.
    pub comment: Option<String>,
    /// The store's chain, such as "willys": which chain's offers the week was built from.
    pub chain: Option<String>,
    pub demo: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub enum FeedbackError {
    TooLarge(usize),
    NotJson,
    InvalidRating,
    CommentNotText,
    CommentTooLong(usize),
    InvalidChain,
    InvalidDemo,
}

impl FeedbackError {
    pub fn message(&self) -> String {
        match self {
            Self::TooLarge(bytes) => {
                format!("Högst {MAX_BODY_BYTES} byte per omdöme, fick {bytes}.")
            }
            Self::NotJson => {
                "Skicka ett JSON-objekt: { \"rating\": 1–5, \"comment\": \"…\" }.".to_string()
            }
            Self::InvalidRating => "`rating` ska vara ett heltal från 1 till 5.".to_string(),
            Self::CommentNotText => "`comment` ska vara text.".to_string(),
            Self::CommentTooLong(chars) => {
                format!("Högst {MAX_COMMENT_CHARS} tecken i `comment`, fick {chars}.")
            }
            Self::InvalidChain => "`chain` ska vara en kedja med små bokstäver, a–z.".to_string(),
            Self::InvalidDemo => "`demo` ska vara true eller false.".to_string(),
        }
    }
}

#[derive(Serialize)]
struct Record<'a> {
    rating: u8,
    comment: Option<&'a str>,
    at: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    chain: Option<&'a str>,
    demo: bool,
}

impl Feedback {
    /// Validates the body as sent: its size, the rating, the comment and the context. Anything too long is
    /// refused, never cut, so what is stored is what the visitor wrote.
    pub fn parse(body: &str) -> Result<Self, FeedbackError> {
        if body.len() > MAX_BODY_BYTES {
            return Err(FeedbackError::TooLarge(body.len()));
        }
        let Ok(Value::Object(fields)) = serde_json::from_str::<Value>(body) else {
            return Err(FeedbackError::NotJson);
        };
        Ok(Self {
            rating: rating(&fields)?,
            comment: comment(&fields)?,
            chain: chain(&fields)?,
            demo: demo(&fields)?,
        })
    }

    /// The JSON stored for this feedback, received at `at` (ISO 8601).
    pub fn record(&self, at: &str) -> String {
        serde_json::to_string(&Record {
            rating: self.rating,
            comment: self.comment.as_deref(),
            at,
            chain: self.chain.as_deref(),
            demo: self.demo,
        })
        .expect("serializing a number, strings and a bool cannot fail")
    }
}

fn rating(fields: &Map<String, Value>) -> Result<u8, FeedbackError> {
    // `as_u64` is None for 3.5, 3.0, "3" and negatives: only a JSON integer passes.
    fields
        .get("rating")
        .and_then(Value::as_u64)
        .filter(|rating| (1..=5).contains(rating))
        .map(|rating| rating as u8)
        .ok_or(FeedbackError::InvalidRating)
}

fn comment(fields: &Map<String, Value>) -> Result<Option<String>, FeedbackError> {
    let comment = match fields.get("comment") {
        None | Some(Value::Null) => return Ok(None),
        Some(Value::String(comment)) => comment.trim(),
        Some(_) => return Err(FeedbackError::CommentNotText),
    };
    let chars = comment.chars().count();
    if chars > MAX_COMMENT_CHARS {
        return Err(FeedbackError::CommentTooLong(chars));
    }
    Ok((!comment.is_empty()).then(|| comment.to_owned()))
}

/// The same shape as a chain in `/offers` (`primat::is_store_key`).
fn chain(fields: &Map<String, Value>) -> Result<Option<String>, FeedbackError> {
    match fields.get("chain") {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(chain))
            if (1..=20).contains(&chain.len()) && chain.bytes().all(|b| b.is_ascii_lowercase()) =>
        {
            Ok(Some(chain.clone()))
        }
        Some(_) => Err(FeedbackError::InvalidChain),
    }
}

fn demo(fields: &Map<String, Value>) -> Result<bool, FeedbackError> {
    match fields.get("demo") {
        None | Some(Value::Null) => Ok(false),
        Some(Value::Bool(demo)) => Ok(*demo),
        Some(_) => Err(FeedbackError::InvalidDemo),
    }
}

/// `feedback:<ISO time>:<suffix>`: sorted by time when listed, and two at the same millisecond still differ.
pub fn storage_key(at: &str, suffix: &str) -> String {
    format!("{KEY_PREFIX}{at}:{suffix}")
}

/// The cooldown key for a client: a SHA-256 of its address, so the address itself is never stored. An IPv4
/// hash can be reversed by trying every address, which is why it lives only `COOLDOWN_SECONDS` and never
/// next to a feedback.
pub fn cooldown_key(client_ip: &str) -> String {
    let digest = Sha256::digest(format!("{COOLDOWN_DOMAIN}{client_ip}"));
    let hex: String = digest.iter().map(|byte| format!("{byte:02x}")).collect();
    format!("{COOLDOWN_PREFIX}{hex}")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(body: &str) -> Result<Feedback, FeedbackError> {
        Feedback::parse(body)
    }

    #[test]
    fn reads_a_rating_and_a_trimmed_comment() {
        assert_eq!(
            parse(r#"{"rating":4,"comment":"  Smidigt!\n ","chain":"willys","demo":false}"#),
            Ok(Feedback {
                rating: 4,
                comment: Some("Smidigt!".into()),
                chain: Some("willys".into()),
                demo: false,
            })
        );
    }

    #[test]
    fn the_comment_and_the_context_are_optional() {
        let feedback = parse(r#"{"rating":5}"#).unwrap();

        assert_eq!(feedback.comment, None);
        assert_eq!(feedback.chain, None);
        assert!(!feedback.demo);
        assert_eq!(
            parse(r#"{"rating":1,"comment":"   "}"#).unwrap().comment,
            None
        );
        assert_eq!(
            parse(r#"{"rating":1,"comment":null}"#).unwrap().comment,
            None
        );
    }

    #[test]
    fn the_rating_is_an_integer_from_one_to_five() {
        for rating in ["1", "5"] {
            assert!(
                parse(&format!(r#"{{"rating":{rating}}}"#)).is_ok(),
                "{rating}"
            );
        }
        for rating in ["0", "6", "-1", "3.5", "3.0", r#""3""#, "null", "true"] {
            assert_eq!(
                parse(&format!(r#"{{"rating":{rating}}}"#)),
                Err(FeedbackError::InvalidRating),
                "{rating}"
            );
        }
        assert_eq!(
            parse(r#"{"comment":"Bra"}"#),
            Err(FeedbackError::InvalidRating)
        );
    }

    #[test]
    fn counts_the_comment_in_characters_and_refuses_one_too_many() {
        let at_cap = "å".repeat(MAX_COMMENT_CHARS);
        let feedback = parse(&format!(r#"{{"rating":3,"comment":"{at_cap}"}}"#)).unwrap();
        assert_eq!(feedback.comment.as_deref(), Some(at_cap.as_str()));

        let over = "å".repeat(MAX_COMMENT_CHARS + 1);
        assert_eq!(
            parse(&format!(r#"{{"rating":3,"comment":"{over}"}}"#)),
            Err(FeedbackError::CommentTooLong(MAX_COMMENT_CHARS + 1))
        );
        // Spaces around the text are trimmed before counting.
        let padded = format!("   {at_cap}   ");
        assert!(parse(&format!(r#"{{"rating":3,"comment":"{padded}"}}"#)).is_ok());
    }

    #[test]
    fn a_comment_must_be_text() {
        assert_eq!(
            parse(r#"{"rating":3,"comment":42}"#),
            Err(FeedbackError::CommentNotText)
        );
        assert_eq!(
            parse(r#"{"rating":3,"comment":["a"]}"#),
            Err(FeedbackError::CommentNotText)
        );
    }

    #[test]
    fn refuses_a_body_over_four_kilobytes_before_reading_it() {
        let body = format!(
            r#"{{"rating":3,"comment":"{}"}}"#,
            " ".repeat(MAX_BODY_BYTES)
        );

        assert_eq!(parse(&body), Err(FeedbackError::TooLarge(body.len())));
    }

    #[test]
    fn refuses_what_is_not_a_json_object() {
        for body in ["", "rating=3", "[3]", "3", r#""{\"rating\":3}""#, "{"] {
            assert_eq!(parse(body), Err(FeedbackError::NotJson), "{body}");
        }
    }

    #[test]
    fn the_chain_and_demo_have_their_shapes() {
        for chain in [
            r#""""#,
            r#""Willys""#,
            r#""willys:2149""#,
            "7",
            r#""ica maxi""#,
        ] {
            assert_eq!(
                parse(&format!(r#"{{"rating":3,"chain":{chain}}}"#)),
                Err(FeedbackError::InvalidChain),
                "{chain}"
            );
        }
        assert_eq!(
            parse(r#"{"rating":3,"demo":"yes"}"#),
            Err(FeedbackError::InvalidDemo)
        );
        assert!(parse(r#"{"rating":3,"demo":true}"#).unwrap().demo);
    }

    #[test]
    fn stores_only_the_known_fields() {
        let feedback = parse(
            r#"{"rating":2,"comment":"Saknade fisk","chain":"lidl","ip":"1.2.3.4","name":"Ann"}"#,
        )
        .unwrap();

        assert_eq!(
            feedback.record("2026-12-04T10:15:30.123Z"),
            r#"{"rating":2,"comment":"Saknade fisk","at":"2026-12-04T10:15:30.123Z","chain":"lidl","demo":false}"#
        );
        assert_eq!(
            parse(r#"{"rating":5}"#)
                .unwrap()
                .record("2026-12-04T10:15:30.123Z"),
            r#"{"rating":5,"comment":null,"at":"2026-12-04T10:15:30.123Z","demo":false}"#
        );
    }

    #[test]
    fn keys_sort_by_time_under_one_prefix() {
        assert_eq!(
            storage_key("2026-12-04T10:15:30.123Z", "9f3a0c1e"),
            "feedback:2026-12-04T10:15:30.123Z:9f3a0c1e"
        );
        assert!(
            storage_key("2026-12-04T09:00:00.000Z", "z")
                < storage_key("2026-12-04T10:00:00.000Z", "a")
        );
    }

    #[test]
    fn the_cooldown_key_is_a_hash_that_never_holds_the_address() {
        let key = cooldown_key("203.0.113.7");

        assert!(key.starts_with("cooldown:"));
        assert!(!key.starts_with(KEY_PREFIX));
        assert_eq!(key.len(), "cooldown:".len() + 64);
        assert!(!key.contains("203.0.113.7"));
        assert_eq!(key, cooldown_key("203.0.113.7"));
        assert_ne!(key, cooldown_key("203.0.113.8"));
    }
}
