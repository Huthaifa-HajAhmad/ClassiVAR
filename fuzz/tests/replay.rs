//! Runs the fuzz entry points on stable Rust, with no libFuzzer, so every
//! `cargo test` checks them on Windows and Linux alike. Each seed file runs
//! as it is, then random small edits of the seeds run too. The edits use a
//! fixed random seed, so a failure happens on the same input every time.

use std::fs;
use std::path::Path;

use classivar_fuzz::{case_json, rule_toml, variant_notation};

const RANDOM_SEED: u64 = 0x00C1_A551_F0A2_2025;
const CASE_ROUNDS: usize = 2_000;
const RULE_ROUNDS: usize = 300;
const VARIANT_ROUNDS: usize = 5_000;

const RULES: &[u8] = include_bytes!("../../rules/acmg-amp-points.toml");

/// xorshift64*: a small generator with a fixed sequence, so no crate is needed.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    fn below(&mut self, n: usize) -> usize {
        (self.next() % n as u64) as usize
    }
}

/// One to eight edits: overwrite, insert, delete or cut. Bytes are printable
/// ASCII, so most edited files are still text and reach the parser.
fn mutate(rng: &mut Rng, seed: &[u8]) -> Vec<u8> {
    let mut out = seed.to_vec();
    for _ in 0..=rng.below(8) {
        let at = rng.below(out.len() + 1);
        let byte = b' ' + rng.below(95) as u8;
        match rng.below(4) {
            0 if at < out.len() => out[at] = byte,
            1 => out.insert(at, byte),
            2 if at < out.len() => {
                out.remove(at);
            }
            3 => out.truncate(at),
            _ => {}
        }
    }
    out
}

/// Every seed file in `fuzz/corpus/<target>/`, in name order so runs repeat.
fn corpus(target: &str) -> Vec<Vec<u8>> {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("corpus").join(target);
    let mut paths: Vec<_> = fs::read_dir(&dir)
        .unwrap_or_else(|e| panic!("cannot read {}: {e}", dir.display()))
        .map(|entry| entry.expect("a readable corpus entry").path())
        .filter(|path| path.is_file())
        .collect();
    paths.sort();
    paths.iter().map(|path| fs::read(path).expect("a readable seed file")).collect()
}

/// Runs every seed as it is, then `rounds` edited seeds. Returns how many
/// inputs the entry point accepted, so a test can show that edits still reach
/// the code past its first check.
fn replay(seeds: &[Vec<u8>], rounds: usize, entry: fn(&[u8]) -> bool) -> usize {
    let mut accepted: usize = seeds.iter().filter(|seed| entry(seed)).count();
    let mut rng = Rng(RANDOM_SEED);
    for _ in 0..rounds {
        let seed = &seeds[rng.below(seeds.len())];
        accepted += usize::from(entry(&mutate(&mut rng, seed)));
    }
    accepted
}

#[test]
fn case_seed_is_a_case_that_opens() {
    assert!(corpus("case_json").iter().any(|seed| case_json(seed)), "no seed case opens, so the replay tests nothing");
}

#[test]
fn edited_case_files_never_panic_and_some_still_open() {
    let accepted = replay(&corpus("case_json"), CASE_ROUNDS, case_json);
    assert!(accepted > 0, "no edited case file opened: the edits never reach past the first check");
}

#[test]
fn rule_seed_is_a_rule_file_that_parses() {
    assert!(rule_toml(RULES), "the shipped rule file must pass the rule parser");
}

#[test]
fn edited_rule_files_never_panic_and_some_still_parse() {
    let accepted = replay(&[RULES.to_vec()], RULE_ROUNDS, rule_toml);
    assert!(accepted > 0, "no edited rule file parsed: the edits never reach past the first check");
}

#[test]
fn edited_variant_text_never_panics_and_some_still_parses() {
    let accepted = replay(&corpus("variant_notation"), VARIANT_ROUNDS, variant_notation);
    assert!(accepted > 0, "no edited variant text parsed: the edits never reach past the first check");
}
