//! Matlådan's recipe API: turns a store's discounted ingredients into lunchbox ideas from Tiny Plates.
//!
//! The modules hold the logic and are tested natively; `worker_entry` wires them to Cloudflare Workers.

pub mod cors;
pub mod errors;
pub mod ideas;
pub mod query;
pub mod tinyplates;

#[cfg(target_arch = "wasm32")]
mod worker_entry;
