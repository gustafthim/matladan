//! Primat (https://primat.nu/api/v3) through the API: the key is a secret (`primat_live_`), which Primat
//! says belongs on a server, so the app asks the API and the API asks Primat. Bodies pass through as
//! Primat sent them, and they are cached, so a store someone already opened costs no Primat rows.

pub const DEFAULT_BASE_URL: &str = "https://primat.nu/api/v3";

/// Store lookups are free on every Primat plan; the register changes rarely.
pub const STORES_CACHE_KEY: &str = "primat:stores:v1";
pub const STORES_TTL_SECONDS: u64 = 24 * 60 * 60;

/// Campaign rows count toward the key's rows/day, and a large store's week takes ten pages of them;
/// campaigns change at most daily, and the app drops an offer whose last day has passed itself.
pub const OFFERS_TTL_SECONDS: u64 = 24 * 60 * 60;

/// Keeps a cache key (prefix, store and cursor) inside KV's 512-byte limit.
const MAX_CURSOR_LEN: usize = 400;

pub fn stores_url(base_url: &str) -> String {
    format!("{}/stores", base_url.trim_end_matches('/'))
}

/// `GET /offers?stores=chain:id[&cursor=…]`: one page of one store's campaign rows.
#[derive(Debug, PartialEq, Eq)]
pub struct OffersQuery {
    /// One `chain:store_id` pair, as Primat's `stores` parameter takes it.
    pub store: String,
    /// Primat's opaque `next_cursor` from the page before.
    pub cursor: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum OffersQueryError {
    MissingStore,
    InvalidStore(String),
    InvalidCursor,
}

impl OffersQueryError {
    pub fn message(&self) -> String {
        match self {
            Self::MissingStore => "Ange en butik i `stores`, till exempel willys:2149.".to_string(),
            Self::InvalidStore(raw) => {
                format!("`stores` ska vara en butik på formen kedja:id, fick \"{raw}\".")
            }
            Self::InvalidCursor => "`cursor` är inte en giltig sidmarkör från Primat.".to_string(),
        }
    }
}

impl OffersQuery {
    pub fn parse<K, V>(pairs: impl IntoIterator<Item = (K, V)>) -> Result<Self, OffersQueryError>
    where
        K: AsRef<str>,
        V: AsRef<str>,
    {
        let mut store = None;
        let mut cursor = None;
        for (key, value) in pairs {
            match key.as_ref() {
                "stores" => store = Some(value.as_ref().trim().to_string()),
                "cursor" => cursor = Some(value.as_ref().to_string()),
                _ => {}
            }
        }

        let store = store
            .filter(|store| !store.is_empty())
            .ok_or(OffersQueryError::MissingStore)?;
        if !is_store_key(&store) {
            return Err(OffersQueryError::InvalidStore(store));
        }
        let cursor = match cursor.filter(|cursor| !cursor.is_empty()) {
            Some(cursor) if !is_cursor(&cursor) => return Err(OffersQueryError::InvalidCursor),
            cursor => cursor,
        };
        Ok(Self { store, cursor })
    }

    pub fn url(&self, base_url: &str) -> String {
        let mut url = format!(
            "{}/prices?stores={}&offers=1",
            base_url.trim_end_matches('/'),
            urlencoding::encode(&self.store),
        );
        if let Some(cursor) = &self.cursor {
            url.push_str("&cursor=");
            url.push_str(&urlencoding::encode(cursor));
        }
        url
    }

    pub fn cache_key(&self) -> String {
        format!(
            "primat:offers:v1:{}:{}",
            self.store,
            self.cursor.as_deref().unwrap_or("-")
        )
    }
}

/// `chain:store_id`, such as `willys:2149`: Primat's chains are lower-case words.
fn is_store_key(raw: &str) -> bool {
    let Some((chain, id)) = raw.split_once(':') else {
        return false;
    };
    let chain_ok = (1..=20).contains(&chain.len()) && chain.bytes().all(|b| b.is_ascii_lowercase());
    let id_ok = (1..=40).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    chain_ok && id_ok
}

fn is_cursor(raw: &str) -> bool {
    raw.len() <= MAX_CURSOR_LEN && raw.bytes().all(|b| b.is_ascii_graphic())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(pairs: &[(&str, &str)]) -> Result<OffersQuery, OffersQueryError> {
        OffersQuery::parse(pairs.iter().copied())
    }

    #[test]
    fn builds_the_stores_url() {
        assert_eq!(
            stores_url("https://primat.nu/api/v3/"),
            "https://primat.nu/api/v3/stores"
        );
    }

    #[test]
    fn asks_primat_for_one_stores_campaign_rows() {
        let first = parse(&[("stores", " willys:2149 ")]).unwrap();
        let next = parse(&[("stores", "willys:2149"), ("cursor", "eyJwIjoxfQ==")]).unwrap();

        assert_eq!(
            first.url(DEFAULT_BASE_URL),
            "https://primat.nu/api/v3/prices?stores=willys%3A2149&offers=1"
        );
        assert_eq!(
            next.url(DEFAULT_BASE_URL),
            "https://primat.nu/api/v3/prices?stores=willys%3A2149&offers=1&cursor=eyJwIjoxfQ%3D%3D"
        );
    }

    #[test]
    fn caches_each_store_and_page_on_its_own() {
        let first = parse(&[("stores", "willys:2149"), ("cursor", "")]).unwrap();
        let next = parse(&[("stores", "willys:2149"), ("cursor", "c2")]).unwrap();

        assert_eq!(first.cache_key(), "primat:offers:v1:willys:2149:-");
        assert_eq!(next.cache_key(), "primat:offers:v1:willys:2149:c2");
    }

    #[test]
    fn takes_exactly_one_well_formed_store() {
        assert_eq!(parse(&[]), Err(OffersQueryError::MissingStore));
        for bad in [
            "willys",
            "willys:",
            ":2149",
            "Willys:2149",
            "willys:2149,ica:1",
            "willys:21 49",
        ] {
            assert_eq!(
                parse(&[("stores", bad)]),
                Err(OffersQueryError::InvalidStore(bad.to_string())),
            );
        }
    }

    #[test]
    fn rejects_a_cursor_that_primat_cannot_have_sent() {
        let long = "c".repeat(MAX_CURSOR_LEN + 1);
        for bad in ["has space", long.as_str()] {
            assert_eq!(
                parse(&[("stores", "willys:2149"), ("cursor", bad)]),
                Err(OffersQueryError::InvalidCursor),
            );
        }
    }
}
