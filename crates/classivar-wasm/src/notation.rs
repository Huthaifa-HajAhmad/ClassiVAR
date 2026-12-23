//! What the browser shows beside the variant box: the kind of description, its
//! build and what is still missing. The reading itself is `classivar_core::variant`.

use classivar_core::variant::names::{bracketed_gene, trailing_protein};
use classivar_core::variant::{Build, Notation, NotationProblem, QueryProblem, accessions, parse};

use crate::notation_dto::{RecognizedNotationDto, RecognizedStatus};

/// Read `text` with the build the curator selected, if any. A build is never guessed.
pub fn recognize(text: &str, selected: Option<Build>) -> RecognizedNotationDto {
    let known = RecognizedNotationDto {
        gene: bracketed_gene(text),
        protein: trailing_protein(text).map(str::to_string),
        ..RecognizedNotationDto::default()
    };
    match parse(text) {
        Ok(notation) => with_build(described(&notation, known), &notation, selected),
        Err(NotationProblem::Empty) => RecognizedNotationDto { label: "No variant entered".into(), ..known },
        Err(NotationProblem::ProteinOnly) => {
            let protein = Some(text.trim().to_string());
            refused(&NotationProblem::ProteinOnly, RecognizedNotationDto { protein, ..known })
        }
        Err(problem) => refused(&problem, known),
    }
}

fn described(notation: &Notation, known: RecognizedNotationDto) -> RecognizedNotationDto {
    let (kind, label) = match notation {
        Notation::Hgvs { body, .. } if body.starts_with(['c', 'n']) => ("transcript_hgvs", "Transcript HGVS"),
        Notation::Hgvs { .. } => ("genomic_hgvs", "Genomic HGVS"),
        Notation::Position { .. } => ("position", "Genomic position"),
        Notation::Spdi { .. } => ("spdi", "SPDI"),
        Notation::ClinVar(_) => ("clinvar_vcv", "ClinVar Variation ID"),
        Notation::DbSnp(_) => ("dbsnp", "dbSNP rsID"),
        Notation::ClinGenAllele(_) => ("clingen_allele", "ClinGen Allele ID"),
    };
    let transcript = match notation {
        Notation::Hgvs { reference, .. } if kind == "transcript_hgvs" => Some(reference.clone()),
        _ => None,
    };
    let ambiguous_id = matches!(notation, Notation::DbSnp(_)).then_some(true);
    let message =
        ambiguous_id.map(|_| "An rsID may match several alleles; choose one after checking the registry.".to_string());
    RecognizedNotationDto { kind: kind.into(), label: label.into(), transcript, ambiguous_id, message, ..known }
}

/// Add the build the description names, or the selected one. Two different builds are a problem.
fn with_build(mut dto: RecognizedNotationDto, notation: &Notation, selected: Option<Build>) -> RecognizedNotationDto {
    let on_genome = dto.transcript.is_none();
    let embedded = match notation {
        Notation::Hgvs { build, .. } | Notation::Position { build, .. } => *build,
        Notation::Spdi { accession, .. } => accessions::build_of_accession(accession),
        Notation::ClinVar(_) | Notation::DbSnp(_) | Notation::ClinGenAllele(_) => return valid(dto),
    };
    dto.embedded_build = embedded;
    if let (Some(named), Some(chosen), true) = (embedded, selected, on_genome)
        && named != chosen
    {
        let message = format!("Notation names {named:?}, but {chosen:?} is selected. Keep one build.");
        dto.status = RecognizedStatus::Problem;
        dto.build_conflict = Some(message.clone());
        dto.message = Some(message);
        return dto;
    }
    dto.effective_build = embedded.or(selected);
    if notation.needs_build() && dto.effective_build.is_none() {
        dto.status = RecognizedStatus::NeedsBuild;
        dto.needs_build = true;
        dto.message = Some(QueryProblem::NeedsBuild.message().into());
        return dto;
    }
    valid(dto)
}

fn valid(dto: RecognizedNotationDto) -> RecognizedNotationDto {
    RecognizedNotationDto { status: RecognizedStatus::Valid, ..dto }
}

fn refused(problem: &NotationProblem, known: RecognizedNotationDto) -> RecognizedNotationDto {
    let label = match problem {
        NotationProblem::TwoBuilds => "Two genome builds",
        NotationProblem::MissingTranscript => "Missing transcript",
        NotationProblem::GeneInsteadOfTranscript(_) => "Gene instead of transcript",
        NotationProblem::UnversionedTranscript(_) => "Unversioned transcript",
        NotationProblem::ProteinOnly => "Protein notation only",
        NotationProblem::ProteinAccession => "Protein accession",
        NotationProblem::PrefixCase => "HGVS prefix case",
        NotationProblem::ClinVarRecord(_) => "ClinVar record accession",
        NotationProblem::Empty | NotationProblem::Unknown => "Unrecognized notation",
    };
    let gene = match problem {
        NotationProblem::GeneInsteadOfTranscript(gene) => Some(gene.to_ascii_uppercase()),
        _ => known.gene.clone(),
    };
    let message = problem.message();
    RecognizedNotationDto {
        status: RecognizedStatus::Problem,
        kind: "problem".into(),
        label: label.into(),
        gene,
        build_conflict: matches!(problem, NotationProblem::TwoBuilds).then(|| message.clone()),
        message: Some(message),
        ..known
    }
}
