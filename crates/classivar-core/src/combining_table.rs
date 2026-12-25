//! The ACMG/AMP 2015 combining table (Richards et al., Table 5), with three later
//! additions. The rows are data in the rule file (`[[combining_table]]`), where a
//! reviewer signs them; the comments there say why each addition is made. This file
//! holds what a row is, which rows the evidence meets, and what a row still needs.
//!
//! Each row names the evidence it needs. Keeping the rows as a list, instead of
//! one long condition, lets the screen show which row the evidence meets. A test
//! compares the built-in rows with the conditions the engine used before, over
//! every combination of counts.

pub mod explain;

use serde::{Deserialize, Deserializer};

use crate::assess::Item;
use crate::model::{Class, Direction, Strength};

/// "At least this many criteria of this strength."
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Need {
    pub strength: Strength,
    pub at_least: usize,
}

/// One row of the table: evidence on one side that gives a class.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TableRow {
    pub class: Class,
    /// Every need must be met for the row to apply. Listed strongest first.
    #[serde(deserialize_with = "read_needs")]
    pub needs: Vec<Need>,
    /// Who added the row, for the rows that are not in the 2015 paper.
    pub added_by: Option<String>,
    pub source: String,
    /// True when the row goes further than its source.
    #[serde(default)]
    pub program_choice: bool,
}

/// Reads `{ strong = 1, moderate = 2 }`. A strength that is written twice or misspelled is an error.
fn read_needs<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<Need>, D::Error> {
    #[derive(Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Written {
        stand_alone: Option<usize>,
        very_strong: Option<usize>,
        strong: Option<usize>,
        moderate: Option<usize>,
        supporting: Option<usize>,
    }
    let written = Written::deserialize(deserializer)?;
    let strongest_first = [
        (Strength::StandAlone, written.stand_alone),
        (Strength::VeryStrong, written.very_strong),
        (Strength::Strong, written.strong),
        (Strength::Moderate, written.moderate),
        (Strength::Supporting, written.supporting),
    ];
    Ok(strongest_first
        .into_iter()
        .filter_map(|(strength, at_least)| at_least.map(|at_least| Need { strength, at_least }))
        .collect())
}

impl TableRow {
    /// The side the row's evidence is on. The class decides it.
    pub fn side(&self) -> Direction {
        if self.class > Class::Vus { Direction::Pathogenic } else { Direction::Benign }
    }

    /// The row in words, for example "≥1 Very strong + ≥2 Moderate". "≥" means "at least".
    pub fn text(&self) -> String {
        let parts: Vec<_> =
            self.needs.iter().map(|need| format!("≥{} {}", need.at_least, need.strength.label())).collect();
        parts.join(" + ")
    }

    /// What the counts still lack for this row: for each need that is not met,
    /// how many more criteria of that strength are required. Empty means the row is met.
    pub fn shortfall(&self, counts: &Counts) -> Vec<Need> {
        self.needs
            .iter()
            .filter_map(|need| {
                let have = counts.of(self.side(), need.strength);
                (have < need.at_least).then(|| Need { strength: need.strength, at_least: need.at_least - have })
            })
            .collect()
    }
}

/// How many counted criteria of each strength there are on each side. The table
/// has no rows for other strengths, such as Moderate benign evidence.
#[derive(Debug, Default, Clone, Copy)]
pub struct Counts {
    pub very_strong: usize,
    pub strong: usize,
    pub moderate: usize,
    pub supporting: usize,
    pub stand_alone_benign: usize,
    pub strong_benign: usize,
    pub moderate_benign: usize,
    pub supporting_benign: usize,
}

impl Counts {
    pub fn from_items(items: &[Item]) -> Self {
        let mut counts = Self::default();
        for item in items.iter().filter(|item| item.counted) {
            match (item.direction, item.strength) {
                (Direction::Pathogenic, Strength::VeryStrong) => counts.very_strong += 1,
                (Direction::Pathogenic, Strength::Strong) => counts.strong += 1,
                (Direction::Pathogenic, Strength::Moderate) => counts.moderate += 1,
                (Direction::Pathogenic, Strength::Supporting) => counts.supporting += 1,
                (Direction::Benign, Strength::StandAlone) => counts.stand_alone_benign += 1,
                (Direction::Benign, Strength::Strong) => counts.strong_benign += 1,
                (Direction::Benign, Strength::Moderate) => counts.moderate_benign += 1,
                (Direction::Benign, Strength::Supporting) => counts.supporting_benign += 1,
                _ => {}
            }
        }
        counts
    }

