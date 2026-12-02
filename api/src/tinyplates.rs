//! Talking to Tiny Plates' `GET /pantry` (OpenAPI 2.1.0, https://api.tinyplates.dev/openapi.json).

use serde::Deserialize;

use crate::ideas::Idea;

pub const DEFAULT_BASE_URL: &str = "https://api.tinyplates.dev";

/// One call fetches the most `/pantry` serves (it caps `limit` at 100); the API pages over the
/// cached result itself, so paging costs no extra Tiny Plates requests.
pub const FETCH_LIMIT: usize = 100;

/// The courses that make a lunchbox, from Tiny Plates' closed course vocabulary.
const LUNCHBOX_COURSES: [&str; 2] = ["lunch", "main-course"];

pub fn pantry_url(base_url: &str, ingredients: &[String]) -> String {
    let joined = ingredients.join(",");
    let ingredients = urlencoding::encode(&joined);
    format!(
        "{}/pantry?ingredients={ingredients}&language=sv&limit={FETCH_LIMIT}",
        base_url.trim_end_matches('/'),
    )
}

#[derive(Debug, PartialEq, Eq)]
pub enum UpstreamError {
    /// 429: the account's minute, day or week quota is used up.
    RateLimited {
        message: String,
        retry_after: Option<String>,
    },
    /// 401/403: our key was refused; `code` is Tiny Plates' own, such as `invalid_api_key`.
    Unauthorized { status: u16, code: Option<String> },
    /// Any other status.
    Status(u16),
    /// 200 with a body that is not the documented shape.
    BadResponse(String),
}

#[derive(Deserialize)]
struct PantryResponse {
    recipes: Vec<PantryRecipe>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PantryRecipe {
    id: String,
    title: String,
    url: String,
    author: Option<Author>,
    #[serde(default)]
    courses: Vec<String>,
    #[serde(default)]
    matched_ingredients: Vec<String>,
    #[serde(default)]
    missing_ingredients: Vec<String>,
}

#[derive(Deserialize)]
struct Author {
    name: String,
}

/// Keeps the lunch and main-course recipes, in Tiny Plates' order (best covered first).
pub fn parse_pantry(body: &str) -> Result<Vec<Idea>, UpstreamError> {
    let response: PantryResponse = serde_json::from_str(body).map_err(|error| {
        UpstreamError::BadResponse(format!("Oväntat svar från Tiny Plates: {error}"))
    })?;

    Ok(response
        .recipes
        .into_iter()
        .filter(|recipe| is_lunchbox(&recipe.courses))
        .map(|recipe| Idea {
            id: recipe.id,
            title: recipe.title,
            url: recipe.url,
            source: recipe.author.map(|author| author.name),
            matched_ingredients: recipe.matched_ingredients,
            missing_ingredients: recipe.missing_ingredients,
        })
        .collect())
}

fn is_lunchbox(courses: &[String]) -> bool {
    courses
        .iter()
        .any(|course| LUNCHBOX_COURSES.contains(&course.as_str()))
}

#[derive(Deserialize)]
struct ErrorEnvelope {
    error: ErrorDetail,
}

#[derive(Deserialize)]
struct ErrorDetail {
    #[serde(default)]
    code: Option<String>,
    message: String,
}

fn error_detail(body: &str) -> Option<ErrorDetail> {
    serde_json::from_str::<ErrorEnvelope>(body)
        .ok()
        .map(|envelope| envelope.error)
}

pub fn classify_failure(status: u16, body: &str, retry_after: Option<String>) -> UpstreamError {
    match status {
        429 => UpstreamError::RateLimited {
            message: error_detail(body)
                .map(|detail| detail.message)
                .unwrap_or_else(|| "Tiny Plates kvot är slut.".to_string()),
            retry_after,
        },
        401 | 403 => UpstreamError::Unauthorized {
            status,
            code: error_detail(body).and_then(|detail| detail.code),
        },
        other => UpstreamError::Status(other),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PANTRY: &str = r#"{
      "pagination": { "limit": 100, "offset": 0, "total": 3 },
      "recipes": [
        { "id": "r1", "title": "Krämig kycklinggryta", "url": "https://example.test/gryta",
          "author": { "name": "Exempelköket" }, "courses": ["main-course", "dinner"],
          "matchedIngredients": ["kycklingfilé"], "missingIngredients": ["grädde", "lök"],
          "coverage": 0.5, "language": "sv" },
        { "id": "r2", "title": "Chokladmousse", "url": "https://example.test/mousse",
          "courses": ["dessert"], "matchedIngredients": [], "missingIngredients": ["choklad"],
          "coverage": 0.1 },
        { "id": "r3", "title": "Laxsallad", "url": "https://example.test/lax",
          "courses": ["lunch"], "matchedIngredients": ["laxfilé"], "missingIngredients": [],
          "coverage": 1 }
      ]
    }"#;

    #[test]
    fn builds_a_swedish_pantry_url_with_encoded_ingredients() {
        let url = pantry_url(
            "https://api.tinyplates.dev/",
            &["kycklingfilé".into(), "lax".into()],
        );

        assert_eq!(
            url,
            "https://api.tinyplates.dev/pantry?ingredients=kycklingfil%C3%A9%2Clax&language=sv&limit=100"
        );
    }

    #[test]
    fn keeps_only_lunch_and_main_course_recipes_in_order() {
        let ideas = parse_pantry(PANTRY).unwrap();

        let titles: Vec<_> = ideas.iter().map(|idea| idea.title.as_str()).collect();
        assert_eq!(titles, ["Krämig kycklinggryta", "Laxsallad"]);
        assert_eq!(ideas[0].source.as_deref(), Some("Exempelköket"));
        assert_eq!(ideas[0].missing_ingredients, ["grädde", "lök"]);
        assert_eq!(ideas[1].source, None);
    }

    #[test]
    fn rejects_a_body_without_recipes() {
        assert!(matches!(
            parse_pantry(r#"{"items": []}"#),
            Err(UpstreamError::BadResponse(_))
        ));
    }

    #[test]
    fn reads_the_quota_message_and_retry_after_from_a_429() {
        let body =
            r#"{"error":{"code":"daily_limit_reached","message":"Daily limit of 50 reached."}}"#;

        assert_eq!(
            classify_failure(429, body, Some("3600".into())),
            UpstreamError::RateLimited {
                message: "Daily limit of 50 reached.".into(),
                retry_after: Some("3600".into()),
            }
        );
    }

    #[test]
    fn classifies_auth_and_other_failures() {
        let body = r#"{"error":{"code":"invalid_api_key","message":"Invalid API key."}}"#;
        assert_eq!(
            classify_failure(401, body, None),
            UpstreamError::Unauthorized {
                status: 401,
                code: Some("invalid_api_key".into())
            }
        );
        assert_eq!(
            classify_failure(403, "not json", None),
            UpstreamError::Unauthorized {
                status: 403,
                code: None
            }
        );
        assert_eq!(
            classify_failure(500, "oops", None),
            UpstreamError::Status(500)
        );
    }
}
