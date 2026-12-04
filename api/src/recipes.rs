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

/// Tiny Plates' matched and missing names, with a line it matched only to another product moved to missing:
/// the store has lövbiff on offer, not the nötfärs the recipe needs; chicken, not the chicken broth.
fn recount(recipe: &PantryRecipe, pantry: &[PantryName]) -> (Vec<String>, Vec<String>) {
    let other_product: Vec<&str> = recipe
        .ingredients
        .iter()
        .filter(|line| matched_by_other_product(line, &recipe.matched_ingredients, pantry))
        .map(|line| line.name.as_str())
        .collect();
    let is_other = |name: &String| {
        other_product
            .iter()
            .any(|line| name.eq_ignore_ascii_case(line))
    };

    let (moved, matched): (Vec<String>, Vec<String>) = recipe
        .matched_ingredients
        .iter()
        .cloned()
        .partition(is_other);
    let mut missing = recipe.missing_ingredients.clone();
    missing.extend(moved);
    (matched, missing)
}

/// Which pantry names cover a line Tiny Plates counted as matched: the same product (`covering`). Only
/// matched lines are compared, so nothing claims a line the pantry didn't cover.
fn covered_by(line: &PantryIngredient, matched: &[String], pantry: &[PantryName]) -> Vec<String> {
    if !is_matched(line, matched) {
        return Vec::new();
    }
    covering(line, pantry)
        .into_iter()
        .map(|entry| entry.name.clone())
        .collect()
}

/// Tiny Plates matched the line, but no pantry entry is the same product, only one that shares a name
/// with it: what Tiny Plates went by was another product.
fn matched_by_other_product(
    line: &PantryIngredient,
    matched: &[String],
    pantry: &[PantryName],
) -> bool {
    is_matched(line, matched)
        && covering(line, pantry).is_empty()
        && pantry.iter().any(|entry| resembles(entry, line))
}

fn is_matched(line: &PantryIngredient, matched: &[String]) -> bool {
    matched
        .iter()
        .any(|name| name.eq_ignore_ascii_case(&line.name))
}

/// The pantry entries that are the same product as the line, so that the shopping list's cheapest pick
/// only ever chooses among them: the same cut (mince or not), then by id where any entry matches by id,
/// else by the Swedish words.
fn covering<'a>(line: &PantryIngredient, pantry: &'a [PantryName]) -> Vec<&'a PantryName> {
    let line_mince = line_is_mince(line);
    let same_cut: Vec<&PantryName> = pantry
        .iter()
        .filter(|entry| entry_is_mince(entry) == line_mince)
        .collect();

    let by_id: Vec<&PantryName> = same_cut
        .iter()
        .copied()
        .filter(|entry| ids_same_product(entry.id.as_deref(), line.ingredient_id.as_deref()))
        .collect();
    if !by_id.is_empty() {
        return by_id;
    }

    let words = line_words(line);
    same_cut
        .into_iter()
        .filter(|entry| words_same_product(&entry.name, &words))
        .collect()
}

/// What Tiny Plates' own matching may have gone by: ids that share a run of parts, or a long enough word
/// inside another, either way round. Never a reason to cover a line; only the sign that a matched line no
/// entry covers was matched to another product ("chicken" for "chicken-broth", "potatis" for "sötpotatis").
fn resembles(entry: &PantryName, line: &PantryIngredient) -> bool {
    ids_share_a_run(entry.id.as_deref(), line.ingredient_id.as_deref())
        || words_share_letters(&entry.name, &line_words(line))
}

/// Mince is its own shopping: a recipe that needs nötfärs can't be cooked from lövbiff, nor a stew
/// from mince. Tiny Plates resolves a cut to its animal ("lövbiff" to "beef"), counts "beef" as
/// matching "ground-beef", and "beef" is the head of "ground-beef", so the ids alone let them meet.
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

