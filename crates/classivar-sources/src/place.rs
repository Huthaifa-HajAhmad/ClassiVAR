//! Gives a small change the one position that gnomAD and Ensembl use. For an insertion or
//! deletion this needs the genome bases before it, which Ensembl's sequence service sends.
//! Without them the lookup fails: a guess at the position could look like "nobody carries it".
//! For a single changed base, `check_reference` proves that the genome has the replaced base.

use classivar_core::variant::{GenomeBases, Indel, Placed, PlacementProblem, SmallChange, Substitution};
use serde::Deserialize;

use crate::{Reply, SourceError};

const BASE: &str = "https://rest.ensembl.org/sequence/region/human";
/// About 1,250 bases and their address.
const MAX_BYTES: u64 = 16 * 1024;

/// A change at its position. `bases` are there for an insertion or deletion only.
pub(crate) struct Located {
    pub placed: Placed,
    pub bases: Option<GenomeBases>,
}

pub(crate) fn locate(change: &SmallChange) -> Result<Located, SourceError> {
    let indel = match change {
        SmallChange::Substitution(change) => return Ok(Located { placed: (*change).into(), bases: None }),
        SmallChange::Indel(indel) => indel,
    };
    let (first, last) = indel.bases_needed();
    let reply = ask(indel.chromosome(), first, last)?;
    read_bases(reply.status, &reply.body, indel)
}

/// Refuses a single-base change when GRCh38 has another base at that place, or no such place.
pub(crate) fn check_reference(change: Substitution) -> Result<(), SourceError> {
    let reply = ask(change.chromosome(), change.position(), change.position())?;
    read_reference(reply.status, &reply.body, change)
}

fn ask(chromosome: &str, first: u64, last: u64) -> Result<Reply, SourceError> {
    crate::get(&format!("{BASE}/{chromosome}:{first}..{last}:1"), &[], "application/json", MAX_BYTES)
}

#[derive(Deserialize)]
struct RawSequence {
    /// The build and the place, for example `chromosome:GRCh38:17:100:200:1`.
    id: String,
    seq: String,
}

/// Ensembl's own reason, for example that the place is past the end of the chromosome.
#[derive(Deserialize)]
struct RawError {
    error: String,
}

/// The bases of exactly the place that was asked for.
fn read_reply(status: u16, body: &str, chromosome: &str, first: u64, last: u64) -> Result<GenomeBases, SourceError> {
    if status != 200 {
        let reason = serde_json::from_str::<RawError>(body).ok().filter(|_| status == 400);
        return Err(reason.map_or(SourceError::Status(status), |raw| SourceError::Refused(raw.error)));
    }
    let raw: RawSequence = serde_json::from_str(body)
        .map_err(|error| SourceError::Unexpected(format!("not a genome sequence ({error})")))?;
    let asked = format!("chromosome:GRCh38:{chromosome}:{first}:{last}:1");
    if raw.id != asked || raw.seq.len() as u64 != last - first + 1 {
        return Err(SourceError::Unexpected("Ensembl sent the genome bases of another place".into()));
    }
    GenomeBases::new(first, &raw.seq)
        .ok_or_else(|| SourceError::Unexpected("Ensembl sent letters that are no genome bases".into()))
}

fn read_reference(status: u16, body: &str, change: Substitution) -> Result<(), SourceError> {
    let (chromosome, position, reference) = (change.chromosome(), change.position(), change.reference());
    let bases = read_reply(status, body, chromosome, position, position)?;
    let genome = bases.text();
    if genome != reference {
        return Err(SourceError::Refused(format!(
            "GRCh38 has {genome} at chr{chromosome}:{position}, not {reference}. Check the build, the position and the reference base."
        )));
    }
    Ok(())
}

fn read_bases(status: u16, body: &str, indel: &Indel) -> Result<Located, SourceError> {
    let (first, last) = indel.bases_needed();
    let bases = read_reply(status, body, indel.chromosome(), first, last)?;
    let placed = bases.place(indel).map_err(|problem| {
        SourceError::Refused(match problem {
            PlacementProblem::OutsideBases => "this change lies in a very long repeat or at the very start of the chromosome, so the app cannot find the position that gnomAD uses. Check it by hand.".into(),
            PlacementProblem::UnknownBase => "GRCh38 has an unknown base beside this change, so it cannot be placed. Check it by hand.".into(),
        })
    })?;
    Ok(Located { placed, bases: Some(bases) })
}

/// The two published indels of the tests, with real GRCh38 bases around them.
#[cfg(test)]
pub(crate) mod test_indels {
    use super::*;

    pub(crate) fn brca1_dup() -> Located {
        located("NC_000017.11:g.43057065dup", 43057050, "ACCTTTCTGTCCTGGGATTCTCTTGC")
    }

    pub(crate) fn cftr_del() -> Located {
        located("NC_000007.14:g.117559592_117559594del", 117559585, "ATATCATCTTTGGTGT")
    }

