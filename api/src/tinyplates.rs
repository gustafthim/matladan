//! Talking to Tiny Plates' `GET /pantry` (OpenAPI 2.1.0, https://api.tinyplates.dev/openapi.json).

use serde::Deserialize;

use crate::ideas::Idea;
use crate::upstream::UpstreamError;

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
    #[serde(default)]
    ingredients: Vec<RecipeIngredient>,
}

/// One line of the recipe: `name` is the canonical English name, `local_name` the recipe's own.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecipeIngredient {
    name: String,
    local_name: Option<String>,
    ingredient_id: Option<String>,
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
            matched_ingredients: local_names(&recipe.matched_ingredients, &recipe.ingredients),
            missing_ingredients: local_names(&recipe.missing_ingredients, &recipe.ingredients),
            id: recipe.id,
            title: recipe.title,
            url: recipe.url,
            source: recipe.author.map(|author| author.name),
        })
        .collect())
}

/// Tiny Plates names matched and missing ingredients in English even with `language=sv`
/// ("chicken breast"); the recipe's own line knows the Swedish ("kycklingbröst"). A name with no
/// local name stays as it is; two that become the same word are shown once.
fn local_names(names: &[String], ingredients: &[RecipeIngredient]) -> Vec<String> {
    let mut local: Vec<String> = Vec::with_capacity(names.len());
    for name in names {
        let shown = local_name(name, ingredients).unwrap_or(name).to_string();
        if !local.contains(&shown) {
            local.push(shown);
        }
    }
    local
}

fn local_name<'a>(name: &str, ingredients: &'a [RecipeIngredient]) -> Option<&'a str> {
    ingredients
        .iter()
        .find(|line| {
            line.name.eq_ignore_ascii_case(name) || line.ingredient_id.as_deref() == Some(name)
        })
        .and_then(|line| line.local_name.as_deref())
}

fn is_lunchbox(courses: &[String]) -> bool {
    courses
        .iter()
        .any(|course| LUNCHBOX_COURSES.contains(&course.as_str()))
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
    fn names_ingredients_as_the_swedish_recipe_does() {
        let body = r#"{ "recipes": [
          { "id": "r1", "title": "Kycklingwok", "url": "https://example.test/wok", "courses": ["lunch"],
            "matchedIngredients": ["chicken breast", "red onion"],
            "missingIngredients": ["soy-sauce", "ginger", "fresh ginger"],
            "ingredients": [
              { "name": "chicken breast", "localName": "kycklingbröst", "display": "400 g kycklingbröst",
                "original": "400 g kycklingbröst", "optional": false },
              { "name": "red onion", "display": "1 rödlök", "original": "1 rödlök", "optional": false },
              { "name": "soy sauce", "ingredientId": "soy-sauce", "localName": "soja",
                "display": "soja", "original": "soja", "optional": false },
              { "name": "ginger", "localName": "ingefära", "display": "ingefära", "original": "ingefära",
                "optional": false },
              { "name": "fresh ginger", "localName": "ingefära", "display": "ingefära",
                "original": "färsk ingefära", "optional": false }
            ] }
        ] }"#;

        let idea = &parse_pantry(body).unwrap()[0];

        assert_eq!(idea.matched_ingredients, ["kycklingbröst", "red onion"]);
        assert_eq!(idea.missing_ingredients, ["soja", "ingefära"]);
    }

    #[test]
    fn rejects_a_body_without_recipes() {
        assert!(matches!(
            parse_pantry(r#"{"items": []}"#),
            Err(UpstreamError::BadResponse(_))
        ));
    }
}
