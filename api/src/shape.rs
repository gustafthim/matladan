//! The shape of a JSON body: every key path in it, sorted, and a short fingerprint of them.
//!
//! The two deploy slots share one KV cache, and a recipe body is cached as this code sends it. So its key
//! carries the fingerprint of the body's shape: a slot whose code sends other fields finds other keys, and
//! never hands an app a body of a shape it was not built for.

use serde_json::Value;
use sha2::{Digest, Sha256};

/// Every key path in `value`, sorted, such as `recipes[].ingredients[].onSale`. An array counts by the
/// keys of its elements, so the number of elements doesn't change the shape.
pub fn key_paths(value: &Value) -> Vec<String> {
    let mut paths = Vec::new();
    collect(value, "", &mut paths);
    paths.sort();
    paths.dedup();
    paths
}

fn collect(value: &Value, at: &str, paths: &mut Vec<String>) {
    match value {
        Value::Object(fields) => {
            for (key, field) in fields {
                let path = if at.is_empty() {
                    key.clone()
                } else {
                    format!("{at}.{key}")
                };
                collect(field, &path, paths);
                paths.push(path);
            }
        }
        Value::Array(elements) => {
            let path = format!("{at}[]");
            for element in elements {
                collect(element, &path, paths);
            }
        }
        _ => {}
    }
}

/// The first 8 hex digits of the SHA-256 of the key paths: short enough for a cache key, and two shapes
/// sharing one would need a collision in 32 bits between two versions of this code.
pub fn fingerprint(value: &Value) -> String {
    let digest = Sha256::digest(key_paths(value).join("\n"));
    digest
        .iter()
        .take(4)
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lists_nested_keys_and_array_elements_once() {
        let body = json!({ "recipes": [{ "id": "a", "steps": [{ "text": "x" }] }, { "id": "b", "steps": [] }] });
        assert_eq!(
            key_paths(&body),
            [
                "recipes",
                "recipes[].id",
                "recipes[].steps",
                "recipes[].steps[].text"
            ]
        );
    }

    #[test]
    fn the_values_and_their_number_leave_the_fingerprint_alone() {
        let one = json!({ "recipes": [{ "id": "a", "title": "Wok" }] });
        let two =
            json!({ "recipes": [{ "id": "b", "title": "Soppa" }, { "id": "c", "title": "Lax" }] });
        assert_eq!(fingerprint(&one), fingerprint(&two));
        assert_eq!(fingerprint(&one).len(), 8);
    }

    #[test]
    fn a_new_or_renamed_field_changes_it() {
        let before = json!({ "recipes": [{ "id": "a", "title": "Wok" }] });
        let added = json!({ "recipes": [{ "id": "a", "title": "Wok", "image": null }] });
        let renamed = json!({ "recipes": [{ "id": "a", "name": "Wok" }] });
        assert_ne!(fingerprint(&before), fingerprint(&added));
        assert_ne!(fingerprint(&before), fingerprint(&renamed));
    }
}
