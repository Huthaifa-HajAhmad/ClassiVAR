//! Gives a small change the one position that gnomAD and Ensembl use. For an insertion or
//! deletion this needs the genome bases before it, which Ensembl's sequence service sends.
//! Without them the lookup fails: a guess at the position could look like "nobody carries it".

use classivar_core::variant::{GenomeBases, Indel, Placed, PlacementProblem, SmallChange};
use serde::Deserialize;

use crate::SourceError;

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
    let url = format!("{BASE}/{}:{first}..{last}:1", indel.chromosome());
    let reply = crate::get(&url, &[], "application/json", MAX_BYTES)?;
    if reply.status != 200 {
        return Err(SourceError::Status(reply.status));
    }
    read_bases(&reply.body, indel)
}

#[derive(Deserialize)]
struct RawSequence {
    /// The build and the place, for example `chromosome:GRCh38:17:100:200:1`.
    id: String,
    seq: String,
}

fn read_bases(body: &str, indel: &Indel) -> Result<Located, SourceError> {
    let raw: RawSequence = serde_json::from_str(body)
        .map_err(|error| SourceError::Unexpected(format!("not a genome sequence ({error})")))?;
    let (first, last) = indel.bases_needed();
    let asked = format!("chromosome:GRCh38:{}:{first}:{last}:1", indel.chromosome());
    if raw.id != asked || raw.seq.len() as u64 != last - first + 1 {
        return Err(SourceError::Unexpected("Ensembl sent the genome bases of another place".into()));
    }
    let bases = GenomeBases::new(first, &raw.seq)
        .ok_or_else(|| SourceError::Unexpected("Ensembl sent letters that are no genome bases".into()))?;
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
        let placed = |body: &str| read_bases(body, &del).map(|located| located.placed.id());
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
            match read_bases(&answer("GRCh38:1:1:205", seq), &del) {
                Err(SourceError::Refused(text)) => assert!(text.contains(reason), "{text}"),
                _ => panic!("{seq} must be refused"),
            }
        }
    }

    #[test]
    fn damaged_answers_are_refused_or_read_without_a_panic() {
        let del = indel("NC_000001.11:g.5del");
        crate::damaged::survives(&answer("GRCh38:1:1:205", "ACGTT"), |body| read_bases(body, &del).is_ok());
    }

    #[test]
    #[ignore = "network"]
    fn live_bases_place_the_brca1_duplication() {
        let change = SmallChange::from_grch38("NC_000017.11:g.43057065dup").unwrap();
        assert_eq!(locate(&change).unwrap().placed.id(), "17-43057062-T-TG");
    }
}
