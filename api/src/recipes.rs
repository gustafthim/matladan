//! The lunchbox recipes the API serves: everything the list and the recipe view show, and for each
//! ingredient line the pantry names (the store's discounted products) that cover it.

use std::sync::LazyLock;

use serde::Serialize;

use crate::shape;

use crate::tinyplates::{PantryIngredient, PantryRecipe};

/// The whole answer to `GET /recipes`: every lunchbox recipe for the pantry, best covered first.
/// The app searches, filters and pages over it itself, so one cached body serves every view.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecipesResponse {
    pub recipes: Vec<Recipe>,
}

/// One recipe, with Swedish ingredient names. No images: they belong to the recipe's publisher.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recipe {
    pub id: String,
    pub title: String,
    /// The page the recipe came from.
    pub url: String,
    /// The publisher or author's name, when Tiny Plates has one.
    pub source: Option<String>,
    pub description: Option<String>,
    /// As the source wrote it, such as "4 portioner".
    pub servings: Option<String>,
    pub minutes: Minutes,
    pub rating: Option<Rating>,
    pub categories: Vec<String>,
    /// The diets Tiny Plates knows the recipe fits: vegetarian, vegan, pescatarian, glutenFree, dairyFree.
    pub diets: Vec<String>,
    pub matched_ingredients: Vec<String>,
    pub missing_ingredients: Vec<String>,
    pub ingredients: Vec<IngredientLine>,
    pub steps: Vec<Step>,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Minutes {
    pub prep: Option<u64>,
    pub cook: Option<u64>,
    pub total: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Rating {
    pub value: f64,
    pub best: Option<f64>,
    pub count: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IngredientLine {
    /// The line as the recipe shows it, such as "400 g kycklingbröst".
    pub text: String,
    pub group: Option<String>,
    pub note: Option<String>,
    pub optional: bool,
    /// The pantry names that cover this line, empty when the store has no offer for it.
    pub on_sale: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Step {
    pub text: String,
    pub group: Option<String>,
}

/// One name the app sent as its pantry, with Tiny Plates' canonical id when it resolved to one.
#[derive(Debug, Clone, PartialEq)]
pub struct PantryName {
    pub name: String,
    pub id: Option<String>,
}

/// Words this short ("av", "med") say nothing about which product covers a line.
const MIN_MATCH_WORD: usize = 4;

pub fn to_recipe(recipe: PantryRecipe, pantry: &[PantryName]) -> Recipe {
    let (matched, missing) = recount(&recipe, pantry);
    let ingredients = recipe
        .ingredients
        .iter()
        .map(|line| IngredientLine {
            text: line.display.clone().unwrap_or_else(|| line.name.clone()),
            group: line.group.clone(),
            note: line.note.clone(),
            optional: line.optional,
            on_sale: covered_by(line, &recipe.matched_ingredients, pantry),
        })
        .collect();

    Recipe {
        matched_ingredients: local_names(&matched, &recipe.ingredients),
        missing_ingredients: local_names(&missing, &recipe.ingredients),
        ingredients,
        id: recipe.id,
        title: recipe.title,
        url: recipe.url,
        source: recipe.author.map(|author| author.name),
        description: recipe.description,
        servings: recipe.servings.map(|servings| servings.original),
        minutes: Minutes {
            prep: recipe.times.prep.map(|time| minutes(time.seconds)),
            cook: recipe.times.cook.map(|time| minutes(time.seconds)),
            total: recipe.times.total.map(|time| minutes(time.seconds)),
        },
        rating: recipe
            .rating
            .filter(|rating| rating.count > 0)
            .map(|rating| Rating {
                value: rating.value,
                best: rating.best,
                count: rating.count,
            }),
        categories: recipe.categories,
        diets: recipe.dietary.known(),
        steps: recipe
            .instructions
            .into_iter()
            .map(|step| Step {
                text: step.text,
                group: step.group,
            })
            .collect(),
        notes: recipe.notes,
    }
}

fn minutes(seconds: u64) -> u64 {
    seconds.div_ceil(60)
}

/// Tiny Plates names matched and missing ingredients in English even with `language=sv`
/// ("chicken breast"); the recipe's own line knows the Swedish ("kycklingbröst"). A name with no
/// local name stays as it is; two that become the same word are shown once.
fn local_names(names: &[String], lines: &[PantryIngredient]) -> Vec<String> {
    let mut local: Vec<String> = Vec::with_capacity(names.len());
    for name in names {
        let shown = line_for(name, lines)
            .and_then(|line| line.local_name.as_deref())
            .unwrap_or(name)
            .to_string();
        if !local.contains(&shown) {
            local.push(shown);
        }
    }
    local
}

fn line_for<'a>(name: &str, lines: &'a [PantryIngredient]) -> Option<&'a PantryIngredient> {
    lines.iter().find(|line| {
        line.name.eq_ignore_ascii_case(name) || line.ingredient_id.as_deref() == Some(name)
    })
}

/// Tiny Plates' matched and missing names, with a line it matched only by the wrong cut moved to missing:
/// the store has lövbiff on offer, not the nötfärs the recipe needs.
fn recount(recipe: &PantryRecipe, pantry: &[PantryName]) -> (Vec<String>, Vec<String>) {
    let wrong_cut: Vec<&str> = recipe
        .ingredients
        .iter()
        .filter(|line| matched_by_wrong_cut(line, &recipe.matched_ingredients, pantry))
        .map(|line| line.name.as_str())
        .collect();
    let is_wrong_cut = |name: &String| wrong_cut.iter().any(|cut| name.eq_ignore_ascii_case(cut));

    let matched = recipe
        .matched_ingredients
        .iter()
        .filter(|name| !is_wrong_cut(name))
        .cloned()
        .collect();
    let mut missing = recipe.missing_ingredients.clone();
    missing.extend(
        recipe
            .matched_ingredients
            .iter()
            .filter(|name| is_wrong_cut(name))
            .cloned(),
    );
    (matched, missing)
}

/// Which pantry names cover a line Tiny Plates counted as matched. Tiny Plates doesn't say, so this
/// compares canonical ids first ("chicken" covers "chicken-breast"), then the Swedish words
/// ("kyckling" in "kycklingbröst"). Only matched lines are compared, so "chicken" never claims
/// a "chicken-broth" line that the pantry didn't cover; and only the same cut, so lövbiff never claims
/// a nötfärs line.
fn covered_by(line: &PantryIngredient, matched: &[String], pantry: &[PantryName]) -> Vec<String> {
    if !is_matched(line, matched) {
        return Vec::new();
    }
    covering(line, pantry, true)
        .into_iter()
        .map(|entry| entry.name.clone())
        .collect()
}

/// Tiny Plates matched the line, but only a product of another cut would cover it.
fn matched_by_wrong_cut(
    line: &PantryIngredient,
    matched: &[String],
    pantry: &[PantryName],
) -> bool {
    is_matched(line, matched)
        && covering(line, pantry, true).is_empty()
        && !covering(line, pantry, false).is_empty()
}

fn is_matched(line: &PantryIngredient, matched: &[String]) -> bool {
    matched
        .iter()
        .any(|name| name.eq_ignore_ascii_case(&line.name))
}

/// The pantry entries that cover the line: by id where any does, else by its Swedish words. With
/// `same_cut`, mince and whole cuts never cover each other.
fn covering<'a>(
    line: &PantryIngredient,
    pantry: &'a [PantryName],
    same_cut: bool,
) -> Vec<&'a PantryName> {
    let line_mince = line_is_mince(line);
    let candidates: Vec<&PantryName> = pantry
        .iter()
        .filter(|entry| !same_cut || entry_is_mince(entry) == line_mince)
        .collect();

    let by_id: Vec<&PantryName> = candidates
        .iter()
        .copied()
        .filter(|entry| ids_overlap(entry.id.as_deref(), line.ingredient_id.as_deref()))
        .collect();
    if !by_id.is_empty() {
        return by_id;
    }

    let words = line_words(line);
    candidates
        .into_iter()
        .filter(|entry| words_overlap(&entry.name, &words))
        .collect()
}

