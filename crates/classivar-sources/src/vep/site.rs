//! Is this Ensembl answer, or this dbSNP record, about the change that was asked?

use super::read::{RawColocated, RawSite};
use classivar_core::variant::GenomeBases;

use crate::SourceError;
use crate::place::Located;

const BUILD: &str = "GRCh38";

/// Ensembl writes a dash where nothing is removed or added.
pub(super) fn allele(bases: &str) -> &str {
    if bases.is_empty() { "-" } else { bases }
}

/// The answer must be for this build, this place and these bases.
pub(super) fn check_site(site: &RawSite, asked: &Located) -> Result<(), SourceError> {
    let chromosome = asked.placed.chromosome();
    let (start, removed, added) = asked.placed.edit();
    let (removed_allele, added_allele) = (allele(removed), allele(added));
    let place = format!("chr{chromosome}:{start}");
    if site.assembly_name != BUILD {
        return Err(SourceError::Unexpected(format!("it answered for {} and not {BUILD}", site.assembly_name)));
    }
    let end = start + removed.len() as u64 - 1;
    if site.seq_region_name != chromosome || site.start != start || site.end != end {
        return Err(SourceError::Unexpected(format!("it answered for a place other than {place}")));
    }
    let Some((genome, alternate)) = site.allele_string.split_once('/') else {
        return Err(SourceError::Unexpected(format!("no pair of alleles for {place}")));
    };
    if genome != removed_allele {
        return Err(SourceError::Refused(format!(
            "{BUILD} has {genome} at {place}, not {removed_allele}. Check the build, the position and the reference base."
        )));
    }
    if alternate != added_allele {
        return Err(SourceError::Unexpected(format!("it answered with {alternate} and not {added_allele}")));
    }
    Ok(())
}

/// Is this record a dbSNP entry (`rs…`) that lists exactly this change?
pub(super) fn is_dbsnp_record_of(record: &RawColocated, asked: &Located) -> bool {
    let (Some(alleles), Some(start)) = (record.allele_string.as_deref(), record.start) else { return false };
    let alleles: Vec<&str> = alleles.split('/').collect();
    record.id.starts_with("rs")
        && match &asked.bases {
            None => lists_base_change(record, &alleles, start, asked),
            Some(bases) => record.strand != Some(-1) && lists_indel(record, &alleles, start, asked, bases),
        }
}

/// Single-base alleles at exactly this place, with both the reference and the alternate.
fn lists_base_change(record: &RawColocated, alleles: &[&str], start: u64, asked: &Located) -> bool {
    let (place, reference, alternate) = asked.placed.edit();
    start == place
        && record.end == Some(place)
        && alleles.iter().all(|allele| allele.len() == 1)
        && alleles.contains(&reference)
        && alleles.contains(&alternate)
}

/// dbSNP writes the whole repeat (`GGG/GGGG`), so each allele is placed before the comparison.
fn lists_indel(record: &RawColocated, alleles: &[&str], start: u64, asked: &Located, bases: &GenomeBases) -> bool {
    let written = |allele: &str| if allele == "-" { String::new() } else { allele.to_string() };
    let [reference, others @ ..] = alleles else { return false };
    let reference = written(reference);
    // An insertion between two bases ends just before it starts.
    if record.end.and_then(|end| end.checked_add(1)) != start.checked_add(reference.len() as u64) {
        return false;
    }
    let same = |other: &&str| bases.same_change(asked.placed.chromosome(), start, &reference, &written(other));
    others.iter().any(|other| same(other).as_ref() == Some(&asked.placed))
}
