//! Prints `web/src/generated/lookup.ts`: the TypeScript types of the lookup service's answers.
//! Run after changing `src/answer.rs`, `Measure`, `Tool` or `Support`:
//!   cargo run -p classivar-api --features ts --example lookup_types > web/src/generated/lookup.ts

use classivar_api::answer::{GeneLink, LookupFailed, LookupFound, LookupItem, Submission};
use classivar_core::rules::GroupCount;
use classivar_sources::{GroupHemizygotes, HemizygoteCounts, Measure, PopulationCounts, Support, Tool};
use ts_rs::{Config, TS};

fn print_type<T: TS>(cfg: &Config) {
    if let Some(docs) = T::docs() {
        print!("{docs}");
    }
    println!("export {}\n", T::decl(cfg));
}

fn main() {
    let cfg = &Config::new().with_large_int("number");
    println!("// Generated from the Rust types by crates/classivar-api/examples/lookup_types.rs. Do not edit.");
    println!("import type {{ ClassKey, Condition, GeneDecision, Inheritance, VariantIdentity }} from './engine';\n");
    print_type::<Tool>(cfg);
    print_type::<Measure>(cfg);
    print_type::<GroupCount>(cfg);
    print_type::<GroupHemizygotes>(cfg);
    print_type::<HemizygoteCounts>(cfg);
    print_type::<PopulationCounts>(cfg);
    print_type::<Support>(cfg);
    print_type::<GeneLink>(cfg);
    print_type::<Submission>(cfg);
    print_type::<LookupItem>(cfg);
    print_type::<LookupFound>(cfg);
    print_type::<LookupFailed>(cfg);
}