    fn of(&self, side: Direction, strength: Strength) -> usize {
        match (side, strength) {
            (Direction::Pathogenic, Strength::VeryStrong) => self.very_strong,
            (Direction::Pathogenic, Strength::Strong) => self.strong,
            (Direction::Pathogenic, Strength::Moderate) => self.moderate,
            (Direction::Pathogenic, Strength::Supporting) => self.supporting,
            (Direction::Benign, Strength::StandAlone) => self.stand_alone_benign,
            (Direction::Benign, Strength::Strong) => self.strong_benign,
            (Direction::Benign, Strength::Moderate) => self.moderate_benign,
            (Direction::Benign, Strength::Supporting) => self.supporting_benign,
            _ => 0,
        }
    }
}

/// The rows these counts meet, in table order.
pub fn met_by<'a>(rows: &'a [TableRow], counts: &Counts) -> Vec<&'a TableRow> {
    rows.iter().filter(|row| row.shortfall(counts).is_empty()).collect()
}

/// What the met rows give on each side: (pathogenic side, benign side).
pub fn sides<'a>(met: impl IntoIterator<Item = &'a TableRow>) -> (Option<Class>, Option<Class>) {
    let (mut pathogenic, mut benign) = (None, None);
    for row in met {
        // Rows run from the strongest class to the weakest, so the first one decides.
        match row.side() {
            Direction::Pathogenic => pathogenic.get_or_insert(row.class),
            Direction::Benign => benign.get_or_insert(row.class),
        };
    }
    (pathogenic, benign)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::RuleSet;

    fn rows() -> &'static [TableRow] {
        &RuleSet::builtin().unwrap().combining_table
    }

    /// The conditions the engine used before the table became data, copied as they were.
    fn old_sides(c: &Counts) -> (Option<Class>, Option<Class>) {
        let (pvs, ps, pm, pp) = (c.very_strong, c.strong, c.moderate, c.supporting);
        let (ba, bs, bm, bp) = (c.stand_alone_benign, c.strong_benign, c.moderate_benign, c.supporting_benign);
        // `pvs >= 2` is the Tavtigian 2020 points addition; the rest are the 2015 rules as they were.
        let pathogenic = pvs >= 2
            || (pvs >= 1 && (ps >= 1 || pm >= 2 || (pm >= 1 && pp >= 1) || pp >= 2))
            || ps >= 2
            || (ps >= 1 && (pm >= 3 || (pm >= 2 && pp >= 2) || (pm >= 1 && pp >= 4)));
        let likely_pathogenic = (pvs >= 1 && pm >= 1)
            || (pvs >= 1 && pp >= 1)
            || (ps >= 1 && pm >= 1)
            || (ps >= 1 && pp >= 2)
            || pm >= 3
            || (pm >= 2 && pp >= 2)
            || (pm >= 1 && pp >= 4);
        let benign = ba >= 1 || bs >= 2;
        // The last condition is the Pejaver 2022 addition; the rest are the 2015 rules as they were.
        let likely_benign = (bs >= 1 && bp >= 1) || bp >= 2 || bm >= 1;
        let pathogenic_class = match (pathogenic, likely_pathogenic) {
            (true, _) => Some(Class::Pathogenic),
            (false, true) => Some(Class::LikelyPathogenic),
            _ => None,
        };
        let benign_class = match (benign, likely_benign) {
            (true, _) => Some(Class::Benign),
            (false, true) => Some(Class::LikelyBenign),
            _ => None,
        };
        (pathogenic_class, benign_class)
    }

    #[test]
    fn the_rows_give_the_same_classes_as_the_old_conditions_for_every_count() {
        let rows = rows();
        let mut checked = 0;
        for n in 0..5usize.pow(8) {
            let digit = |place: u32| (n / 5usize.pow(place)) % 5;
            let counts = Counts {
                very_strong: digit(0),
                strong: digit(1),
                moderate: digit(2),
                supporting: digit(3),
                stand_alone_benign: digit(4),
                strong_benign: digit(5),
                supporting_benign: digit(6),
                moderate_benign: digit(7),
            };
            assert_eq!(sides(met_by(rows, &counts)), old_sides(&counts), "{counts:?}");
            checked += 1;
        }
        assert_eq!(checked, 390_625);
    }

    fn row_with(text: &str) -> &'static TableRow {
        rows().iter().find(|row| row.text() == text && row.added_by.is_none()).expect(text)
    }

    #[test]
    fn the_shortfall_says_how_many_more_of_each_strength_a_row_needs() {
        // One Very strong criterion and nothing else.
        let counts = Counts { very_strong: 1, ..Counts::default() };
        let short =
            |row: &TableRow| row.shortfall(&counts).iter().map(|n| (n.strength, n.at_least)).collect::<Vec<_>>();
        assert_eq!(short(row_with("≥1 Very strong + ≥1 Strong")), [(Strength::Strong, 1)]);
        assert_eq!(short(row_with("≥1 Very strong + ≥2 Moderate")), [(Strength::Moderate, 2)]);
        assert_eq!(short(row_with("≥2 Strong")), [(Strength::Strong, 2)]);
        assert!(row_with("≥1 Very strong + ≥1 Moderate").shortfall(&Counts { moderate: 1, ..counts }).is_empty());
        // Criteria already counted are taken off: one of four Supporting leaves three.
        let one_supporting = Counts { supporting: 1, ..Counts::default() };
        let missing = row_with("≥1 Moderate + ≥4 Supporting").shortfall(&one_supporting);
        let missing: Vec<_> = missing.iter().map(|need| (need.strength, need.at_least)).collect();
        assert_eq!(missing, [(Strength::Moderate, 1), (Strength::Supporting, 3)]);
    }

    #[test]
    fn adding_exactly_the_shortfall_meets_the_row_and_nothing_less_does() {
        let rows = rows();
        for n in 0..3usize.pow(8) {
            let digit = |place: u32| (n / 3usize.pow(place)) % 3;
            let counts = Counts {
                very_strong: digit(0),
                strong: digit(1),
                moderate: digit(2),
                supporting: digit(3),
                stand_alone_benign: digit(4),
                strong_benign: digit(5),
                supporting_benign: digit(6),
                moderate_benign: digit(7),
            };
            for row in rows {
                let short = row.shortfall(&counts);
                assert_eq!(short.is_empty(), met_by(rows, &counts).contains(&row), "{counts:?} {}", row.text());
                let mut more = counts;
                for need in &short {
                    match (row.side(), need.strength) {
                        (Direction::Pathogenic, Strength::VeryStrong) => more.very_strong += need.at_least,
                        (Direction::Pathogenic, Strength::Strong) => more.strong += need.at_least,
                        (Direction::Pathogenic, Strength::Moderate) => more.moderate += need.at_least,
                        (Direction::Pathogenic, Strength::Supporting) => more.supporting += need.at_least,
                        (Direction::Benign, Strength::StandAlone) => more.stand_alone_benign += need.at_least,
                        (Direction::Benign, Strength::Strong) => more.strong_benign += need.at_least,
                        (Direction::Benign, Strength::Moderate) => more.moderate_benign += need.at_least,
                        (Direction::Benign, Strength::Supporting) => more.supporting_benign += need.at_least,
                        _ => unreachable!("the table has no such row"),
                    }
                }
                assert!(row.shortfall(&more).is_empty(), "{counts:?} {}", row.text());
            }
        }
    }

    #[test]
    fn a_row_reads_in_words() {
        let row = rows()
            .iter()
            .find(|row| row.added_by.as_deref() == Some("ClinGen 2020"))
            .expect("the 2020 addition is in the table");
        assert_eq!(row.text(), "≥1 Very strong + ≥1 Supporting");
        assert_eq!(row.class, Class::LikelyPathogenic);
    }
}