    fn located(hgvs: &str, start: u64, bases: &str) -> Located {
        let Some(SmallChange::Indel(indel)) = SmallChange::from_grch38(hgvs) else { panic!("{hgvs}") };
        let bases = GenomeBases::new(start, bases).unwrap();
        Located { placed: bases.place(&indel).unwrap(), bases: Some(bases) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn indel(hgvs: &str) -> Indel {
        let Some(SmallChange::Indel(indel)) = SmallChange::from_grch38(hgvs) else { panic!("{hgvs}") };
        indel
    }

    /// An answer in the form that Ensembl sent on 2026-12-26. The first bases matter here;
    /// the 200 bases after the change are filled up with C.
    fn answer(place: &str, first_bases: &str) -> String {
        let seq = format!("{first_bases}{}", "C".repeat(200));
        serde_json::json!({"id": format!("chromosome:{place}:1"), "seq": seq, "molecule": "dna"}).to_string()
    }

    #[test]
    fn bases_are_used_only_for_the_place_and_build_that_were_asked() {
        let del = indel("NC_000001.11:g.5del");
        let placed = |body: &str| read_bases(200, body, &del).map(|located| located.placed.id());
        assert_eq!(placed(&answer("GRCh38:1:1:205", "ACGTT")).unwrap(), "1-3-GT-G");
        for (place, seq) in [
            ("GRCh37:1:1:205", "ACGTT"),
            ("GRCh38:2:1:205", "ACGTT"),
            ("GRCh38:1:1:206", "ACGTT"),
            ("GRCh38:1:1:205", "ACGT"),
            ("GRCh38:1:1:205", "ACG<T"),
        ] {
            assert!(matches!(placed(&answer(place, seq)), Err(SourceError::Unexpected(_))), "{place} {seq}");
        }
        assert!(placed("{}").is_err());
    }

    #[test]
    fn a_change_that_cannot_be_placed_is_refused_with_its_reason() {
        let del = indel("NC_000001.11:g.5del");
        for (seq, reason) in [("AAAAA", "long repeat"), ("ACGNT", "unknown base")] {
            match read_bases(200, &answer("GRCh38:1:1:205", seq), &del) {
                Err(SourceError::Refused(text)) => assert!(text.contains(reason), "{text}"),
                _ => panic!("{seq} must be refused"),
            }
        }
    }

    #[test]
    fn damaged_answers_are_refused_or_read_without_a_panic() {
        let del = indel("NC_000001.11:g.5del");
        crate::damaged::survives(&answer("GRCh38:1:1:205", "ACGTT"), |body| read_bases(200, body, &del).is_ok());
    }

    #[test]
    fn the_reference_base_must_be_the_one_in_the_genome() {
        let Some(SmallChange::Substitution(change)) = SmallChange::from_grch38("NC_000023.11:g.154535277T>C") else {
            panic!("one changed base")
        };
        let read = |place: &str, seq: &str| {
            let body = serde_json::json!({"id": format!("chromosome:{place}:1"), "seq": seq}).to_string();
            read_reference(200, &body, change)
        };
        let here = "GRCh38:X:154535277:154535277";
        assert!(read(here, "T").is_ok());
        for other in ["A", "N"] {
            match read(here, other) {
                Err(SourceError::Refused(text)) => assert!(text.contains(&format!("has {other} at")), "{text}"),
                result => panic!("{other}: {result:?}"),
            }
        }
        let damaged = [(here, "TT"), (here, ""), (here, "<"), (here, "t")];
        let elsewhere = [
            ("GRCh37:X:154535277:154535277", "T"),
            ("GRCh38:Y:154535277:154535277", "T"),
            ("GRCh38:X:154535278:154535278", "T"),
        ];
        for (place, seq) in damaged.into_iter().chain(elsewhere) {
            assert!(matches!(read(place, seq), Err(SourceError::Unexpected(_))), "{place} {seq}");
        }
        let answer = r#"{"id":"chromosome:GRCh38:X:154535277:154535277:1","seq":"T"}"#;
        crate::damaged::survives(answer, |body| read_reference(200, body, change).is_ok());
        let other_strand = answer.replace("277:1\"", "277:-1\"");
        assert!(matches!(read_reference(200, &other_strand, change), Err(SourceError::Unexpected(_))));
    }

    #[test]
    fn a_place_past_the_end_of_the_chromosome_is_refused_with_the_reason() {
        // Ensembl's answer on 2026-12-27.
        let body = r#"{"error":"Cannot request a slice whose start (99999999) is greater than 58617616 for 19."}"#;
        match read_reply(400, body, "19", 99_999_999, 99_999_999) {
            Err(SourceError::Refused(text)) => assert!(text.contains("58617616"), "{text}"),
            result => panic!("{result:?}"),
        }
        assert!(matches!(read_reply(400, "<html>", "19", 1, 1), Err(SourceError::Status(400))));
        assert!(matches!(read_reply(503, body, "19", 1, 1), Err(SourceError::Status(503))));
    }

    #[test]
    #[ignore = "network"]
    fn live_bases_place_the_brca1_duplication() {
        let change = SmallChange::from_grch38("NC_000017.11:g.43057065dup").unwrap();
        assert_eq!(locate(&change).unwrap().placed.id(), "17-43057062-T-TG");
    }
}
