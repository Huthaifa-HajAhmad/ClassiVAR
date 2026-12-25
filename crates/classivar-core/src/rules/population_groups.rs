//! Which group's allele frequency counts for BA1 when a source gives one count per group.

use serde::{Deserialize, Serialize};

use super::{RuleError, RuleSet};

/// A genetic ancestry group that counts as continental, as the source names it.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ContinentalGroup {
    pub id: String,
    pub label: String,
}

/// How often one group carries the allele.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GroupCount {
    /// The source's own id, for example `afr` in gnomAD.
    pub id: String,
    /// Copies of the allele that were seen.
    pub observed: u64,
    /// Alleles tested at the site (the allele number).
    pub tested: u64,
}

/// One continental group's frequency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GroupFrequency {
    pub label: String,
    pub observed: u64,
    pub tested: u64,
    pub frequency: f64,
}

/// The highest continental frequency, and what the curator must know beside it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ContinentalReading {
    pub highest: GroupFrequency,
    /// False when no continental group has the number of alleles that BA1 needs.
    pub enough_for_ba1: bool,
    /// A group with a higher frequency but too few alleles for BA1.
    pub too_small: Option<GroupFrequency>,
    /// Copies seen only in groups that do not count, such as founder populations.
    pub observed_elsewhere: u64,
}

fn higher(a: &GroupFrequency, b: &GroupFrequency) -> std::cmp::Ordering {
    a.frequency.total_cmp(&b.frequency).then(a.tested.cmp(&b.tested))
}

impl RuleSet {
    /// The highest frequency among the continental groups with enough alleles for BA1,
    /// or among all of them when none has enough. None without a usable group.
    pub fn continental_frequency(&self, counts: &[GroupCount]) -> Option<ContinentalReading> {
        let table = self.population.as_ref()?;
        let (mut enough, mut small) = (Vec::new(), Vec::new());
        let mut observed_elsewhere = 0_u64;
        for count in counts {
            let Some(group) = table.continental_groups.iter().find(|group| group.id == count.id) else {
                observed_elsewhere = observed_elsewhere.saturating_add(count.observed);
                continue;
            };
            if count.tested == 0 || count.observed > count.tested {
                continue;
            }
            let frequency = count.observed as f64 / count.tested as f64;
            let read = GroupFrequency {
                label: group.label.clone(),
                observed: count.observed,
                tested: count.tested,
                frequency,
            };
            if count.tested >= table.ba1_min_alleles { enough.push(read) } else { small.push(read) }
        }
        let small = small.into_iter().max_by(higher);
        let Some(highest) = enough.into_iter().max_by(higher) else {
            return small.map(|highest| ContinentalReading {
                highest,
                enough_for_ba1: false,
                too_small: None,
                observed_elsewhere,
            });
        };
        let too_small = small.filter(|group| group.frequency > highest.frequency);
        Some(ContinentalReading { highest, enough_for_ba1: true, too_small, observed_elsewhere })
    }

    /// Each group once, with an id and a label.
    pub(super) fn check_continental_groups(&self) -> Result<(), RuleError> {
        let Some(table) = &self.population else { return Ok(()) };
        let mut seen = std::collections::HashSet::new();
        let named = |group: &ContinentalGroup| !group.id.trim().is_empty() && !group.label.trim().is_empty();
        if table.continental_groups.is_empty()
            || !table.continental_groups.iter().all(|group| named(group) && seen.insert(group.id.as_str()))
        {
            return Err(RuleError::BadPopulation(
                "continental_groups needs groups, each once, with an id and a label".into(),
            ));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn count(id: &str, observed: u64, tested: u64) -> GroupCount {
        GroupCount { id: id.into(), observed, tested }
    }

    fn read(counts: &[GroupCount]) -> Option<ContinentalReading> {
        RuleSet::builtin().unwrap().continental_frequency(counts)
    }

    #[test]
    fn the_highest_continental_group_is_read_and_founder_groups_are_only_reported() {
        // RYR1 19-38500636-C-T in gnomAD v4.1, with an invented count in one founder group.
        let counts = [count("nfe", 0, 1_180_010), count("afr", 1, 75_032), count("fin", 5, 63_916)];
        let reading = read(&counts).unwrap();
        assert_eq!((reading.highest.observed, reading.highest.tested), (1, 75_032));
        assert_eq!(reading.highest.label, "African/African American");
        assert_eq!(reading.highest.frequency, 1.0 / 75_032.0);
        assert_eq!((reading.too_small, reading.observed_elsewhere), (None, 5));
    }

    #[test]
    fn a_group_with_too_few_alleles_for_ba1_is_named_but_does_not_win() {
        let counts = [count("sas", 200, 1999), count("eas", 120, 2000)];
        let reading = read(&counts).unwrap();
        assert_eq!(reading.highest.tested, 2000);
        assert_eq!(reading.too_small.unwrap().tested, 1999);
        let only_small = read(&counts[..1]).unwrap();
        assert_eq!((only_small.highest.tested, only_small.too_small), (1999, None));
        assert!(reading.enough_for_ba1 && !only_small.enough_for_ba1);
    }

    #[test]
    fn with_the_same_frequency_the_group_with_more_alleles_is_read() {
        let zeros = [count("nfe", 0, 90_000), count("afr", 0, 20_000), count("asj", 7, 29_606)];
        let reading = read(&zeros).unwrap();
        assert_eq!((reading.highest.tested, reading.highest.frequency), (90_000, 0.0));
        assert_eq!(reading.observed_elsewhere, 7);
    }

    #[test]
    fn counts_that_cannot_be_read_give_nothing() {
        assert_eq!(read(&[]), None);
        assert_eq!(read(&[count("fin", 1, 5000), count("afr", 0, 0), count("nfe", 3, 2)]), None);
    }

    #[test]
    fn a_file_names_each_group_once() {
        let mut rules = RuleSet::builtin().unwrap().clone();
        rules.check_continental_groups().unwrap();
        let table = rules.population.as_mut().unwrap();
        table.continental_groups.push(table.continental_groups[0].clone());
        assert!(rules.check_continental_groups().is_err());
        rules.population.as_mut().unwrap().continental_groups.clear();
        assert!(rules.check_continental_groups().is_err());
    }
}
