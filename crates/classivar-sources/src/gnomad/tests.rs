use super::*;

const RYR1_FIXTURE: &str = include_str!("../../tests/fixtures/gnomad-ryr1.json");

fn placed(hgvs: &str) -> Placed {
    crate::place::locate(&SmallChange::from_grch38(hgvs).unwrap()).expect("one base needs no request").placed
}

fn ryr1() -> Placed {
    placed("NC_000019.10:g.38500636C>T")
}

fn cux2() -> Placed {
    placed("NC_000012.12:g.111263815T>C")
}

const RYR1_FAF_JSON: &str = r#"{
    "data": {
        "variant": {
            "variant_id": "19-38500636-C-T",
            "exome": {
                "ac": 1,
                "an": 1461264,
                "af": 6.84339037983554e-7,
                "homozygote_count": 0,
                "faf95": { "popmax": 0.00001, "popmax_population": "nfe" }
            },
            "genome": null,
            "in_silico_predictors": [
                { "id": "revel_max", "value": "0.828", "flags": [] },
                { "id": "spliceai_ds_max", "value": "0.00", "flags": [] },
                { "id": "pangolin_largest_ds", "value": "-0.0200", "flags": [] },
                { "id": "cadd", "value": "24.7", "flags": [] }
            ]
        }
    }
}"#;

const ABSENT_JSON: &str = r#"{
    "errors": [{ "message": "Variant not found" }],
    "data": { "variant": null }
}"#;

#[test]
fn recorded_ryr1_reply_reads_exome_counts_and_supported_predictors() {
    let items = read_reply(200, RYR1_FIXTURE, &ryr1()).unwrap();
    assert_eq!(items.len(), 4);
    assert_eq!(items[0].source, "gnomAD v4.1 exomes");
    assert_eq!(items[0].text, "1 of 1461264 alleles (AF 6.843e-7), 0 homozygotes");
    assert_eq!(items[1].source, "REVEL (gnomAD v4.1)");
    assert_eq!(items[1].text, "Computational prediction · score 0.828");
    assert_eq!(items[2].source, "SpliceAI (gnomAD v4.1)");
    assert_eq!(items[2].text, "Computational prediction · score 0.00");
    assert_eq!(items[3].source, "Pangolin (gnomAD v4.1)");
    assert_eq!(items[3].text, "Computational prediction · score -0.0200");
    let measures: Vec<_> = items.iter().map(|f| f.measure).collect();
    assert_eq!(
        measures,
        [
            Some(Measure::Frequency { value: 6.84339037983554e-7 }),
            Some(Measure::Score { tool: Tool::Revel, value: 0.828 }),
            Some(Measure::Score { tool: Tool::SpliceAi, value: 0.0 }),
            Some(Measure::Score { tool: Tool::Pangolin, value: -0.02 }),
        ],
        "the numbers are the ones gnomAD sent, before rounding for the text"
    );
    assert!(items.iter().all(|f| f.pmids.is_empty()));
}

#[test]
fn parses_exome_counts_faf95_and_in_silico_predictors() {
    let items = read_reply(200, RYR1_FAF_JSON, &ryr1()).unwrap();
    assert!(items.iter().any(|f| f.source == "gnomAD v4.1 exomes"
        && f.text.contains("1 of 1461264")
        && f.text.contains("0 homozygotes")
        && f.text.contains("FAF95 popmax 1.000e-5 (nfe)")));
    assert!(items.iter().any(|f| f.source.contains("REVEL") && f.text.contains("0.828")));
    assert!(items.iter().any(|f| f.source.contains("SpliceAI") && f.text.contains("0.00")));
    assert!(items.iter().any(|f| f.source.contains("Pangolin") && f.text.contains("-0.0200")));
}

