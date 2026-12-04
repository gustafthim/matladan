//! Matlådan's API: lunchbox recipes from Tiny Plates for a store's discounted ingredients, and Primat's
//! stores and offers through a server, since Primat's key is a secret.
//! It also takes the visitors' feedback on the shopping (`POST /feedback`) into KV.
//!
//! The modules hold the logic and are tested natively; `worker_entry` wires them to Cloudflare Workers.

pub mod cors;
pub mod errors;
pub mod feedback;
pub mod primat;
pub mod query;
pub mod recipes;
pub mod shape;
pub mod tinyplates;
pub mod upstream;

#[cfg(target_arch = "wasm32")]
mod worker_entry;
