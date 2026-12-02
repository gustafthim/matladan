//! Parsing `GET /recipes?ingredients=…&page=…`.

/// Tiny Plates' `/pantry` takes 1 to 20 ingredients.
pub const MAX_INGREDIENTS: usize = 20;

#[derive(Debug, PartialEq, Eq)]
pub struct RecipeQuery {
    /// Lower-cased, de-duplicated and sorted, so the same pantry always shares one cache entry.
    pub ingredients: Vec<String>,
    /// 1-based.
    pub page: usize,
}

#[derive(Debug, PartialEq, Eq)]
pub enum QueryError {
    MissingIngredients,
    TooManyIngredients(usize),
    InvalidPage(String),
}

impl QueryError {
    pub fn message(&self) -> String {
        match self {
            Self::MissingIngredients => "Ange minst en ingrediens i `ingredients`.".to_string(),
            Self::TooManyIngredients(count) => {
                format!("Högst {MAX_INGREDIENTS} ingredienser per anrop, fick {count}.")
            }
            Self::InvalidPage(raw) => {
                format!("`page` måste vara ett heltal från 1, fick \"{raw}\".")
            }
        }
    }
}

impl RecipeQuery {
    pub fn parse<K, V>(pairs: impl IntoIterator<Item = (K, V)>) -> Result<Self, QueryError>
    where
        K: AsRef<str>,
        V: AsRef<str>,
    {
        let mut ingredients = Vec::new();
        let mut page = 1;
        for (key, value) in pairs {
            match key.as_ref() {
                "ingredients" => ingredients.extend(split_ingredients(value.as_ref())),
                "page" => page = parse_page(value.as_ref())?,
                _ => {}
            }
        }

        ingredients.sort();
        ingredients.dedup();
        if ingredients.is_empty() {
            return Err(QueryError::MissingIngredients);
        }
        if ingredients.len() > MAX_INGREDIENTS {
            return Err(QueryError::TooManyIngredients(ingredients.len()));
        }
        Ok(Self { ingredients, page })
    }

    /// The key the filtered ideas for this pantry are cached under, whatever the page.
    pub fn cache_key(&self) -> String {
        format!("pantry:v1:{}", self.ingredients.join(","))
    }
}

fn split_ingredients(raw: &str) -> impl Iterator<Item = String> + '_ {
    raw.split(',')
        .map(|name| name.trim().to_lowercase())
        .filter(|name| !name.is_empty())
}

fn parse_page(raw: &str) -> Result<usize, QueryError> {
    match raw.trim().parse::<usize>() {
        Ok(page) if page >= 1 => Ok(page),
        _ => Err(QueryError::InvalidPage(raw.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(pairs: &[(&str, &str)]) -> Result<RecipeQuery, QueryError> {
        RecipeQuery::parse(pairs.iter().copied())
    }

    #[test]
    fn normalizes_ingredients_and_defaults_to_page_one() {
        let query = parse(&[("ingredients", " Laxfilé ,kycklingfilé,,laxfilé ")]).unwrap();

        assert_eq!(query.ingredients, ["kycklingfilé", "laxfilé"]);
        assert_eq!(query.page, 1);
    }

    #[test]
    fn same_pantry_in_any_order_shares_a_cache_key() {
        let a = parse(&[("ingredients", "lax,kyckling")]).unwrap();
        let b = parse(&[("ingredients", "Kyckling, lax"), ("page", "3")]).unwrap();

        assert_eq!(a.cache_key(), b.cache_key());
        assert_eq!(a.cache_key(), "pantry:v1:kyckling,lax");
    }

    #[test]
    fn rejects_a_missing_or_blank_pantry() {
        assert_eq!(parse(&[]), Err(QueryError::MissingIngredients));
        assert_eq!(
            parse(&[("ingredients", " , ")]),
            Err(QueryError::MissingIngredients)
        );
    }

    #[test]
    fn rejects_more_than_twenty_ingredients() {
        let many = (1..=21)
            .map(|n| format!("vara{n}"))
            .collect::<Vec<_>>()
            .join(",");

        assert_eq!(
            parse(&[("ingredients", &many)]),
            Err(QueryError::TooManyIngredients(21))
        );
    }

    #[test]
    fn rejects_a_page_that_is_not_a_positive_integer() {
        for bad in ["0", "-1", "två", ""] {
            assert_eq!(
                parse(&[("ingredients", "lax"), ("page", bad)]),
                Err(QueryError::InvalidPage(bad.to_string())),
            );
        }
    }
}
