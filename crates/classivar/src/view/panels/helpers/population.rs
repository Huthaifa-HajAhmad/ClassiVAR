//! The population frequency helper: BA1 (Ghosh 2018), BS1 (Whiffin 2017) and
//! PM2 (ClinGen 2020) from the numbers the curator reads in gnomAD.

use super::*;
use classivar_core::variant::VariantIdentity;
use classivar_core::{DiseaseArchitecture, EvidenceReading, Inheritance, PopulationFacts, PopulationFinding};

/// The boxes of the helper, in order (see `PopulationState`).
pub(in crate::view) const POPULATION_BOXES: [(&str, &str); 10] = [
    ("Highest continental allele frequency", "e.g. 0.0004"),
    ("Alleles at the site in that group", "e.g. 30000"),
    ("Filtering allele frequency (FAF95)", "e.g. 0.0002"),
    ("Prevalence: 1 in", "e.g. 500"),
    ("Penetrance (0 to 1)", "e.g. 0.5"),
    ("Largest share of cases from one variant (0 to 1)", "e.g. 0.02"),
    ("Share of cases from this gene (0 to 1, recessive)", "e.g. 0.09"),
    ("Gene's own BA1 limit (optional)", "e.g. 0.01"),
    ("Gene's own BS1 limit (optional)", "e.g. 0.0001"),
    ("Gene's own PM2 limit (optional)", "e.g. 0.00002"),
];

/// The boxes that hold a frequency or a share, so a value from 0 to 1.
const FRACTION_BOXES: [usize; 8] = [0, 2, 4, 5, 6, 7, 8, 9];

fn check_population_numbers(
    numbers: &[Option<Result<f64, ()>>; 10],
    absent: bool,
    recessive: bool,
) -> Result<(), String> {
    if let Some(at) = numbers.iter().position(|n| matches!(n, Some(Err(())))) {
        return Err(format!(
            "\"{}\" is not a number. Use digits and a point, for example 0.0004.",
            POPULATION_BOXES[at].0
        ));
    }
    let n = |i: usize| numbers[i].and_then(Result::ok);
    // Frequencies and shares are fractions; a number outside 0 to 1 is a typing
    // mistake, not an empty box. (Prevalence and the allele count have their own rules below.)
    if let Some(at) = FRACTION_BOXES.into_iter().find(|&i| n(i).is_some_and(|v| !(0.0..=1.0).contains(&v))) {
        return Err(format!("\"{}\" is a fraction between 0 and 1, for example 0.0004.", POPULATION_BOXES[at].0));
    }
    if absent && let Some(at) = [0, 2].into_iter().find(|&i| n(i).is_some_and(|v| v > 0.0)) {
        return Err(format!(
            "\"Absent from the population data\" cannot be combined with a nonzero \"{}\".",
            POPULATION_BOXES[at].0
        ));
    }
    let positive_boxes = [
        Some(7),
        Some(8),
        n(8).is_none().then_some(4),
        n(8).is_none().then_some(5),
        (n(8).is_none() && recessive).then_some(6),
    ];
    if let Some(at) = positive_boxes.into_iter().flatten().find(|&i| n(i) == Some(0.0)) {
        return Err(format!("\"{}\" must be above 0 (up to 1).", POPULATION_BOXES[at].0));
    }
    Ok(())
}

/// Turn what the boxes hold into facts. A box that does not hold a number is an
/// error with a reason; an empty box is simply unknown.
pub(super) fn population_facts(
    numbers: &[Option<Result<f64, ()>>; 10],
    absent: bool,
    inheritance: Inheritance,
) -> Result<PopulationFacts, String> {
    let recessive = inheritance == Inheritance::AutosomalRecessive;
    check_population_numbers(numbers, absent, recessive)?;
    let n = |i: usize| numbers[i].and_then(Result::ok);
    let alleles = match n(1) {
        Some(count) if count >= 0.0 && count.fract() == 0.0 => Some(count as u64),
        Some(_) => return Err("The allele number is a whole count, for example 30000.".into()),
        None => None,
    };
    let prevalence = match n(3) {
        Some(one_in) if one_in.is_finite() && one_in >= 1.0 => Some(1.0 / one_in),
        Some(_) => return Err("Prevalence is \"1 in N\": type N, at least 1 (for example 500).".into()),
        None => None,
    };
    let genetic = if recessive { n(6) } else { Some(1.0) };
    let architecture = match (prevalence, n(4), n(5), genetic) {
        (Some(prevalence), Some(penetrance), Some(allelic_contribution), Some(genetic_contribution)) => {
            Some(DiseaseArchitecture { prevalence, penetrance, allelic_contribution, genetic_contribution })
        }
        _ => None,
    };
    Ok(PopulationFacts {
        frequency: n(0),
        alleles,
        filtering_frequency: n(2),
        absent,
        // The desktop lookups do not send counts for each group.
        seen: false,
        inheritance: (inheritance != Inheritance::Unknown).then_some(inheritance),
        architecture,
        gene_ba1: n(7),
        gene_bs1: n(8),
        gene_pm2: n(9),
    })
}

