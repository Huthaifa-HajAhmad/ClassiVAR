//! Score every expert-panel classification in the ERepo snapshot with the
//! built-in rules and print the agreement, in Markdown.
//!
//! `cargo run -p classivar-core --example erepo_benchmark > docs/review/BENCHMARK-erepo.md`

use std::collections::BTreeMap;

use classivar_core::RuleSet;
use classivar_core::benchmark::{Outcome, Summary, outcome, parse_met, parse_snapshot, summarize};

const SNAPSHOT: &str = include_str!("../tests/data/erepo-2026-11-21.tsv");

fn print_independent_metrics(s: &Summary) {
    let pct_ev = |n: usize| 100.0 * n as f64 / s.with_evidence as f64;
    let pct_sc = |n: usize| 100.0 * n as f64 / s.scorable as f64;
    println!("## Independent measurements\n");
    println!(
        "Of {} rows, {} have no met criteria. Of the {} with evidence, {} could be scored and {} could not.\n",
        s.total_rows, s.no_evidence, s.with_evidence, s.scorable, s.unreadable
    );
    println!("| Metric | Rows | With evidence ({}) | Scorable ({}) |", s.with_evidence, s.scorable);
    println!("|---|---|---|---|");
    for (label, count) in [
        ("Final class matches the panel", s.final_agrees),
        ("Extended 2015 table matches the panel", s.table_agrees),
        ("Final class withheld", s.withheld),
        ("Withheld and table agrees", s.withheld_table_agrees),
        ("Withheld and table disagrees", s.withheld_residual),
        ("Either method agrees (98% minimum)", s.combined_agree),
    ] {
        println!("| {label} | {count} | {:.2}% | {:.2}% |", pct_ev(count), pct_sc(count));
    }
    println!(
        "\nThe two methods can agree on the same row. A table match can also occur when the engine withholds its final class. The combined percentage is not the final classification agreement.\n"
    );
}

fn main() {
    let rules = RuleSet::builtin().expect("valid built-in rules");
    let rows = parse_snapshot(SNAPSHOT).expect("a readable snapshot");
    let summary = summarize(rules, &rows);
    let mut differ: BTreeMap<(String, String), usize> = BTreeMap::new();
    let mut unreadable: BTreeMap<String, usize> = BTreeMap::new();
    for row in &rows {
        match outcome(rules, row) {
            Outcome::Differs | Outcome::Withheld | Outcome::TableAgrees => {
                let got = parse_met(rules, &row.met)
                    .ok()
                    .and_then(|a| rules.assess_as(&a, classivar_core::Counting::AsRecorded).ok())
                    .map_or("?".to_string(), |a| a.class().map_or("withheld".into(), |c| c.short().to_string()));
                *differ.entry((row.class.short().to_string(), got)).or_default() += 1;
            }
            Outcome::Unreadable => {
                let why = parse_met(rules, &row.met).err().unwrap_or_else(|| "not scorable".into());
                *unreadable.entry(why).or_default() += 1;
            }
            _ => {}
        }
    }
    println!("# ERepo benchmark: rules {} v{}\n", rules.meta.id, rules.meta.version);
    println!(
        "{} expert-panel classifications (ClinGen Evidence Repository export of 2026-11-21, retracted rows removed), each scored from the panel's own met criteria, as recorded.\n",
        summary.total_rows
    );
    print_independent_metrics(&summary);
    print_outcomes(&summary);
    println!("\n## All differences between the final class and the panel\n\n| Panel | Engine | Rows |\n|---|---|---|");
    let mut pairs: Vec<_> = differ.into_iter().collect();
    pairs.sort_by_key(|pair| std::cmp::Reverse(pair.1));
    for ((panel, engine), count) in pairs {
        println!("| {panel} | {engine} | {count} |");
    }
    println!("\n## Rows the rules cannot read\n\n| Reason | Rows |\n|---|---|");
    for (why, count) in unreadable {
        println!("| {why} | {count} |");
    }
}

fn print_outcomes(summary: &Summary) {
    let n = summary.total_rows as f64;
    let pct_all = |k: usize| 100.0 * k as f64 / n;
    println!("## Combined outcomes (all {} rows)\n", summary.total_rows);
    println!("| Outcome | Rows | Share of all rows ({}) |\n|---|---|---|", summary.total_rows);
    for (key, count) in [
        ("Final class agrees", summary.points_agree),
        ("Only the table agrees", summary.table_only_agree),
        ("No evidence", summary.no_evidence),
        ("Withheld and table disagrees", summary.withheld_residual),
        ("Neither method agrees, class shown", summary.differs),
        ("Unreadable", summary.unreadable),
    ] {
        println!("| {key} | {count} | {:.1}% |", pct_all(count));
    }
}