/// Tiny Plates' ids put the product last, as Swedish compounds do: "tomato-paste" is a paste, "new-potato"
/// a potato. So two ids are the same product when they are equal or the shorter is the tail of the longer
/// ("potato" and "new-potato", "ground-meat" and "mixed-ground-meat"), never a leading run ("chicken" and
/// "chicken-broth"). A cut after the animal is not the head: "chicken-breast" is chicken. Mince is told
/// apart by `line_is_mince`, so "beef" and "ground-beef" meet here and part there.
fn ids_same_product(a: Option<&str>, b: Option<&str>) -> bool {
    let (Some(a), Some(b)) = (a, b) else {
        return false;
    };
    let a: Vec<&str> = a.split('-').collect();
    let b: Vec<&str> = b.split('-').collect();
    let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };

    let headed = long.ends_with(&short) || without_cuts(&long).ends_with(&short);
    headed
        && !OTHER_PRODUCT_IDS
            .iter()
            .any(|other| long.ends_with(other) && other.len() > short.len())
}

/// The id without the cuts it ends in: "chicken-breast-fillet" is "chicken". One part always stays.
fn without_cuts<'a>(parts: &'a [&'a str]) -> &'a [&'a str] {
    let mut end = parts.len();
    while end > 1 && is_cut(parts[end - 1]) {
        end -= 1;
    }
    &parts[..end]
}

fn is_cut(part: &str) -> bool {
    CUTS.contains(&part)
        || part
            .strip_suffix('s')
            .is_some_and(|one| CUTS.contains(&one))
}

/// A piece of the animal, or of a garlic bulb: it says which piece, not what the product is.
const CUTS: &[&str] = &[
    "breast",
    "thigh",
    "fillet",
    "filet",
    "wing",
    "drumstick",
    "leg",
    "loin",
    "tenderloin",
    "chop",
    "steak",
    "cutlet",
    "clove",
];

/// Ids whose head is a product's but which are another product: neither covers the other.
const OTHER_PRODUCT_IDS: &[&[&str]] = &[
    // A root of its own, sweet and orange; no potato recipe is cooked from it.
    &["sweet", "potato"],
    // Coconut, with no dairy in them.
    &["coconut", "milk"],
    &["coconut", "cream"],
    // A spread of peanuts, not butter to fry in.
    &["peanut", "butter"],
    // Spice blends: a recipe's "pepper" is ground black pepper.
    &["lemon", "pepper"],
    &["cayenne", "pepper"],
    // Soured or set into another product, sold on another shelf.
    &["sour", "cream"],
    &["cream", "cheese"],
    // The vegetable, paprika in Swedish; a recipe's "pepper" is the spice.
    &["bell", "pepper"],
    // Plant drinks, not the cow's milk a recipe means.
    &["oat", "milk"],
    &["almond", "milk"],
    &["soy", "milk"],
    // Icing sugar, not granulated.
    &["powdered", "sugar"],
    &["icing", "sugar"],
];

/// The ids share a run of parts, either way round: "chicken" and "chicken-broth". Only `resembles` asks.
fn ids_share_a_run(a: Option<&str>, b: Option<&str>) -> bool {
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

/// The line's Swedish words: its local name, else what it displays.
fn line_words(line: &PantryIngredient) -> Vec<String> {
    let text = line
        .local_name
        .as_deref()
        .or(line.display.as_deref())
        .unwrap_or_default();
    match_words(text)
}

/// The words of a name long enough to say which product it is, lower-cased.
fn match_words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphabetic())
        .filter(|word| word.chars().count() >= MIN_MATCH_WORD)
        .map(str::to_owned)
        .collect()
}

/// A word of the product name is the same product as a word of the line (`words_same`): "färskpotatis"
/// covers "potatis", "innerfilé av kyckling" covers "kycklingbröst".
fn words_same_product(pantry_name: &str, line_words: &[String]) -> bool {
    match_words(pantry_name).iter().any(|word| {
        line_words
            .iter()
            .any(|line_word| words_same(word, line_word))
    })
}

