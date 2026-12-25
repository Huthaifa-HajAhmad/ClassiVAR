//! The load-time checks of the 2015 combining table.

use std::collections::HashSet;

use crate::combining_table::TableRow;
use crate::combining_table::explain::GROUPS;
use crate::model::{Class, Direction, Strength};

use super::check::needs_source;
use super::{RuleError, RuleSet};

impl RuleSet {
    pub(super) fn check_combining_table(&self, known: &HashSet<&str>) -> Result<(), RuleError> {
        let rows = &self.combining_table;
        for (i, row) in rows.iter().enumerate() {
            needs_source(known, format!("combining table row '{}'", row.text()), &row.source)?;
            if let Some(problem) = self.row_problem(row) {
                return Err(bad(format!("the row '{}' for {} {problem}", row.text(), row.class.label())));
            }
            if rows[..i].iter().any(|other| other.side() == row.side() && other.needs == row.needs) {
                return Err(bad(format!("the row '{}' appears twice on one side", row.text())));
            }
        }
        if let Some(class) = GROUPS.into_iter().find(|class| !rows.iter().any(|row| row.class == *class)) {
            return Err(bad(format!("no row gives {}", class.label())));
        }
        // The first row met on a side gives that side's class.
        for side in [Direction::Pathogenic, Direction::Benign] {
            let distance: Vec<_> = rows.iter().filter(|row| row.side() == side).map(distance_from_vus).collect();
            if distance.windows(2).any(|pair| pair[0] < pair[1]) {
                return Err(bad("the rows of each side must list its strongest class first".to_string()));
            }
        }
        Ok(())
    }

    fn row_problem(&self, row: &TableRow) -> Option<&'static str> {
        // How many criteria of the row's side a record can hold at this strength.
        let available = |strength: Strength| {
            let on_side = self.criteria.iter().filter(|c| c.direction == row.side());
            on_side.filter(|c| c.recorded_strengths().contains(&strength)).count()
        };
        if row.class == Class::Vus {
            Some("is not allowed: VUS is what the table gives when no row is met")
        } else if row.needs.is_empty() {
            Some("needs nothing")
        } else if row.needs.iter().any(|need| need.at_least == 0) {
            Some("must ask for at least 1 criterion of each strength it names")
        } else if row.needs.iter().any(|need| need.at_least > available(need.strength)) {
            Some("can never be met: it asks for more criteria of a strength than that side has")
        } else if row.added_by.as_deref().is_some_and(|by| by.trim().is_empty()) {
            Some("has an empty added_by")
        } else {
            None
        }
    }
}

fn bad(problem: String) -> RuleError {
    RuleError::BadCombiningTable(problem)
}

fn distance_from_vus(row: &TableRow) -> u8 {
    match row.class {
        Class::Pathogenic | Class::Benign => 2,
        Class::LikelyPathogenic | Class::LikelyBenign => 1,
        Class::Vus => 0,
    }
}
