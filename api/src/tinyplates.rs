//! Talking to Tiny Plates' `GET /pantry` and `GET /ingredients/resolve`
//! (OpenAPI 2.1.0, https://api.tinyplates.dev/openapi.json).

use serde::Deserialize;

use crate::query::letters_only;
use crate::recipes::PantryName;
use crate::upstream::UpstreamError;

pub const DEFAULT_BASE_URL: &str = "https://api.tinyplates.dev";

/// One call fetches the most `/pantry` serves (it caps `limit` at 100); the app searches and pages
/// over the cached result itself, so neither costs extra Tiny Plates requests.
pub const FETCH_LIMIT: usize = 100;

/// The courses that make a lunchbox, from Tiny Plates' closed course vocabulary.
const LUNCHBOX_COURSES: [&str; 2] = ["lunch", "main-course"];

pub fn pantry_url(base_url: &str, ingredients: &[String]) -> String {
    let ingredients = urlencoding::encode(&ingredients.join(",")).into_owned();
    format!(
        "{}/pantry?ingredients={ingredients}&language=sv&limit={FETCH_LIMIT}",
        base_url.trim_end_matches('/'),
    )
}

/// What to ask /pantry for: each name's canonical id where it has one, else the name, each once
/// ("penne rigate" and "pasta penne rigate" can both be penne).
pub fn pantry_terms(pantry: &[PantryName]) -> Vec<String> {
    let mut terms: Vec<String> = Vec::with_capacity(pantry.len());
    for entry in pantry {
        let term = entry.id.as_ref().unwrap_or(&entry.name);
        if !terms.contains(term) {
            terms.push(term.clone());
        }
    }
    terms
}

pub fn resolve_url(base_url: &str, names: &[String]) -> String {
    let names = urlencoding::encode(&names.join(",")).into_owned();
    format!(
        "{}/ingredients/resolve?names={names}",
        base_url.trim_end_matches('/')
    )
}

#[derive(Deserialize)]
struct PantryResponse {
    recipes: Vec<PantryRecipe>,
}

/// The fields of `PantryRecipe` the app uses; every optional one defaults, so a sparse recipe parses.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PantryRecipe {
    pub id: String,
    pub title: String,
    pub url: String,
    pub author: Option<Author>,
    pub description: Option<String>,
    pub servings: Option<Servings>,
    #[serde(default)]
    pub times: Times,
    pub rating: Option<UpstreamRating>,
    #[serde(default)]
    pub courses: Vec<String>,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub dietary: Dietary,
    #[serde(default)]
    pub matched_ingredients: Vec<String>,
    #[serde(default)]
    pub missing_ingredients: Vec<String>,
    #[serde(default)]
    pub ingredients: Vec<PantryIngredient>,
    #[serde(default)]
    pub instructions: Vec<Instruction>,
    #[serde(default)]
    pub notes: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct Author {
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct Servings {
    pub original: String,
}

#[derive(Debug, Default, Deserialize)]
pub struct Times {
    pub prep: Option<Duration>,
    pub cook: Option<Duration>,
    pub total: Option<Duration>,
}

#[derive(Debug, Deserialize)]
pub struct Duration {
    pub seconds: u64,
}

#[derive(Debug, Deserialize)]
pub struct UpstreamRating {
    pub value: f64,
    pub best: Option<f64>,
    pub count: u64,
}

/// "A declared flag wins; a missing flag is unknown, and false is a known no."
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Dietary {
    pub vegetarian: Option<bool>,
    pub vegan: Option<bool>,
    pub pescatarian: Option<bool>,
    pub gluten_free: Option<bool>,
    pub dairy_free: Option<bool>,
}

impl Dietary {
    /// The diets known to fit, by their Tiny Plates names.
    pub fn known(&self) -> Vec<String> {
        [
            ("vegetarian", self.vegetarian),
            ("vegan", self.vegan),
            ("pescatarian", self.pescatarian),
            ("glutenFree", self.gluten_free),
            ("dairyFree", self.dairy_free),
        ]
        .into_iter()
        .filter(|(_, fits)| *fits == Some(true))
        .map(|(diet, _)| diet.to_owned())
        .collect()
    }
}

/// One line of the recipe: `name` is the canonical English name, `local_name` the recipe's own.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PantryIngredient {
    pub name: String,
    pub local_name: Option<String>,
    pub ingredient_id: Option<String>,
    pub display: Option<String>,
    pub group: Option<String>,
    pub note: Option<String>,
    #[serde(default)]
    pub optional: bool,
}