/// Mince is its own shopping: a recipe that needs nötfärs can't be cooked from lövbiff, nor a stew
/// from mince. Tiny Plates resolves a cut to its animal ("lövbiff" to "beef"), counts "beef" as
/// matching "ground-beef", and "beef" is a run of "ground-beef", so the ids alone let them meet.
/// The Swedish word says it more surely than the id: "nötfärs", "blandfärs", "färs av nöt" (and
/// "färsk", fresh, is not "färs").
fn line_is_mince(line: &PantryIngredient) -> bool {
    [line.local_name.as_deref(), line.display.as_deref()]
        .into_iter()
        .flatten()
        .any(says_mince)
        || id_is_mince(line.ingredient_id.as_deref())
}

fn entry_is_mince(entry: &PantryName) -> bool {
    says_mince(&entry.name) || id_is_mince(entry.id.as_deref())
}

/// A word that ends in "färs": "färs", "nötfärs", "kycklingfärs"; never "färsk" or "färska".
fn says_mince(text: &str) -> bool {
    text.to_lowercase()
        .split(|c: char| !c.is_alphabetic())
        .any(|word| word.ends_with("färs"))
}

/// Tiny Plates' ids for mince: "ground-beef", "mixed-ground-meat", "minced-pork". "ground" alone is not
/// enough: "ground-black-pepper" and "ground-cinnamon" are spices, so it counts only beside a meat.
fn id_is_mince(id: Option<&str>) -> bool {
    id.is_some_and(|id| {
        let parts: Vec<&str> = id.split('-').collect();
        let minced = parts.iter().any(|part| matches!(*part, "mince" | "minced"));
        let ground_meat =
            parts.contains(&"ground") && parts.iter().any(|part| MEATS.contains(part));
        minced || ground_meat
    })
}

