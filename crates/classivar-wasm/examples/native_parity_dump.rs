//! Emits native `classivar-core` parity baselines (criteria, today safety cases,
//! and all 13,864 ERepo rows) as JSON for comparison against the compiled WASM module.

use std::collections::{BTreeMap, BTreeSet};

use classivar_core::benchmark::{parse_snapshot, summarize};
use classivar_core::case::{CaseReview, Observation, Origin, ReviewDecision};
use classivar_core::variant::VariantIdentity;
use classivar_core::{
    Applied, CASE_FORMAT, CaseFile, Class, Condition, GeneDecision, Inheritance, RecordSource, ReportDate, RuleSet,
    SavedRecord, Strength,
};
use classivar_wasm::dto::{AssessmentDto, CriterionDto, ErepoRowDto};
use classivar_wasm::engine;
use serde::Serialize;

const EREPO_SNAPSHOT: &str = include_str!("../../classivar-core/tests/data/erepo-2026-11-21.tsv");

#[derive(Serialize)]
struct SafetyCaseDump {
    name: String,
    case_json: String,
    expected_ok: Option<AssessmentDto>,
    expected_err: Option<String>,
}

#[derive(Serialize)]
struct ErepoSummaryDump {
    total_rows: usize,
    no_evidence: usize,
    unreadable: usize,
    with_evidence: usize,
    scorable: usize,
    final_agrees: usize,
    combined_agree: usize,
    withheld: usize,
    withheld_table_agrees: usize,
    withheld_residual: usize,
}

#[derive(Serialize)]
struct ErepoEntryDump {
    met: String,
    panel_class: String,
    native: ErepoRowDto,
}

#[derive(Serialize)]
struct ParityDump {
    rules_version: String,
    criteria: Vec<CriterionDto>,
    full_case_json: String,
    safety_cases: Vec<SafetyCaseDump>,
    erepo_summary: ErepoSummaryDump,
    erepo_rows: Vec<ErepoEntryDump>,
}

fn base_case(gene_decision: GeneDecision) -> CaseFile {
    let mut case: CaseFile = serde_json::from_str(&engine::new_case("2026-12-21").unwrap()).unwrap();
    case.gene_decision = gene_decision;
    case
}

fn with_today(today: Vec<Applied>) -> CaseFile {
    let mut c = base_case(GeneDecision::Established);
    c.today = today;
    c
}

fn identity_with_allele(allele_id: &str) -> VariantIdentity {
    VariantIdentity {
        allele_id: Some(allele_id.to_string()),
        grch38: None,
        grch37: None,
        mane_select: None,
        coding: Vec::new(),
        protein: None,
        gene: None,
        clinvar_variation: None,
        dbsnp: None,
        checked_with: "ClinGen Allele Registry".to_string(),
        checked_on: "2026-12-21".to_string(),
    }
}

fn dump_case(name: &str, case: &CaseFile) -> SafetyCaseDump {
    let case_json = case.to_json();
    match engine::assess_case(&case_json) {
        Ok(json) => SafetyCaseDump {
            name: name.to_string(),
            case_json,
            expected_ok: Some(serde_json::from_str(&json).unwrap()),
            expected_err: None,
        },
        Err(error) => {
            SafetyCaseDump { name: name.to_string(), case_json, expected_ok: None, expected_err: Some(error) }
        }
    }
}

fn pvs1_cases() -> Vec<SafetyCaseDump> {
    vec![
        dump_case("pvs1_bare_rejected", &with_today(vec![Applied::new("PVS1", Strength::VeryStrong)])),
        dump_case(
            "pvs1_missing_gene_level_rejected",
            &with_today(vec![Applied::guided("PVS1", Strength::VeryStrong, "nmd")]),
        ),
        dump_case(
            "pvs1_nmd_established_ok",
            &with_today(vec![Applied::guided("PVS1", Strength::VeryStrong, "nmd").with_gene_level("established")]),
        ),
        dump_case(
            "pvs1_nmd_lower_one_strong_ok",
            &with_today(vec![Applied::guided("PVS1", Strength::Strong, "nmd").with_gene_level("lower_one")]),
        ),
        dump_case(
            "pvs1_nmd_lower_one_mismatch_rejected",
            &with_today(vec![Applied::guided("PVS1", Strength::VeryStrong, "nmd").with_gene_level("lower_one")]),
        ),
        dump_case(
            "pvs1_nmd_lower_two_moderate_ok",
            &with_today(vec![Applied::guided("PVS1", Strength::Moderate, "nmd").with_gene_level("lower_two")]),
        ),
        dump_case(
            "pvs1_nmd_no_lof_rejected",
            &with_today(vec![Applied::guided("PVS1", Strength::Supporting, "nmd").with_gene_level("no_lof_mechanism")]),
        ),
        dump_case(
            "pvs1_start_loss_established_ok",
            &with_today(vec![
                Applied::guided("PVS1", Strength::Supporting, "start_loss_none").with_gene_level("established"),
            ]),
        ),
        dump_case(
            "pvs1_start_loss_lower_one_rejected",
            &with_today(vec![
                Applied::guided("PVS1", Strength::Supporting, "start_loss_none").with_gene_level("lower_one"),
            ]),
        ),
        dump_case(
            "stray_guide_on_ps1_rejected",
            &with_today(vec![Applied::guided("PS1", Strength::Supporting, "nmd")]),
        ),
        dump_case(
            "stray_gene_level_on_ps1_rejected",
            &with_today(vec![Applied::new("PS1", Strength::Strong).with_gene_level("established")]),
        ),
    ]
}

