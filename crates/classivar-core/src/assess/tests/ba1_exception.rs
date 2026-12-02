//! A variant on ClinGen's BA1 exception list (Ghosh 2018; ClinGen SVI, July 2018) is
//! common but may still be pathogenic or uncertain, so BA1 must not be applied to it.

use super::*;
use crate::assess::TodayLimits;
use crate::case::GeneDecision;

/// HFE p.Cys282Tyr, on the 2018 list.
const LISTED: &str = "CA113795";

#[test]
fn the_exception_list_is_matched_by_allele_registry_id() {
    assert!(rules().on_ba1_exception_list(Some(LISTED)));
    assert!(rules().on_ba1_exception_list(Some("ca113795")), "ids are matched without regard to case");
    assert!(!rules().on_ba1_exception_list(Some("CA003404")));
    assert!(!rules().on_ba1_exception_list(None), "an unchecked variant cannot be matched");
}

#[test]
fn ba1_on_a_listed_variant_withholds_the_class_and_its_hints() {
    let plain = apply(&[("BA1", StandAlone)]);
    assert_eq!(plain.class(), Some(Class::Benign));
    let a = plain.on_ba1_exception_list();
    assert!(a.ba1_excluded());
    assert_eq!(a.class(), None, "the Benign class rests on BA1, which must not be applied");
    assert_eq!(a.class_before_gene_limit(), None);
    assert_eq!((a.to_upgrade, a.to_downgrade), (None, None));
    assert_eq!(a.total_points, -8, "the points are not changed");
}

#[test]
fn a_listed_variant_without_ba1_keeps_its_class() {
    let a = apply(&[("BS1", Strong)]).on_ba1_exception_list();
    assert!(!a.ba1_excluded());
    assert_eq!(a.class(), Some(Class::LikelyBenign));
}

#[test]
fn today_limits_apply_the_gene_link_and_the_exception_list_together() {
    let evidence = [("PS3", Strong), ("PS4", Strong), ("PM2", Supporting), ("PP3", Supporting)];
    let gene = TodayLimits { gene: GeneDecision::NotEstablished, on_ba1_exception_list: false };
    assert_eq!(gene.apply(apply(&evidence)).class(), Some(Class::Vus));
    let listed = TodayLimits { gene: GeneDecision::Established, on_ba1_exception_list: true };
    assert_eq!(listed.apply(apply(&[("BA1", StandAlone)])).class(), None);
    assert_eq!(TodayLimits::default().apply(apply(&evidence)).class(), Some(Class::Pathogenic));
}

#[test]
fn the_comparison_with_earlier_records_uses_the_same_limits_for_today_only() {
    let record = crate::reevaluate::Submission {
        label: "Lab A".into(),
        year: crate::ReportDate::year(2019),
        reported_class: Class::Benign,
        reported_tier: None,
        rule_set: None,
        condition: crate::ConditionMatch::Same,
        criteria: applied(&[("BA1", StandAlone)]),
    };
    let limits = TodayLimits { gene: GeneDecision::Established, on_ba1_exception_list: true };
    let re = rules().reevaluate_selected(&[record], &applied(&[("BA1", StandAlone)]), limits, Some(0));
    assert_eq!(re.today.as_ref().unwrap().class(), None);
    assert_eq!(re.verdict, None, "a withheld class gives no verdict");
    let old = re.records[0].assessment.as_ref().unwrap();
    assert_eq!(old.class(), Some(Class::Benign), "a lab's record is read as it was made");
}

#[test]
fn assess_today_scores_the_evidence_and_applies_todays_limits_in_one_step() {
    let listed = TodayLimits { gene: GeneDecision::Established, on_ba1_exception_list: true };
    let today = rules().assess_today(&applied(&[("BA1", StandAlone), ("BS2", Strong)]), listed).unwrap();
    assert!(today.ba1_excluded());
    assert_eq!(today.class(), None);
    let plain = rules().assess_today(&applied(&[("BS1", Strong)]), TodayLimits::default()).unwrap();
    assert_eq!(plain.class(), Some(Class::LikelyBenign));
}