const MEATS: &[&str] = &[
    "beef", "pork", "meat", "chicken", "turkey", "lamb", "veal", "elk", "moose", "venison",
];

/// One id is the other or a run of its parts: "chicken" and "chicken-breast", "ground-meat" and
/// "mixed-ground-meat".
fn ids_overlap(a: Option<&str>, b: Option<&str>) -> bool {
    let (Some(a), Some(b)) = (a, b) else {
        return false;
    };
    let a: Vec<&str> = a.split('-').collect();
    let b: Vec<&str> = b.split('-').collect();
    contains_run(&a, &b) || contains_run(&b, &a)
}

fn contains_run(haystack: &[&str], needle: &[&str]) -> bool {
    !needle.is_empty()
        && haystack
            .windows(needle.len())
            .any(|window| window == needle)
}

/// The line's Swedish words, lower-cased: its local name, else what it displays.
fn line_words(line: &PantryIngredient) -> Vec<String> {
    let text = line
        .local_name
        .as_deref()
        .or(line.display.as_deref())
        .unwrap_or_default()
        .to_lowercase();
    text.split(|c: char| !c.is_alphabetic())
        .filter(|word| word.chars().count() >= MIN_MATCH_WORD)
        .map(str::to_owned)
        .collect()
}

/// A long enough word of the product name sits inside a word of the line, or the other way round:
/// "innerfilé av kyckling" covers "kycklingbröst", "laxfilé" covers "lax" only if "lax" were long enough.
fn words_overlap(pantry_name: &str, line_words: &[String]) -> bool {
    pantry_name
        .split(' ')
        .filter(|word| word.chars().count() >= MIN_MATCH_WORD)
        .any(|word| {
            line_words
                .iter()
                .any(|line_word| line_word.contains(word) || word.contains(line_word.as_str()))
        })
}

