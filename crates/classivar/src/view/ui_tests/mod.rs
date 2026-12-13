//! Tests that draw the real window in GPUI's headless test platform. See window.rs.

mod case;
#[cfg(debug_assertions)]
mod dev;
mod focus;
mod guided;
mod guided_keys;
mod keys;
mod layout;
mod polish;
mod settings;
mod stale;
mod window;
