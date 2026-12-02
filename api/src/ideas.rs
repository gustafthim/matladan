//! The lunchbox ideas the API serves, and paging over them.

use serde::{Deserialize, Serialize};

pub const PAGE_SIZE: usize = 10;

/// One recipe idea, trimmed to what the list shows. No images: they belong to the recipe's publisher.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Idea {
    pub id: String,
    pub title: String,
    /// The page the recipe came from.
    pub url: String,
    /// The publisher or author's name, when Tiny Plates has one.
    pub source: Option<String>,
    pub matched_ingredients: Vec<String>,
    pub missing_ingredients: Vec<String>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IdeasPage<'a> {
    pub recipes: &'a [Idea],
    pub page: usize,
    pub page_size: usize,
    pub total: usize,
    pub has_more: bool,
}

/// `page` is 1-based; a page past the end is empty rather than an error.
pub fn page_of(ideas: &[Idea], page: usize, page_size: usize) -> IdeasPage<'_> {
    let start = page
        .saturating_sub(1)
        .saturating_mul(page_size)
        .min(ideas.len());
    let end = start.saturating_add(page_size).min(ideas.len());
    IdeasPage {
        recipes: &ideas[start..end],
        page,
        page_size,
        total: ideas.len(),
        has_more: end < ideas.len(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ideas(count: usize) -> Vec<Idea> {
        (1..=count)
            .map(|n| Idea {
                id: n.to_string(),
                title: format!("Recept {n}"),
                url: format!("https://example.test/{n}"),
                source: None,
                matched_ingredients: vec![],
                missing_ingredients: vec![],
            })
            .collect()
    }

    fn ids<'a>(page: &IdeasPage<'a>) -> Vec<&'a str> {
        page.recipes.iter().map(|idea| idea.id.as_str()).collect()
    }

    #[test]
    fn pages_through_the_list() {
        let all = ideas(23);

        let first = page_of(&all, 1, 10);
        assert_eq!(
            ids(&first),
            (1..=10).map(|n| n.to_string()).collect::<Vec<_>>()
        );
        assert!(first.has_more);

        let last = page_of(&all, 3, 10);
        assert_eq!(ids(&last), ["21", "22", "23"]);
        assert!(!last.has_more);
        assert_eq!(last.total, 23);
    }

    #[test]
    fn a_page_past_the_end_is_empty() {
        let all = ideas(5);
        let page = page_of(&all, 4, 10);

        assert!(page.recipes.is_empty());
        assert!(!page.has_more);
    }

    #[test]
    fn a_huge_page_number_does_not_overflow() {
        let all = ideas(5);

        assert!(page_of(&all, usize::MAX, 10).recipes.is_empty());
    }

    #[test]
    fn serializes_in_camel_case() {
        let all = ideas(1);
        let json = serde_json::to_value(page_of(&all, 1, 10)).unwrap();

        assert_eq!(json["pageSize"], 10);
        assert_eq!(json["hasMore"], false);
        assert!(json["recipes"][0]["matchedIngredients"].is_array());
    }
}