/// The fingerprint of the shape of `RecipesResponse` (`shape.rs`), from one recipe with every field filled
/// in, computed once per isolate. It goes into the recipes' cache key, so a slot whose code sends other
/// fields never serves a body cached by the other slot.
pub fn response_shape() -> &'static str {
    static SHAPE: LazyLock<String> = LazyLock::new(|| {
        let body = serde_json::to_value(full_response()).expect("a recipes response serializes");
        shape::fingerprint(&body)
    });
    &SHAPE
}

fn full_response() -> RecipesResponse {
    let text = || "x".to_owned();
    RecipesResponse {
        recipes: vec![Recipe {
            id: text(),
            title: text(),
            url: text(),
            source: Some(text()),
            description: Some(text()),
            servings: Some(text()),
            minutes: Minutes {
                prep: Some(1),
                cook: Some(1),
                total: Some(1),
            },
            rating: Some(Rating {
                value: 1.0,
                best: Some(1.0),
                count: 1,
            }),
            categories: vec![text()],
            diets: vec![text()],
            matched_ingredients: vec![text()],
            missing_ingredients: vec![text()],
            ingredients: vec![IngredientLine {
                text: text(),
                group: Some(text()),
                note: Some(text()),
                optional: false,
                on_sale: vec![text()],
            }],
            steps: vec![Step {
                text: text(),
                group: Some(text()),
            }],
            notes: vec![text()],
        }],
    }
}

#[cfg(test)]
mod tests {

    #[test]
    fn the_response_shape_reaches_every_nested_field_and_stays_put() {
        let paths = shape::key_paths(&serde_json::to_value(full_response()).unwrap());
        for path in [
            "recipes[].rating.count",
            "recipes[].minutes.total",
            "recipes[].ingredients[].onSale",
            "recipes[].steps[].group",
        ] {
            assert!(
                paths.iter().any(|p| p == path),
                "{path} missing from {paths:?}"
            );
        }
        assert_eq!(response_shape(), response_shape());
        assert_eq!(response_shape().len(), 8);
    }
    use super::*;
    use crate::tinyplates::parse_pantry;

    fn pantry(entries: &[(&str, Option<&str>)]) -> Vec<PantryName> {
        entries
            .iter()
            .map(|(name, id)| PantryName {
                name: (*name).into(),
                id: id.map(str::to_owned),
            })
            .collect()
    }

