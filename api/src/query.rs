//! Parsing `GET /recipes?ingredients=…`.

/// Tiny Plates' `/pantry` takes 1 to 20 ingredients.
pub const MAX_INGREDIENTS: usize = 20;

#[derive(Debug, PartialEq, Eq)]
pub struct RecipeQuery {
    /// Lower-cased, de-duplicated and sorted, so the same pantry always shares one cache entry.
    pub ingredients: Vec<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum QueryError {
    MissingIngredients,
    TooManyIngredients(usize),
}

impl QueryError {
    pub fn message(&self) -> String {
        match self {
            Self::MissingIngredients => "Ange minst en ingrediens i `ingredients`.".to_string(),
            Self::TooManyIngredients(count) => {
                format!("Högst {MAX_INGREDIENTS} ingredienser per anrop, fick {count}.")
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
        for (key, value) in pairs {
            if key.as_ref() == "ingredients" {
                ingredients.extend(split_ingredients(value.as_ref()));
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
        Ok(Self { ingredients })
    }

    /// The key the response for this pantry is cached under, with the fingerprint of the response's shape
    /// (`recipes::response_shape`): both deploy slots share the cache, and each finds only bodies of its own
    /// shape. Bump the version for a change in meaning that keeps the fields.
    pub fn cache_key(&self, shape: &str) -> String {
        format!("pantry:v4:{shape}:{}", self.ingredients.join(","))
    }
}

fn split_ingredients(raw: &str) -> impl Iterator<Item = String> + '_ {
    raw.split(',')
        .map(letters_only)
        .filter(|name| !name.is_empty())
}

/// Only the letters of a name, lower-cased, one space between words. Tiny Plates answered 400
/// invalid_parameter to "oxjärpar gräddsås fryst/1 port", and digits or punctuation name no ingredient.
pub fn letters_only(name: &str) -> String {
    name.split(|c: char| !c.is_alphabetic())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(pairs: &[(&str, &str)]) -> Result<RecipeQuery, QueryError> {
        RecipeQuery::parse(pairs.iter().copied())
    }

    #[test]
    fn normalizes_ingredients() {
        let query = parse(&[("ingredients", " Laxfilé ,kycklingfilé,,laxfilé ")]).unwrap();

        assert_eq!(query.ingredients, ["kycklingfilé", "laxfilé"]);
    }

    #[test]
    fn keeps_only_the_letters_tiny_plates_accepts() {
        let query = parse(&[(
            "ingredients",
            "Oxjärpar  Gräddsås Fryst/1 port, 100% Basmati,7",
        )])
        .unwrap();

        assert_eq!(
            query.ingredients,
            ["basmati", "oxjärpar gräddsås fryst port"]
        );
    }

    #[test]
    fn same_pantry_in_any_order_shares_a_cache_key() {
        let a = parse(&[("ingredients", "lax,kyckling")]).unwrap();
        let b = parse(&[("ingredients", "Kyckling, lax")]).unwrap();

        assert_eq!(a.cache_key("0a1b2c3d"), b.cache_key("0a1b2c3d"));
        assert_eq!(a.cache_key("0a1b2c3d"), "pantry:v4:0a1b2c3d:kyckling,lax");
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
        // Letters only: digits are stripped, so "vara1" and "vara2" would be one ingredient.
        let many = (b'a'..=b'u')
            .map(|letter| format!("vara{}", char::from(letter)))
            .collect::<Vec<_>>()
            .join(",");

        assert_eq!(
            parse(&[("ingredients", &many)]),
            Err(QueryError::TooManyIngredients(21))
        );
    }
}