/// Is the checked variant one of ClinGen's BA1 exceptions? Matched by the
/// Allele Registry id, so a differently written variant still matches.
pub(super) fn on_ba1_exception_list(rules: &RuleSet, identity: Option<&VariantIdentity>) -> bool {
    rules.on_ba1_exception_list(identity.and_then(|i| i.allele_id.as_deref()))
}

/// The reason saved with an applied population criterion.
fn population_reason(finding: &PopulationFinding, source: &str) -> String {
    format!("Population frequency: {} ({source})", finding.why)
}

impl Workbench {
    pub(in crate::view::panels) fn population_helper(&self, cx: &mut Context<Self>) -> AnyElement {
        let panel = self.helper_start();
        let Some(table) = self.rules.population.as_ref() else { return panel.into_any_element() };
        let muted = cx.theme().muted_foreground;
        let state = &self.helpers.population;
        let numbers: [Option<Result<f64, ()>>; 10] = std::array::from_fn(|i| self.typed_number(&state.inputs[i], cx));
        let inheritance = self.variant.inheritance();
        let exempt = on_ba1_exception_list(self.rules, self.variant.identity.as_ref());
        let outcome = population_facts(&numbers, state.absent, inheritance)
            .map(|facts| self.rules.read_population(&facts, exempt).unwrap_or_default());
        let inheritance_line = match inheritance {
            Inheritance::Unknown => {
                "Inheritance: not set. Set it under Condition in the case form; BS1 needs it.".to_string()
            }
            known => format!("Inheritance (from the case): {}.", known.label()),
        };
        let result = match outcome {
            Ok(findings) => self.population_findings(findings, cx).into_any_element(),
            Err(problem) => notice(problem, warning_fill(), warning_ink()).into_any_element(),
        };
        panel
            .gap_6()
            .child(
                part("Your numbers", cx)
                    .gap_3()
                    .child(reading_note(inheritance_line, muted))
                    .child(div().flex().child(self.population_absent_button(cx)))
                    .child(self.population_boxes(cx)),
            )
            .child(result_card(result, cx))
            .children(notes_part(table.notes.iter().cloned(), cx))
            .into_any_element()
    }

    fn population_absent_button(&self, cx: &mut Context<Self>) -> Button {
        let absent = self.helpers.population.absent;
        tick("population-absent", "Absent from the population data (allele count 0, site well covered)", absent, cx)
            .accessibility_label("The variant is absent from the population data")
            .on_click(cx.listener(|this, _, _, cx| {
                this.helpers.population.absent = !this.helpers.population.absent;
                cx.notify();
            }))
    }

    fn population_boxes(&self, cx: &App) -> Div {
        fields(
            POPULATION_BOXES
                .iter()
                .zip(&self.helpers.population.inputs)
                .map(|((label, _), input)| field(*label, Input::new(input).aria_label(*label), cx)),
        )
    }

    /// One line per criterion: why it does or does not apply, and an Apply button when it does.
    fn population_findings(&self, findings: Vec<PopulationFinding>, cx: &mut Context<Self>) -> Div {
        let primary = findings.iter().filter(|f| f.reading.is_some()).count() == 1;
        let mut list = div().flex().flex_col().gap_2();
        for finding in findings {
            let line = super::super::focus::reading(format!("{}: {}", finding.code, finding.why));
            let Some(reading) = finding.reading.clone() else {
                list = list.child(line);
                continue;
            };
            let source = self.population_source(finding.code);
            let reason = population_reason(&finding, &source);
            list = list.child(line).child(div().child(self.population_apply(reading, reason, primary, cx)));
        }
        list
    }