    const WOK: &str = r#"{ "recipes": [
      { "id": "r1", "title": "Kycklingwok", "url": "https://example.test/wok", "courses": ["lunch"],
        "author": { "name": "Exempelköket" }, "description": "Snabb wok.",
        "servings": { "original": "4 portioner", "quantity": 4 },
        "times": { "prep": { "seconds": 600 }, "total": { "seconds": 1530 } },
        "rating": { "value": 4.5, "best": 5, "count": 12 },
        "categories": ["Middag", "Kyckling"],
        "dietary": { "glutenFree": true, "vegetarian": false },
        "matchedIngredients": ["chicken breast", "red onion"],
        "missingIngredients": ["soy-sauce", "ginger", "fresh ginger"],
        "ingredients": [
          { "name": "chicken breast", "ingredientId": "chicken-breast", "localName": "kycklingbröst",
            "display": "400 g kycklingbröst", "original": "400 g kycklingbröst", "optional": false },
          { "name": "red onion", "ingredientId": "red-onion", "display": "1 rödlök", "original": "1 rödlök",
            "optional": false },
          { "name": "soy sauce", "ingredientId": "soy-sauce", "localName": "soja", "display": "2 msk soja",
            "original": "2 msk soja", "optional": false, "group": "Sås" },
          { "name": "ginger", "localName": "ingefära", "display": "ingefära", "original": "ingefära",
            "optional": true, "note": "efter smak" },
          { "name": "fresh ginger", "localName": "ingefära", "display": "ingefära",
            "original": "färsk ingefära", "optional": false }
        ],
        "instructions": [
          { "step": 1, "text": "Skär kycklingen i bitar." },
          { "step": 2, "text": "Woka allt.", "group": "Wok" }
        ],
        "notes": ["Går att frysa."] }
    ] }"#;

    fn wok(pantry: &[PantryName]) -> Recipe {
        let mut recipes = parse_pantry(WOK).unwrap();
        to_recipe(recipes.remove(0), pantry)
    }

    #[test]
    fn names_ingredients_as_the_swedish_recipe_does() {
        let recipe = wok(&[]);

        assert_eq!(recipe.matched_ingredients, ["kycklingbröst", "red onion"]);
        assert_eq!(recipe.missing_ingredients, ["soja", "ingefära"]);
    }

    #[test]
    fn keeps_what_the_recipe_view_shows() {
        let recipe = wok(&[]);

        assert_eq!(recipe.source.as_deref(), Some("Exempelköket"));
        assert_eq!(recipe.servings.as_deref(), Some("4 portioner"));
        assert_eq!(
            recipe.minutes,
            Minutes {
                prep: Some(10),
                cook: None,
                total: Some(26)
            }
        );
        assert_eq!(recipe.rating.as_ref().map(|rating| rating.count), Some(12));
        assert_eq!(recipe.diets, ["glutenFree"]);
        assert_eq!(recipe.ingredients[0].text, "400 g kycklingbröst");
        assert_eq!(recipe.ingredients[2].group.as_deref(), Some("Sås"));
        assert_eq!(recipe.ingredients[3].note.as_deref(), Some("efter smak"));
        assert!(recipe.ingredients[3].optional);
        assert_eq!(recipe.steps[1].text, "Woka allt.");
        assert_eq!(recipe.steps[1].group.as_deref(), Some("Wok"));
        assert_eq!(recipe.notes, ["Går att frysa."]);
    }

    #[test]
    fn a_resolved_id_finds_the_product_that_covers_a_line() {
        let recipe = wok(&pantry(&[
            ("innerfilé", Some("chicken")),
            ("rödlök", Some("red-onion")),
            ("soja", Some("soy-sauce")),
        ]));

        assert_eq!(recipe.ingredients[0].on_sale, ["innerfilé"]);
        assert_eq!(recipe.ingredients[1].on_sale, ["rödlök"]);
        // Soy sauce is a missing ingredient, so no offer covers it.
        assert!(recipe.ingredients[2].on_sale.is_empty());
    }

    #[test]
    fn without_ids_the_swedish_words_find_the_product() {
        let recipe = wok(&pantry(&[
            ("innerfilé av kyckling", None),
            ("blandfärs", None),
        ]));

        assert_eq!(recipe.ingredients[0].on_sale, ["innerfilé av kyckling"]);
        assert!(recipe.ingredients[1].on_sale.is_empty());
    }

    // The owner's case at ICA: "500 g nötfärs" showed "Lövbiff Färsk ca 500g Hacksta Köttdisk", which the
    // app cleans to "lövbiff" and Tiny Plates resolves to its animal.
    const MINCE: &str = r#"{ "recipes": [
      { "id": "r2", "title": "Tacos", "url": "https://example.test/tacos", "courses": ["main-course"],
        "matchedIngredients": ["ground beef", "beef", "coriander"],
        "missingIngredients": ["tortilla"],
        "ingredients": [
          { "name": "ground beef", "ingredientId": "ground-beef", "localName": "nötfärs",
            "display": "500 g nötfärs", "original": "500 g nötfärs", "optional": false },
          { "name": "beef", "ingredientId": "beef", "localName": "nötkött",
            "display": "400 g nötkött i bitar", "original": "400 g nötkött i bitar", "optional": false },
          { "name": "coriander", "display": "1 kruka färsk koriander",
            "original": "1 kruka färsk koriander", "optional": false },
          { "name": "tortilla", "ingredientId": "tortilla", "localName": "tortillabröd",
            "display": "8 tortillabröd", "original": "8 tortillabröd", "optional": false }
        ] }
    ] }"#;

    fn tacos(pantry: &[PantryName]) -> Recipe {
        let mut recipes = parse_pantry(MINCE).unwrap();
        to_recipe(recipes.remove(0), pantry)
    }

    #[test]
    fn a_whole_cut_never_covers_mince() {
        for cut in ["lövbiff", "entrecôte", "rostbiff"] {
            let recipe = tacos(&pantry(&[(cut, Some("beef"))]));

            assert!(
                recipe.ingredients[0].on_sale.is_empty(),
                "{cut} covered nötfärs"
            );
            assert_eq!(recipe.ingredients[1].on_sale, [cut]);
        }
    }

    #[test]
    fn mince_never_covers_a_whole_cut() {
        let recipe = tacos(&pantry(&[("nötfärs", Some("ground-beef"))]));

        assert_eq!(recipe.ingredients[0].on_sale, ["nötfärs"]);
        assert!(recipe.ingredients[1].on_sale.is_empty());
    }

    #[test]
    fn a_line_matched_only_by_another_cut_is_missing() {
        let recipe = tacos(&pantry(&[("lövbiff", Some("beef"))]));

        assert!(!recipe.matched_ingredients.contains(&"nötfärs".to_string()));
        assert!(recipe.missing_ingredients.contains(&"nötfärs".to_string()));
        assert!(recipe.matched_ingredients.contains(&"nötkött".to_string()));
    }

    #[test]
    fn mince_named_either_way_covers_mince() {
        // "Nötfärs 12% 500g" cleans to "nötfärs"; "Färs av nöt" may resolve to the animal alone.
        let by_id = tacos(&pantry(&[
            ("nötfärs", Some("ground-beef")),
            ("färs av nöt", Some("beef")),
        ]));
        let by_words = tacos(&pantry(&[("färs av nöt", None)]));

        assert_eq!(by_id.ingredients[0].on_sale, ["nötfärs", "färs av nöt"]);
        assert_eq!(by_words.ingredients[0].on_sale, ["färs av nöt"]);
        assert!(by_id.matched_ingredients.contains(&"nötfärs".to_string()));
    }

    #[test]
    fn fresh_is_not_mince() {
        // Without ids "färs" sits inside "färsk", but fresh coriander is no mince.
        let recipe = tacos(&pantry(&[("färs av nöt", None)]));

        assert!(recipe.ingredients[2].on_sale.is_empty());
    }

    #[test]
    fn tells_mince_by_word_and_id() {
        assert!(says_mince("Blandfärs"));
        assert!(says_mince("färs av nöt"));
        assert!(!says_mince("lövbiff färsk"));
        assert!(!says_mince("färska örter"));
        assert!(id_is_mince(Some("mixed-ground-meat")));
        assert!(!id_is_mince(Some("beef")));
        assert!(!id_is_mince(Some("ground-black-pepper")));
        assert!(!id_is_mince(Some("ground-cinnamon")));
        assert!(!id_is_mince(None));
    }

    #[test]
    fn ids_overlap_on_whole_parts_only() {
        assert!(ids_overlap(Some("chicken"), Some("chicken-breast")));
        assert!(ids_overlap(Some("mixed-ground-meat"), Some("ground-meat")));
        assert!(!ids_overlap(Some("chick"), Some("chicken-breast")));
        assert!(!ids_overlap(None, Some("chicken")));
    }

    #[test]
    fn an_unrated_recipe_has_no_rating() {
        let body = WOK.replace(r#""count": 12"#, r#""count": 0"#);
        let mut recipes = parse_pantry(&body).unwrap();

        assert_eq!(to_recipe(recipes.remove(0), &[]).rating, None);
    }
}