#[test]
fn only_explicit_variant_not_found_reports_absence_and_errors_fail() {
    let absent = read_reply(200, ABSENT_JSON, &cux2()).unwrap();
    assert_eq!(absent.len(), 1);
    assert!(absent[0].text.contains("Absent from gnomAD v4.1"));
    assert_eq!(absent[0].measure, Some(Measure::Absent));
    for damaged in ["high", "1.5"] {
        assert!(read_reply(200, &RYR1_FIXTURE.replace("0.828", damaged), &ryr1()).is_err(), "REVEL {damaged}");
    }
    let counts_only = read_reply(200, &RYR1_FIXTURE.replace("6.84339037983554e-7", "null"), &ryr1()).unwrap();
    assert_eq!(counts_only[0].measure, Some(Measure::Frequency { value: 1.0 / 1_461_264.0 }));
    assert!(read_reply(200, &RYR1_FIXTURE.replace("19-38500636-C-T", "19-38500637-C-T"), &ryr1()).is_err());
    assert!(read_reply(200, &RYR1_FIXTURE.replace(r#""ac":1"#, r#""ac":2000000"#), &ryr1()).is_err());
    assert!(read_reply(200, r#"{"errors":[{"message":"Internal error"}],"data":{"variant":null}}"#, &cux2()).is_err());
    assert!(read_reply(200, r#"{"data":{"variant":null}}"#, &cux2()).is_err());
    assert!(read_reply(200, &RYR1_FIXTURE.replace("6.84339037983554e-7", "1.5"), &ryr1()).is_err());
    assert!(read_reply(200, "{}", &cux2()).is_err());
    assert!(read_reply(502, ABSENT_JSON, &cux2()).is_err());
    assert!(read_reply(404, ABSENT_JSON, &cux2()).is_err());
}

#[test]
fn reports_qc_filters_zero_coverage_and_listed_variant_without_counts() {
    let filtered = r#"{"data":{"variant":{"variant_id":"19-38500636-C-T","exome":{"ac":0,"an":0,"filters":["AC0"]},"genome":null,"in_silico_predictors":[]}}}"#;
    let items = read_reply(200, filtered, &ryr1()).unwrap();
    assert_eq!(items.len(), 1);
    assert!(items[0].text.contains("AN = 0"));
    assert_eq!(items[0].measure, Some(Measure::NoCoverage));
    assert!(items[0].text.contains("[QC filters: AC0]"));
    let empty_listed =
        r#"{"data":{"variant":{"variant_id":"19-38500636-C-T","exome":null,"genome":null,"in_silico_predictors":[]}}}"#;
    let items = read_reply(200, empty_listed, &ryr1()).unwrap();
    assert_eq!(items.len(), 1);
    assert!(items[0].text.contains("no exome or genome allele counts"));
    assert_eq!(items[0].measure, Some(Measure::NoCoverage));
}

#[test]
#[ignore = "contacts gnomAD v4.1"]
fn live_ryr1_gnomad_findings() {
    let items = lookup(&SmallChange::from_grch38("NC_000019.10:g.38500636C>T").unwrap()).expect("gnomAD v4.1 answers");
    assert!(items.iter().any(|f| f.source == "gnomAD v4.1 exomes" && f.text.contains("alleles")), "{items:?}");
    assert!(items.iter().any(|f| f.source == "REVEL (gnomAD v4.1)"), "{items:?}");
}

#[test]
fn damaged_answers_are_refused_or_read_without_a_panic() {
    crate::damaged::survives(RYR1_FIXTURE, |body| read_reply(200, body, &ryr1()).is_ok());
}

const RYR1_GROUPS: &str = include_str!("../../tests/fixtures/gnomad-ryr1-groups.json");

#[test]
fn exomes_and_genomes_together_carry_a_count_for_each_whole_group() {
    let items = read_reply(200, RYR1_GROUPS, &ryr1()).unwrap();
    let joint = items.iter().find(|f| f.source == "gnomAD v4.1 exomes and genomes together").unwrap();
    let counts = joint.population.as_ref().unwrap();
    let ids: Vec<_> = counts.groups.iter().map(|group| group.id.as_str()).collect();
    assert_eq!(ids, ["remaining", "amr", "fin", "ami", "eas", "mid", "sas", "asj", "afr", "nfe"]);
    let total = |of: fn(&GroupCount) -> u64| counts.groups.iter().map(of).sum::<u64>();
    assert_eq!((total(|g| g.observed), total(|g| g.tested)), (1, 1_613_550), "no person is counted twice");
    assert_eq!((counts.filtering_frequency, counts.quality_warnings.len()), (None, 0));
    assert!(items.iter().filter(|f| f.source != joint.source).all(|f| f.population.is_none()));
}

#[test]
fn a_group_with_more_copies_than_alleles_is_a_failed_lookup() {
    let damaged = RYR1_GROUPS.replacen(r#""id":"afr","ac":1,"#, r#""id":"afr","ac":75033,"#, 1);
    assert_ne!(damaged, RYR1_GROUPS);
    assert!(read_reply(200, &damaged, &ryr1()).is_err());
}

#[test]
fn a_repeated_group_is_a_failed_lookup() {
    let twice = RYR1_GROUPS.replacen(r#""id":"sas""#, r#""id":"eas""#, 1);
    assert_ne!(twice, RYR1_GROUPS);
    assert!(read_reply(200, &twice, &ryr1()).is_err());
}

#[test]
fn the_filtering_frequency_keeps_its_group_and_the_record_its_warnings() {
    let mut reply: serde_json::Value = serde_json::from_str(RYR1_GROUPS).unwrap();
    let joint = &mut reply["data"]["variant"]["joint"];
    joint["faf95"] = json!({ "popmax": 0.0005, "popmax_population": "nfe" });
    joint["filters"] = json!(["discrepant_frequencies"]);
    let items = read_reply(200, &reply.to_string(), &ryr1()).unwrap();
    let counts = items.iter().find_map(|item| item.population.clone()).unwrap();
    assert_eq!((counts.filtering_frequency, counts.filtering_group.as_deref()), (Some(0.0005), Some("nfe")));
    assert_eq!(counts.quality_warnings, ["discrepant_frequencies"]);
}

#[test]
fn without_a_tested_allele_or_a_joint_record_there_are_no_group_counts() {
    let mut reply: serde_json::Value = serde_json::from_str(RYR1_GROUPS).unwrap();
    reply["data"]["variant"]["joint"] = serde_json::Value::Null;
    let items = read_reply(200, &reply.to_string(), &ryr1()).unwrap();
    assert!(items.iter().any(|item| matches!(item.measure, Some(Measure::Frequency { .. }))));
    assert!(items.iter().all(|item| item.population.is_none()));
    reply["data"]["variant"]["joint"] = json!({ "ac": 0, "an": 0, "populations": [{ "id": "afr", "ac": 0, "an": 0 }] });
    let items = read_reply(200, &reply.to_string(), &ryr1()).unwrap();
    assert!(items.iter().all(|item| item.population.is_none()));
}

#[test]
fn an_indel_is_read_under_the_name_that_gnomad_uses_and_no_other() {
    let body = include_str!("../../tests/fixtures/gnomad-brca1-5266dup.json");
    let dup = crate::place::test_indels::brca1_dup().placed;
    let items = read_reply(200, body, &dup).unwrap();
    assert!(items.iter().any(|item| item.text.starts_with("101 of 1461732 alleles")), "{items:?}");
    assert!(read_reply(200, &body.replace("17-43057062-T-TG", "17-43057065-G-GG"), &dup).is_err());
    let absent = read_reply(200, ABSENT_JSON, &dup).unwrap();
    assert!(absent[0].text.contains("17-43057062-T-TG"), "{absent:?}");
}

#[test]
#[ignore = "network"]
fn live_published_indels_are_found_wherever_the_repeat_is_cut() {
    for hgvs in [
        "NC_000017.11:g.43057063dup",
        "NC_000017.11:g.43057065dup",
        "NC_000007.14:g.117559591_117559593del",
        "NC_000007.14:g.117559592_117559594del",
    ] {
        let items = lookup(&SmallChange::from_grch38(hgvs).unwrap()).expect("the services answer");
        assert!(matches!(items[0].measure, Some(Measure::Frequency { value }) if value > 0.0), "{hgvs}: {items:?}");
    }
}

/// G6PD c.376A>G on X, as gnomAD sent it on 2026-12-26. One group keeps its split by sex.
const G6PD: &str = include_str!("../../tests/fixtures/gnomad-g6pd-x.json");

fn g6pd() -> Placed {
    placed("NC_000023.11:g.154535277T>C")
}

fn g6pd_with(edit: impl FnOnce(&mut serde_json::Value)) -> Result<Vec<Finding>, SourceError> {
    let mut reply: serde_json::Value = serde_json::from_str(G6PD).unwrap();
    edit(&mut reply["data"]["variant"]);
    read_reply(200, &reply.to_string(), &g6pd())
}

fn hemizygotes(items: &[Finding]) -> Option<crate::HemizygoteCounts> {
    items.iter().find_map(|item| item.population.clone()).unwrap().hemizygotes
}

#[test]
fn a_variant_on_x_shows_how_many_people_carry_it_on_their_only_copy() {
    let items = read_reply(200, G6PD, &g6pd()).unwrap();
    assert!(items[0].text.contains("1139 homozygotes, 2770 hemizygotes"), "{}", items[0].text);
    assert!(items[1].text.contains("2718 hemizygotes") && items[2].text.contains("5488 hemizygotes"), "{items:?}");
    let counts = hemizygotes(&items).unwrap();
    assert_eq!(counts.total, Some(5488));
    let groups: Vec<_> = counts.groups.iter().map(|group| (group.id.as_str(), group.count)).collect();
    assert_eq!(groups, [("afr", 4812), ("remaining", 261), ("amr", 260), ("nfe", 117), ("sas", 20), ("mid", 18)]);
    assert_eq!(groups.iter().map(|(_, count)| count).sum::<u64>(), 5488, "no person is counted twice");
}

#[test]
fn a_missing_hemizygote_count_is_missing_and_not_zero() {
    let items = g6pd_with(|variant| {
        for part in ["exome", "genome", "joint"] {
            variant[part]["hemizygote_count"] = serde_json::Value::Null;
        }
    })
    .unwrap();
    assert!(items[0].text.contains("hemizygotes not given"), "{}", items[0].text);
    assert_eq!(hemizygotes(&items).unwrap().total, None);
    let items = g6pd_with(|variant| {
        variant["joint"]["populations"][0]["hemizygote_count"] = serde_json::Value::Null;
    })
    .unwrap();
    let counts = hemizygotes(&items).unwrap();
    assert_eq!((counts.total, counts.groups.len()), (Some(5488), 0), "a partial list would look complete");
}

#[test]
fn where_people_have_two_copies_there_is_no_hemizygote_count() {
    let shared = g6pd_with(|variant| variant["flags"] = json!(["par"])).unwrap();
    let other_chromosome = read_reply(200, RYR1_GROUPS, &ryr1()).unwrap();
    for items in [shared, other_chromosome] {
        assert_eq!(hemizygotes(&items), None);
        assert!(items.iter().all(|item| !item.text.contains("hemizygotes")), "{items:?}");
    }
}

#[test]
fn more_hemizygotes_than_alleles_is_a_failed_lookup() {
    assert!(g6pd_with(|variant| variant["exome"]["hemizygote_count"] = json!(10_516)).is_err());
    assert!(g6pd_with(|variant| variant["joint"]["populations"][0]["hemizygote_count"] = json!(1036)).is_err());
}

#[test]
fn a_change_that_touches_a_region_shared_with_x_is_never_reported_absent_on_y() {
    for (position, listed) in [
        (10_000, true),
        (10_001, false),
        (2_781_479, false),
        (2_781_480, true),
        (56_887_902, true),
        (56_887_903, false),
        (57_217_415, false),
        (57_217_416, true),
    ] {
        let on_y = check_listed(&placed(&format!("NC_000024.10:g.{position}A>G")));
        assert_eq!(on_y.is_ok(), listed, "{position}: {on_y:?}");
        assert!(check_listed(&placed(&format!("NC_000023.11:g.{position}A>G"))).is_ok(), "X has them all");
    }
}

/// `change` on Y, with made-up bases that hold no repeat.
fn indel_on_y(change: &str, first_base: u64) -> Placed {
    let hgvs = format!("NC_000024.10:g.{change}");
    let Some(SmallChange::Indel(indel)) = SmallChange::from_grch38(&hgvs) else { panic!("{hgvs}") };
    let bases = classivar_core::variant::GenomeBases::new(first_base, "ACGTACGTACGTACGT").unwrap();
    bases.place(&indel).unwrap()
}

#[test]
fn an_indel_at_the_edge_of_a_shared_region_is_refused() {
    for (change, listed) in [
        ("56887901del", true),
        ("56887903del", false),
        ("56887900_56887906del", false),
        ("56887902_56887903insT", false),
        ("56887901_56887902insA", true),
    ] {
        assert_eq!(check_listed(&indel_on_y(change, 56_887_896)).is_ok(), listed, "{change}");
    }
    for (change, listed) in [("2781479del", false), ("2781479_2781480insT", false), ("2781482del", true)] {
        assert_eq!(check_listed(&indel_on_y(change, 2_781_472)).is_ok(), listed, "{change}");
    }
}

#[test]
fn the_refusal_names_the_place_on_x() {
    for (position, name, on_x) in [(1_190_003, "PAR1", "X:1190003"), (56_887_903, "PAR2", "X:155701383")] {
        let refused = check_listed(&placed(&format!("NC_000024.10:g.{position}A>G"))).unwrap_err().to_string();
        assert!(refused.contains(name) && refused.contains(on_x), "{refused}");
    }
}

#[test]
fn absence_is_reported_only_for_a_base_that_the_genome_has() {
    let change = SmallChange::from_grch38("NC_000023.11:g.154535277A>C").unwrap();
    let absent = || read_reply(200, ABSENT_JSON, &placed("NC_000023.11:g.154535277A>C")).unwrap();
    let wrong_base = |_| Err(SourceError::Refused("GRCh38 has T there".into()));
    assert!(matches!(confirm_absence(absent(), &change, wrong_base), Err(SourceError::Refused(_))));
    let unreachable = |_| Err(SourceError::Status(503));
    assert!(confirm_absence(absent(), &change, unreachable).is_err(), "without proof the lookup fails");
    assert_eq!(confirm_absence(absent(), &change, |_| Ok(())).unwrap()[0].measure, Some(Measure::Absent));
}

#[test]
fn a_returned_record_and_a_placed_indel_need_no_second_check() {
    let no_request = |_| panic!("the genome must not be asked");
    let found = read_reply(200, RYR1_FIXTURE, &ryr1()).unwrap();
    let ryr1 = SmallChange::from_grch38("NC_000019.10:g.38500636C>T").unwrap();
    assert_eq!(confirm_absence(found, &ryr1, no_request).unwrap().len(), 4);
    let dup = SmallChange::from_grch38("NC_000017.11:g.43057065dup").unwrap();
    let absent = read_reply(200, ABSENT_JSON, &crate::place::test_indels::brca1_dup().placed).unwrap();
    assert_eq!(confirm_absence(absent, &dup, no_request).unwrap()[0].measure, Some(Measure::Absent));
}

#[test]
#[ignore = "network"]
fn live_a_change_that_cannot_exist_is_refused_and_never_absent() {
    for (hgvs, reason) in [
        ("NC_000023.11:g.154535277A>C", "GRCh38 has T"),
        ("NC_000023.11:g.154535277A>G", "GRCh38 has T"),
        ("NC_000019.10:g.99999999C>T", "58617616"),
    ] {
        match lookup(&SmallChange::from_grch38(hgvs).unwrap()) {
            Err(SourceError::Refused(text)) => assert!(text.contains(reason), "{hgvs}: {text}"),
            other => panic!("{hgvs}: {other:?}"),
        }
    }
    // gnomAD had no record of this possible change on 2026-12-27.
    let possible = SmallChange::from_grch38("NC_000023.11:g.154535277T>G").unwrap();
    assert_eq!(lookup(&possible).expect("the services answer")[0].measure, Some(Measure::Absent));
}