    fn population_source(&self, code: &str) -> String {
        let Some(table) = &self.rules.population else { return String::new() };
        let id = match code {
            "BA1" => &table.ba1_source,
            "BS1" => &table.bs1_source,
            _ => &table.pm2_source,
        };
        self.rules.source(id).map_or(id.clone(), |s| s.citation.chars().take(60).collect())
    }

    fn population_apply(
        &self,
        reading: EvidenceReading,
        reason: String,
        primary: bool,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        self.reading_apply(format!("population-apply-{}", reading.code), reading, reason, primary, cx)
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::{Inheritance, RuleSet, Strength};

    use super::{on_ba1_exception_list, population_facts};

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn typed(values: [&str; 10]) -> [Option<Result<f64, ()>>; 10] {
        values.map(crate::view::helper_state::parse_number)
    }

    #[test]
    fn the_boxes_become_facts_and_prevalence_is_one_in_n() {
        let numbers = typed(["0.0001", "120000", "0.00005", "500", "0.5", "0.02", "", "", "", ""]);
        let facts = population_facts(&numbers, false, Inheritance::AutosomalDominant).unwrap();
        let architecture = facts.architecture.expect("dominant needs no genetic contribution");
        assert!((architecture.prevalence - 0.002).abs() < 1e-12);
        assert_eq!(facts.alleles, Some(120_000));
        let findings = rules().read_population(&facts, false).unwrap();
        let bs1 = findings.iter().find(|f| f.code == "BS1").unwrap();
        assert_eq!(bs1.reading.as_ref().map(|r| r.strength), Some(Strength::Strong), "{}", bs1.why);
    }

    #[test]
    fn a_recessive_disease_needs_the_genes_share_and_bad_entries_are_named() {
        let numbers = typed(["0.001", "", "0.0005", "10000", "0.5", "0.57", "", "", "", ""]);
        let facts = population_facts(&numbers, false, Inheritance::AutosomalRecessive).unwrap();
        assert_eq!(facts.architecture, None, "the recessive formula needs the gene's share");
        let bad = typed(["lots", "", "", "", "", "", "", "", "", ""]);
        assert!(population_facts(&bad, false, Inheritance::Unknown).unwrap_err().contains("Highest continental"));
        let fraction = typed(["", "12.5", "", "", "", "", "", "", "", ""]);
        assert!(population_facts(&fraction, false, Inheritance::Unknown).unwrap_err().contains("whole count"));
        let prevalence = typed(["", "", "", "0.5", "", "", "", "", "", ""]);
        assert!(population_facts(&prevalence, false, Inheritance::Unknown).unwrap_err().contains("1 in N"));
    }

    #[test]
    fn a_frequency_or_share_outside_zero_to_one_is_named_not_read_as_empty() {
        let percent = typed(["5", "", "", "", "", "", "", "", "", ""]);
        let error = population_facts(&percent, false, Inheritance::Unknown).unwrap_err();
        assert!(error.contains("Highest continental") && error.contains("between 0 and 1"), "{error}");
        let penetrance = typed(["", "", "", "", "50", "", "", "", "", ""]);
        assert!(population_facts(&penetrance, false, Inheritance::Unknown).unwrap_err().contains("Penetrance"));
        let negative = typed(["", "", "-0.1", "", "", "", "", "", "", ""]);
        assert!(population_facts(&negative, false, Inheritance::Unknown).unwrap_err().contains("FAF95"));
        let edge = typed(["1", "", "0", "", "1", "1", "", "", "", ""]);
        assert!(population_facts(&edge, false, Inheritance::Unknown).is_ok(), "0 and 1 are valid fractions");
    }

    #[test]
    fn a_variant_on_the_ba1_exception_list_is_recognised_by_its_registry_id() {
        let mut identity = classivar_core::variant::VariantIdentity {
            allele_id: Some("CA113795".into()),
            grch38: None,
            grch37: None,
            mane_select: None,
            coding: Vec::new(),
            protein: None,
            gene: Some("HFE".into()),
            clinvar_variation: Some(9),
            dbsnp: None,
            checked_with: "test".into(),
            checked_on: "2026-11-21".into(),
        };
        assert!(on_ba1_exception_list(rules(), Some(&identity)), "HFE p.Cys282Tyr is on the 2018 list");
        identity.allele_id = Some("CA003404".into());
        assert!(!on_ba1_exception_list(rules(), Some(&identity)));
        assert!(!on_ba1_exception_list(rules(), None));
    }

    #[test]
    fn absent_with_nonzero_frequency_or_filtering_frequency_is_rejected() {
        let with_freq = typed(["0.001", "", "", "", "", "", "", "", "", ""]);
        let err = population_facts(&with_freq, true, Inheritance::Unknown).unwrap_err();
        assert!(err.contains("Absent") && err.contains("Highest continental allele frequency"), "{err}");

        let with_faf = typed(["", "", "0.0005", "", "", "", "", "", "", ""]);
        let err = population_facts(&with_faf, true, Inheritance::Unknown).unwrap_err();
        assert!(err.contains("Absent") && err.contains("Filtering allele frequency"), "{err}");

        let with_zeros = typed(["0", "", "0", "", "", "", "", "", "", ""]);
        let facts = population_facts(&with_zeros, true, Inheritance::Unknown).unwrap();
        let findings = rules().read_population(&facts, false).unwrap();
        let pm2 = findings.iter().find(|f| f.code == "PM2").unwrap();
        assert_eq!(pm2.reading.as_ref().map(|r| r.strength), Some(Strength::Supporting));
    }

    #[test]
    fn zero_gene_ba1_or_bs1_limit_is_rejected_while_zero_gene_pm2_is_kept() {
        let bad_ba1 = typed(["0.01", "5000", "", "", "", "", "", "0", "", ""]);
        let err = population_facts(&bad_ba1, false, Inheritance::Unknown).unwrap_err();
        assert!(err.contains("Gene's own BA1 limit") && err.contains("above 0"), "{err}");

        let bad_bs1 = typed(["", "", "0.001", "", "", "", "", "", "0", ""]);
        let err = population_facts(&bad_bs1, false, Inheritance::Unknown).unwrap_err();
        assert!(err.contains("Gene's own BS1 limit") && err.contains("above 0"), "{err}");

        let zero_pm2 = typed(["0", "", "", "", "", "", "", "", "", "0"]);
        let facts = population_facts(&zero_pm2, false, Inheritance::AutosomalRecessive).unwrap();
        let findings = rules().read_population(&facts, false).unwrap();
        let pm2 = findings.iter().find(|f| f.code == "PM2").unwrap();
        assert_eq!(facts.gene_pm2, Some(0.0));
        assert!(pm2.reading.is_none() && pm2.why.contains("absent"), "{}", pm2.why);
    }

    #[test]
    fn zero_required_penetrance_or_contributions_are_rejected_when_used() {
        let zero_pen = typed(["", "", "0.001", "500", "0", "0.02", "", "", "", ""]);
        let err = population_facts(&zero_pen, false, Inheritance::AutosomalDominant).unwrap_err();
        assert!(err.contains("Penetrance") && err.contains("above 0"), "{err}");

        let zero_allelic = typed(["", "", "0.001", "500", "0.5", "0", "", "", "", ""]);
        let err = population_facts(&zero_allelic, false, Inheritance::AutosomalDominant).unwrap_err();
        assert!(err.contains("Largest share of cases from one variant") && err.contains("above 0"), "{err}");

        let zero_gene_rec = typed(["", "", "0.001", "10000", "0.5", "0.57", "0", "", "", ""]);
        let err = population_facts(&zero_gene_rec, false, Inheritance::AutosomalRecessive).unwrap_err();
        assert!(err.contains("Share of cases from this gene") && err.contains("above 0"), "{err}");

        let zero_gene_dom = typed(["", "", "0.001", "500", "0.5", "0.02", "0", "", "", ""]);
        assert!(population_facts(&zero_gene_dom, false, Inheritance::AutosomalDominant).is_ok());

        let unused_arch = typed(["", "", "0.001", "", "0", "", "", "", "0.0001", ""]);
        assert!(population_facts(&unused_arch, false, Inheritance::AutosomalDominant).is_ok());
    }
}