/// A Swedish compound puts its head last: a sötpotatis is a potatis, a kycklingbuljong a buljong. So two
/// words are the same product when they are equal or the shorter is the tail of the longer ("potatis" and
/// "färskpotatis"), never its start ("kyckling" and "kycklingbuljong", "smör" and "smördeg"). A cut after
/// the animal is not the head: "kycklingbröst" is kyckling, "vitlöksklyfta" vitlök.
fn words_same(a: &str, b: &str) -> bool {
    let (short, long) = if a.chars().count() <= b.chars().count() {
        (a, b)
    } else {
        (b, a)
    };

    let headed = long.ends_with(short) || stems(long).iter().any(|stem| stem.ends_with(short));
    headed
        && !OTHER_PRODUCT_WORDS
            .iter()
            .any(|other| long.ends_with(other) && other.len() > short.len())
}

/// The word without the cuts it ends in, with and without a linking "s": "kycklinglårfilé" gives
/// "kyckling", "vitlöksklyftor" gives "vitlöks" and "vitlök". None for a word that ends in no cut.
fn stems(word: &str) -> Vec<&str> {
    let mut stem = word;
    while let Some(shorter) = CUT_WORDS
        .iter()
        .find_map(|cut| stem.strip_suffix(cut).filter(|rest| !rest.is_empty()))
    {
        stem = shorter;
    }
    if stem == word {
        return Vec::new();
    }
    let unlinked = stem.strip_suffix('s').filter(|rest| !rest.is_empty());
    [Some(stem), unlinked].into_iter().flatten().collect()
}

/// `CUTS` as they end a Swedish compound: "kycklingbröst", "fläskfilé", "vitlöksklyfta".
const CUT_WORDS: &[&str] = &[
    "innerfilé",
    "filé",
    "bröst",
    "lår",
    "vingar",
    "klubbor",
    "kotletter",
    "kotlett",
    "karré",
    "klyftor",
    "klyfta",
];

/// Words whose head is a product's but which are another product: neither covers the other.
const OTHER_PRODUCT_WORDS: &[&str] = &[
    // A root of its own, sweet and orange; no potatis recipe is cooked from it.
    "sötpotatis",
    // Coconut, with no dairy in them.
    "kokosmjölk",
    "kokosgrädde",
    // A spread of peanuts, not butter to fry in.
    "jordnötssmör",
    // Breadcrumbs and crispbread: no recipe that needs bröd is made with them.
    "ströbröd",
    "knäckebröd",
    // A spice blend and a chili powder: a recipe's "peppar" is black pepper.
    "citronpeppar",
    "cayennepeppar",
    // Chickpeas, not the green peas "ärtor" means; sugar snaps are eaten whole, pod and all.
    "kikärtor",
    "kikärter",
    "sockerärtor",
    // Plant drinks: a recipe that needs mjölk means cow's milk, which they don't stand in for in a sauce.
    "havremjölk",
    "mandelmjölk",
    "sojamjölk",
    // Icing sugar, not the granulated socker a recipe means.
    "florsocker",
    // Pickled: a recipe that needs gurka means a fresh one.
    "saltgurka",
];

