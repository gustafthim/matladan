//! Matlådan's API: lunchbox ideas from Tiny Plates for a store's discounted ingredients, and Primat's
//! stores and offers through a server, since Primat's key is a secret.
//!
//! The modules hold the logic and are tested natively; `worker_entry` wires them to Cloudflare Workers.

pub mod cors;
pub mod errors;
pub mod ideas;
pub mod primat;
pub mod query;
pub mod tinyplates;
pub mod upstream;

#[cfg(target_arch = "wasm32")]
mod worker_entry;