fn ba1_and_gene_limit_cases() -> Vec<SafetyCaseDump> {
    let ba1_plain = with_today(vec![Applied::new("BA1", Strength::StandAlone)]);
    let mut ba1_listed = ba1_plain.clone();
    ba1_listed.identity = Some(identity_with_allele("ca113795"));

    let mut ba1_listed_plus_conflict = ba1_listed.clone();
    ba1_listed_plus_conflict.today.push(Applied::new("PM2", Strength::Supporting));

    let mut listed_no_ba1 = ba1_listed.clone();
    listed_no_ba1.today = vec![Applied::new("BS1", Strength::Strong)];

    let gus = |today: Vec<Applied>| {
        let mut c = base_case(GeneDecision::NotEstablished);
        c.today = today;
        c
    };

    vec![
        dump_case("ba1_plain_benign", &ba1_plain),
        dump_case("ba1_exception_listed_withheld", &ba1_listed),
        dump_case("ba1_exception_plus_pm2_conflict_withheld", &ba1_listed_plus_conflict),
        dump_case("ba1_exception_listed_without_ba1_ok", &listed_no_ba1),
        dump_case(
            "gus_pathogenic_lowered_to_vus",
            &gus(vec![
                Applied::new("PS3", Strength::Strong),
                Applied::new("PS4", Strength::Strong),
                Applied::new("PM2", Strength::Supporting),
                Applied::new("PP3", Strength::Supporting),
            ]),
        ),
        dump_case(
            "gus_likely_pathogenic_lowered_to_vus",
            &gus(vec![
                Applied::new("PS3", Strength::Strong),
                Applied::new("PM1", Strength::Moderate),
                Applied::new("PP3", Strength::Supporting),
            ]),
        ),
        dump_case(
            "gus_benign_preserved",
            &gus(vec![Applied::new("BS1", Strength::Strong), Applied::new("BP4", Strength::Supporting)]),
        ),
        dump_case(
            "gus_withheld_stays_withheld",
            &gus(vec![Applied::new("PP3", Strength::Supporting), Applied::new("BP4", Strength::Supporting)]),
        ),
    ]
}

fn conflict_and_cap_cases() -> Vec<SafetyCaseDump> {
    vec![
        dump_case(
            "conflict_ps3_bs3_withheld",
            &with_today(vec![Applied::new("PS3", Strength::Strong), Applied::new("BS3", Strength::Strong)]),
        ),
        dump_case(
            "conflict_ps2_pm6_withheld_today",
            &with_today(vec![Applied::new("PS2", Strength::Strong), Applied::new("PM6", Strength::Moderate)]),
        ),
        dump_case(
            "cap_pp1_pp4_over_limit_withheld",
            &with_today(vec![Applied::new("PP1", Strength::Strong), Applied::new("PP4", Strength::Strong)]),
        ),
        dump_case(
            "cap_pm1_pp3_over_limit_withheld",
            &with_today(vec![Applied::new("PM1", Strength::Moderate), Applied::new("PP3", Strength::Strong)]),
        ),
        dump_case(
            "both_sides_ba1_pvs1_pm3_withheld",
            &with_today(vec![
                Applied::new("BA1", Strength::StandAlone),
                Applied::guided("PVS1", Strength::VeryStrong, "nmd").with_gene_level("established"),
                Applied::new("PM3", Strength::VeryStrong),
            ]),
        ),
    ]
}

fn safety_and_warning_cases() -> Vec<SafetyCaseDump> {
    let mut other_rules = with_today(vec![Applied::new("PS3", Strength::Strong)]);
    other_rules.rule_set.version = "0.14.0-draft".to_string();

    let mut cases = vec![
        dump_case("empty_case_no_class", &base_case(GeneDecision::NotDecided)),
        dump_case("discouraged_only_no_class", &with_today(vec![Applied::new("PP5", Strength::Supporting)])),
        dump_case(
            "discouraged_plus_ps3",
            &with_today(vec![Applied::new("PS3", Strength::Strong), Applied::new("PP5", Strength::Strong)]),
        ),
        dump_case("pm2_moderate_rejected_today", &with_today(vec![Applied::new("PM2", Strength::Moderate)])),
        dump_case("pp3_very_strong_rejected_today", &with_today(vec![Applied::new("PP3", Strength::VeryStrong)])),
        dump_case("bp7_moderate_rejected_today", &with_today(vec![Applied::new("BP7", Strength::Moderate)])),
        dump_case(
            "double_counted_ps1_pm5_warns",
            &with_today(vec![Applied::new("PS1", Strength::Strong), Applied::new("PM5", Strength::Moderate)]),
        ),
        dump_case(
            "strength_changed_with_reason",
            &with_today(vec![Applied::new("PP3", Strength::Moderate).with_reason("REVEL 0.80")]),
        ),
        dump_case("other_rules_warning", &other_rules),
    ];
    cases.extend(conflict_and_cap_cases());
    cases.extend(pvs1_cases());
    cases.extend(ba1_and_gene_limit_cases());
    cases
}