/// A long enough word of the product name sits inside a word of the line, or the other way round:
/// "kyckling" and "kycklingbuljong". Only `resembles` asks.
fn words_share_letters(pantry_name: &str, line_words: &[String]) -> bool {
    match_words(pantry_name).iter().any(|word| {
        line_words
            .iter()
            .any(|line_word| line_word.contains(word.as_str()) || word.contains(line_word.as_str()))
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
    fn ids_are_the_same_product_by_their_head() {
        for (a, b) in [
            ("chicken", "chicken"),
            ("chicken", "chicken-breast"),
            ("chicken", "chicken-thighs"),
            ("chicken", "chicken-breast-fillet"),
            ("garlic", "garlic-clove"),
            ("mixed-ground-meat", "ground-meat"),
            ("potato", "new-potato"),
            ("onion", "red-onion"),
            ("pepper", "black-pepper"),
            // The same product by id; `line_is_mince` parts them.
            ("beef", "ground-beef"),
        ] {
            assert!(ids_same_product(Some(a), Some(b)), "{a} and {b}");
            assert!(ids_same_product(Some(b), Some(a)), "{b} and {a}");
        }
    }

    #[test]
    fn ids_with_another_head_or_named_as_another_product_differ() {
        for (a, b) in [
            // A leading run is not the head.
            ("chicken", "chicken-broth"),
            ("chicken", "chicken-stock"),
            ("beef", "beef-stock"),
            ("tomato", "tomato-paste"),
            ("corn", "corn-starch"),
            ("rice", "rice-vinegar"),
            ("rice", "rice-noodles"),
            ("onion", "onion-powder"),
            ("garlic", "garlic-powder"),
            // The head agrees, the product doesn't.
            ("potato", "sweet-potato"),
            ("milk", "coconut-milk"),
            ("cream", "coconut-cream"),
            ("butter", "peanut-butter"),
            ("cream", "sour-cream"),
            ("cheese", "cream-cheese"),
            ("pepper", "bell-pepper"),
            ("pepper", "lemon-pepper"),
            ("pepper", "cayenne-pepper"),
            ("milk", "oat-milk"),
            ("milk", "almond-milk"),
            ("sugar", "powdered-sugar"),
            // Neither is the other's head.
            ("bell-pepper", "black-pepper"),
            ("chicken-thigh", "chicken-breast"),
            ("chick", "chicken-breast"),
        ] {
            assert!(!ids_same_product(Some(a), Some(b)), "{a} and {b}");
            assert!(!ids_same_product(Some(b), Some(a)), "{b} and {a}");
        }
        assert!(!ids_same_product(None, Some("chicken")));
    }

    #[test]
    fn words_are_the_same_product_by_their_head() {
        for (a, b) in [
            ("potatis", "potatis"),
            ("potatis", "färskpotatis"),
            ("potatis", "mandelpotatis"),
            ("kyckling", "kycklingbröst"),
            ("kyckling", "kycklinglårfilé"),
            ("vitlök", "vitlöksklyftor"),
            ("färs", "nötfärs"),
            ("peppar", "svartpeppar"),
            ("grädde", "vispgrädde"),
            ("tomat", "körsbärstomat"),
        ] {
            assert!(words_same(a, b), "{a} and {b}");
            assert!(words_same(b, a), "{b} and {a}");
        }
    }

    #[test]
    fn words_with_another_head_or_named_as_another_product_differ() {
        for (a, b) in [
            // The start of a compound is not its head.
            ("kyckling", "kycklingbuljong"),
            ("kyckling", "kycklingfond"),
            ("tomat", "tomatpuré"),
            ("tomat", "tomatketchup"),
            ("smör", "smördeg"),
            ("pasta", "pastasås"),
            ("majs", "majsstärkelse"),
            ("citron", "citronpeppar"),
            ("chili", "chilisås"),
            // The head agrees, the product doesn't.
            ("potatis", "sötpotatis"),
            ("mjölk", "kokosmjölk"),
            ("grädde", "kokosgrädde"),
            ("smör", "jordnötssmör"),
            ("bröd", "ströbröd"),
            ("bröd", "knäckebröd"),
            ("peppar", "citronpeppar"),
            ("peppar", "cayennepeppar"),
            ("ärtor", "kikärtor"),
            ("ärtor", "sockerärtor"),
            ("mjölk", "havremjölk"),
            ("mjölk", "mandelmjölk"),
            ("socker", "florsocker"),
            ("gurka", "saltgurka"),
            // Neither is the other's head.
            ("peppar", "paprika"),
            ("kycklingbröst", "kycklinglår"),
            ("nötfärs", "blandfärs"),
        ] {
            assert!(!words_same(a, b), "{a} and {b}");
            assert!(!words_same(b, a), "{b} and {a}");
        }
    }

    // Tiny Plates matched every line, as it may when the store has potatis on offer and "potato" is a run
    // of "sweet-potato", or "chicken" one of "chicken-broth".
    const SOUP: &str = r#"{ "recipes": [
      { "id": "r3", "title": "Kycklingsoppa", "url": "https://example.test/soppa", "courses": ["lunch"],
        "matchedIngredients": ["potato", "sweet potato", "chicken broth", "chicken", "garlic clove"],
        "missingIngredients": ["leek"],
        "ingredients": [
          { "name": "potato", "ingredientId": "potato", "localName": "potatis",
            "display": "600 g potatis", "optional": false },
          { "name": "sweet potato", "ingredientId": "sweet-potato", "localName": "sötpotatis",
            "display": "1 sötpotatis", "optional": false },
          { "name": "chicken broth", "ingredientId": "chicken-broth", "localName": "kycklingbuljong",
            "display": "1 l kycklingbuljong", "optional": false },
          { "name": "chicken", "ingredientId": "chicken", "localName": "kyckling",
            "display": "1 hel kyckling", "optional": false },
          { "name": "garlic clove", "ingredientId": "garlic-clove", "display": "2 vitlöksklyftor",
            "optional": false },
          { "name": "leek", "ingredientId": "leek", "localName": "purjolök", "display": "1 purjolök",
            "optional": false }
        ] }
    ] }"#;

    fn soup(pantry: &[PantryName]) -> Recipe {
        let mut recipes = parse_pantry(SOUP).unwrap();
        to_recipe(recipes.remove(0), pantry)
    }

    /// The pantry as it would be resolved, and as it would be with no ids, where only the words decide.
    fn with_and_without_ids(entries: &[(&str, &str)]) -> [Vec<PantryName>; 2] {
        let resolved: Vec<(&str, Option<&str>)> = entries
            .iter()
            .map(|(name, id)| (*name, Some(*id)))
            .collect();
        let bare: Vec<(&str, Option<&str>)> =
            entries.iter().map(|(name, _)| (*name, None)).collect();
        [pantry(&resolved), pantry(&bare)]
    }

    #[test]
    fn only_potatis_covers_a_potatis_line_beside_sotpotatis() {
        for offers in with_and_without_ids(&[("potatis", "potato"), ("sötpotatis", "sweet-potato")])
        {
            let recipe = soup(&offers);

            assert_eq!(recipe.ingredients[0].on_sale, ["potatis"]);
            assert_eq!(recipe.ingredients[1].on_sale, ["sötpotatis"]);
        }
    }

    #[test]
    fn a_compound_with_the_same_head_covers_the_line() {
        for offers in with_and_without_ids(&[("färskpotatis", "new-potato")]) {
            assert_eq!(soup(&offers).ingredients[0].on_sale, ["färskpotatis"]);
        }
    }

    #[test]
    fn a_line_matched_only_by_another_product_is_missing() {
        for offers in with_and_without_ids(&[("potatis", "potato"), ("kyckling", "chicken")]) {
            let recipe = soup(&offers);

            // Potatis is no sötpotatis, kyckling no kycklingbuljong.
            assert!(recipe.ingredients[1].on_sale.is_empty());
            assert!(recipe.ingredients[2].on_sale.is_empty());
            assert_eq!(
                recipe.matched_ingredients,
                ["potatis", "kyckling", "garlic clove"]
            );
            assert_eq!(
                recipe.missing_ingredients,
                ["purjolök", "sötpotatis", "kycklingbuljong"]
            );
        }
    }

    #[test]
    fn a_cut_still_covers_its_animal_and_a_clove_its_garlic() {
        for offers in
            with_and_without_ids(&[("kycklingbröst", "chicken-breast"), ("vitlök", "garlic")])
        {
            let recipe = soup(&offers);

            assert_eq!(recipe.ingredients[3].on_sale, ["kycklingbröst"]);
            assert_eq!(recipe.ingredients[4].on_sale, ["vitlök"]);
        }
    }

    #[test]
    fn an_unrated_recipe_has_no_rating() {
        let body = WOK.replace(r#""count": 12"#, r#""count": 0"#);
        let mut recipes = parse_pantry(&body).unwrap();

        assert_eq!(to_recipe(recipes.remove(0), &[]).rating, None);
    }
}
