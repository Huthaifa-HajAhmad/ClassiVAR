//! The guided review's panels: the page, its rows, the optional fact questions and the step strip.

// The glob brings the panels' shared prelude (Workbench, Div, caption, ...); children
// also read the sibling `focus` module through it as `super::focus`.
use super::*;

mod concepts;
mod facts;
pub(super) mod next_step;
pub(super) mod page;
pub(super) mod row;
mod strip;