fn ryr1_condition() -> Condition {
    Condition {
        name: "RYR1-related myopathy".into(),
        mondo: Some("MONDO:0100150".into()),
        inheritance: Inheritance::Unknown,
    }
}

fn ryr1_identity() -> VariantIdentity {
    VariantIdentity {
        allele_id: Some("CA024770".into()),
        grch38: Some("NC_000019.10:g.38500636C>T".into()),
        grch37: Some("NC_000019.9:g.38991276C>T".into()),
        mane_select: Some("NM_000540.3:c.7354C>T".into()),
        coding: vec![],
        protein: Some("NP_000531.2:p.Arg2452Trp".into()),
        gene: Some("RYR1".into()),
        clinvar_variation: Some(65979),
        dbsnp: Some(118192172),
        checked_with: "ClinGen Allele Registry".into(),
        checked_on: "2026-12-21".into(),
    }
}

fn ryr1_record() -> SavedRecord {
    SavedRecord {
        label: "ClinGen Congenital Myopathies VCEP".into(),
        year: ReportDate::from_evaluation(Some("2026-03-27")),
        class: Some(Class::Pathogenic),
        reported_tier: None,
        condition: Some(ryr1_condition()),
        source: Some(RecordSource {
            accession: "SCV000145419".into(),
            review_status: "reviewed by expert panel".into(),
            last_evaluated: Some("2026-03-27".into()),
            stated_criteria: Some("PS4, PP1_Strong, PS3_Moderate, PM2_Supporting, PP3".into()),
            narrative: "Expert panel summary".into(),
            pubmed_ids: vec!["9042909".into()],
            imported_on: "2026-12-21".into(),
        }),
        criteria: vec![Applied::new("PM2", Strength::Moderate)],
    }
}

fn full_round_trip_case(rules: &RuleSet) -> CaseFile {
    let review = CaseReview {
        decisions: BTreeMap::from([("BS1".to_string(), ReviewDecision::Deferred)]),
        observations: vec![Observation {
            source: "ClinVar SCV000145419".into(),
            finding: "Published expert panel classification".into(),
            reason: "Verified against paper".into(),
            origin: Origin::Documented,
            verified: true,
            codes: BTreeSet::from(["PS3".to_string()]),
            report: Some(0),
        }],
        facts: BTreeMap::from([("consequence".to_string(), "unknown".to_string())]),
        prediction_tool: Some("revel".into()),
    };
    CaseFile {
        format: CASE_FORMAT,
        app_version: "1.0.0".into(),
        saved_on: "2026-12-21".into(),
        rule_set: rules.reference(),
        variant: "NM_000540.3(RYR1):c.7354C>T".into(),
        gene: "RYR1".into(),
        gene_decision: GeneDecision::Established,
        today: vec![
            Applied::new("PP3", Strength::Supporting),
            Applied::new("PS3", Strength::Moderate),
            Applied::new("PM2", Strength::Supporting),
            Applied::new("PS4", Strength::Strong),
            Applied::new("PP1", Strength::Strong),
        ],
        records: vec![ryr1_record()],
        comparison_record: Some(0),
        identity: Some(ryr1_identity()),
        condition: Some(ryr1_condition()),
        review,
    }
}

fn main() {
    let rules = RuleSet::builtin().expect("built-in rules are valid");
    let criteria: Vec<CriterionDto> = serde_json::from_str(&engine::criteria().unwrap()).unwrap();
    let rows = parse_snapshot(EREPO_SNAPSHOT).expect("ERepo snapshot parses");
    let summary = summarize(rules, &rows);
    let erepo_rows: Vec<ErepoEntryDump> = rows
        .iter()
        .map(|row| ErepoEntryDump {
            met: row.met.clone(),
            panel_class: row.class.label().to_string(),
            native: serde_json::from_str(&engine::assess_erepo_row(&row.met).unwrap()).unwrap(),
        })
        .collect();
    let dump = ParityDump {
        rules_version: rules.meta.version.clone(),
        criteria,
        full_case_json: full_round_trip_case(rules).to_json(),
        safety_cases: safety_and_warning_cases(),
        erepo_summary: ErepoSummaryDump {
            total_rows: summary.total_rows,
            no_evidence: summary.no_evidence,
            unreadable: summary.unreadable,
            with_evidence: summary.with_evidence,
            scorable: summary.scorable,
            final_agrees: summary.final_agrees,
            combined_agree: summary.combined_agree,
            withheld: summary.withheld,
            withheld_table_agrees: summary.withheld_table_agrees,
            withheld_residual: summary.withheld_residual,
        },
        erepo_rows,
    };
    println!("{}", serde_json::to_string(&dump).unwrap());
}