#[derive(Debug, Deserialize)]
pub struct Instruction {
    pub text: String,
    pub group: Option<String>,
}

/// The lunch and main-course recipes, in Tiny Plates' order (best covered first).
pub fn parse_pantry(body: &str) -> Result<Vec<PantryRecipe>, UpstreamError> {
    let response: PantryResponse = serde_json::from_str(body).map_err(|error| {
        UpstreamError::BadResponse(format!("Oväntat svar från Tiny Plates: {error}"))
    })?;

    Ok(response
        .recipes
        .into_iter()
        .filter(|recipe| is_lunchbox(&recipe.courses))
        .collect())
}

fn is_lunchbox(courses: &[String]) -> bool {
    courses
        .iter()
        .any(|course| LUNCHBOX_COURSES.contains(&course.as_str()))
}

#[derive(Deserialize)]
struct ResolveResponse {
    ingredients: Vec<Resolved>,
}

#[derive(Deserialize)]
struct Resolved {
    id: String,
    /// "The name as it was sent, normalized."
    query: String,
}

/// The pantry with each name's canonical id; a name Tiny Plates didn't resolve keeps none.
pub fn parse_resolved(body: &str, names: &[String]) -> Result<Vec<PantryName>, UpstreamError> {
    let response: ResolveResponse = serde_json::from_str(body).map_err(|error| {
        UpstreamError::BadResponse(format!("Oväntat svar från Tiny Plates: {error}"))
    })?;

    Ok(names
        .iter()
        .map(|name| PantryName {
            name: name.clone(),
            id: response
                .ingredients
                .iter()
                .find(|resolved| letters_only(&resolved.query) == *name)
                .map(|resolved| resolved.id.clone()),
        })
        .collect())
}

/// The pantry without ids, for when `/ingredients/resolve` failed: offers are then found by name only.
pub fn unresolved(names: &[String]) -> Vec<PantryName> {
    names
        .iter()
        .map(|name| PantryName {
            name: name.clone(),
            id: None,
        })
        .collect()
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
    fn builds_a_resolve_url_for_the_pantry() {
        let url = resolve_url(
            "https://api.tinyplates.dev",
            &["blandfärs".into(), "lax".into()],
        );

        assert_eq!(
            url,
            "https://api.tinyplates.dev/ingredients/resolve?names=blandf%C3%A4rs%2Clax"
        );
    }

    #[test]
    fn asks_the_pantry_by_id_where_one_resolved_each_once() {
        let pantry = [
            PantryName {
                name: "penne rigate".into(),
                id: Some("penne".into()),
            },
            PantryName {
                name: "kryddkorv kolbasz".into(),
                id: None,
            },
            PantryName {
                name: "pasta penne rigate".into(),
                id: Some("penne".into()),
            },
            PantryName {
                name: "kotlett benfri".into(),
                id: Some("pork-chop".into()),
            },
        ];

        assert_eq!(
            pantry_terms(&pantry),
            ["penne", "kryddkorv kolbasz", "pork-chop"]
        );
    }

    #[test]
    fn keeps_only_lunch_and_main_course_recipes_in_order() {
        let recipes = parse_pantry(PANTRY).unwrap();

        let titles: Vec<_> = recipes.iter().map(|recipe| recipe.title.as_str()).collect();
        assert_eq!(titles, ["Krämig kycklinggryta", "Laxsallad"]);
    }

    #[test]
    fn rejects_a_body_without_recipes() {
        assert!(matches!(
            parse_pantry(r#"{"items": []}"#),
            Err(UpstreamError::BadResponse(_))
        ));
    }

    #[test]
    fn pairs_each_pantry_name_with_its_resolved_id() {
        let body = r#"{ "ingredients": [
            { "id": "ground-meat", "name": "ground meat", "query": "Blandfärs" },
            { "id": "salmon", "name": "salmon", "query": "lax" }
          ], "unknown": ["oxjärpar"] }"#;
        let names = ["blandfärs".to_string(), "lax".into(), "oxjärpar".into()];

        let pantry = parse_resolved(body, &names).unwrap();

        let ids: Vec<_> = pantry.iter().map(|entry| entry.id.as_deref()).collect();
        assert_eq!(ids, [Some("ground-meat"), Some("salmon"), None]);
    }
}
