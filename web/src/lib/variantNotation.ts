import type { GenomeBuild } from './types';

export type NotationKind =
  | 'empty'
  | 'transcript_hgvs'
  | 'genomic_hgvs'
  | 'position'
  | 'spdi'
  | 'clingen_allele'
  | 'clinvar_vcv'
  | 'dbsnp'
  | 'problem';

export interface RecognizedNotation {
  status: 'empty' | 'valid' | 'needs_build' | 'problem';
  kind: NotationKind;
  label: string;
  transcript?: string;
  gene?: string;
  protein?: string;
  embeddedBuild?: GenomeBuild;
  effectiveBuild?: GenomeBuild;
  needsBuild: boolean;
  buildConflict?: string;
  ambiguousId?: boolean;
  message?: string;
}

const GRCH37_ACCESSIONS = new Set([
  'NC_000001.10', 'NC_000002.11', 'NC_000003.11', 'NC_000004.11', 'NC_000005.9',
  'NC_000006.11', 'NC_000007.13', 'NC_000008.10', 'NC_000009.11', 'NC_000010.10',
  'NC_000011.9', 'NC_000012.11', 'NC_000013.10', 'NC_000014.8', 'NC_000015.9',
  'NC_000016.9', 'NC_000017.10', 'NC_000018.9', 'NC_000019.9', 'NC_000020.10',
  'NC_000021.8', 'NC_000022.10', 'NC_000023.10', 'NC_000024.9',
]);

const GRCH38_ACCESSIONS = new Set([
  'NC_000001.11', 'NC_000002.12', 'NC_000003.12', 'NC_000004.12', 'NC_000005.10',
  'NC_000006.12', 'NC_000007.14', 'NC_000008.11', 'NC_000009.12', 'NC_000010.11',
  'NC_000011.10', 'NC_000012.12', 'NC_000013.11', 'NC_000014.9', 'NC_000015.10',
  'NC_000016.10', 'NC_000017.11', 'NC_000018.10', 'NC_000019.10', 'NC_000020.11',
  'NC_000021.9', 'NC_000022.11', 'NC_000023.11', 'NC_000024.10',
]);

const CHROMOSOMES = new Set([
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
  '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', 'X', 'Y', 'MT',
]);

const UNKNOWN_MSG =
  'Use HGVS (NM_…:c.…, NC_…:g.…), a position (19-38500636-C-T), SPDI, a ClinVar VCV, an rsID or a ClinGen CA id.';

export function buildOfAccession(accession: string): GenomeBuild | null {
  const upper = accession.trim().toUpperCase();
  if (upper === 'NC_012920.1') return null;
  if (GRCH38_ACCESSIONS.has(upper)) return 'GRCh38';
  if (GRCH37_ACCESSIONS.has(upper)) return 'GRCh37';
  return null;
}

function isChromosomeAccession(accession: string): boolean {
  const upper = accession.trim().toUpperCase();
  return upper === 'NC_012920.1' || GRCH37_ACCESSIONS.has(upper) || GRCH38_ACCESSIONS.has(upper);
}

function parseBuildToken(token: string): GenomeBuild | null {
  const lower = token.trim().toLowerCase();
  const patchMatch = lower.match(/^([a-z0-9]+)\.p(\d+)$/);
  const release = patchMatch ? patchMatch[1] : lower;
  if (release === 'grch37' || release === 'hg19') return 'GRCh37';
  if (release === 'grch38' || release === 'hg38') return 'GRCh38';
  return null;
}

function normalizeChromosome(token: string): string | null {
  const bare = token.trim().replace(/^chr/i, '').toUpperCase();
  const name = bare === 'M' ? 'MT' : bare;
  return CHROMOSOMES.has(name) ? name : null;
}

function isSymbolToken(text: string): boolean {
  return text.length >= 1 && text.length <= 20 && /^[A-Za-z][A-Za-z0-9-]*$/.test(text);
}

function stripBrackets(text: string): {
  cleaned: string;
  embeddedBuild?: GenomeBuild;
  gene?: string;
  twoBuilds: boolean;
} {
  let out = '';
  let rest = text;
  const builds: GenomeBuild[] = [];
  let gene: string | undefined;

  while (true) {
    const open = rest.indexOf('(');
    if (open < 0) break;
    const close = rest.indexOf(')', open);
    if (close < 0) break;
    const inside = rest.slice(open + 1, close);
    const beforeColon = !rest.slice(0, open).includes(':') && rest.slice(close).startsWith('):');
    out += rest.slice(0, open);
    const foundBuild = parseBuildToken(inside);
    if (foundBuild) builds.push(foundBuild);
    else if (beforeColon && isSymbolToken(inside)) gene = inside.toUpperCase();
    else out += rest.slice(open, close + 1);
    rest = rest.slice(close + 1);
  }
  out += rest;
  const unique = [...new Set(builds)];
  return { cleaned: out.trim(), embeddedBuild: unique.length === 1 ? unique[0] : undefined, gene, twoBuilds: builds.length > 1 };
}

function resolveBuild(
  embeddedBuild: GenomeBuild | undefined,
  selectedBuild: GenomeBuild | undefined,
): { effectiveBuild?: GenomeBuild; buildConflict?: string } {
  if (embeddedBuild && selectedBuild && embeddedBuild !== selectedBuild) {
    return { buildConflict: `Notation names ${embeddedBuild}, but ${selectedBuild} is selected. Keep one build.` };
  }
  return { effectiveBuild: embeddedBuild ?? selectedBuild };
}

function problem(label: string, message: string, extra: Partial<RecognizedNotation> = {}): RecognizedNotation {
  return { status: 'problem', kind: 'problem', label, needsBuild: false, message, ...extra };
}

function recognizeIdentifier(text: string): RecognizedNotation | null {
  const upper = text.toUpperCase();
  if (/^RS\d+$/.test(upper)) {
    return {
      status: 'valid', kind: 'dbsnp', label: 'dbSNP rsID', needsBuild: false, ambiguousId: true,
      message: 'An rsID may match several alleles; choose one after checking the registry.',
    };
  }
  if (/^VCV\d+(?:\.\d+)?$/.test(upper)) {
    return { status: 'valid', kind: 'clinvar_vcv', label: 'ClinVar Variation ID', needsBuild: false };
  }
  if (/^(?:RCV|SCV)\d+(?:\.\d+)?$/.test(upper)) {
    return problem('ClinVar record accession', `${upper} is one ClinVar record, not the variant. Use the variation (VCV…) it belongs to.`);
  }
  if (/^CA\d+$/.test(upper)) {
    return { status: 'valid', kind: 'clingen_allele', label: 'ClinGen Allele ID', needsBuild: false };
  }
  return null;
}

function recognizeSpdi(text: string, selectedBuild?: GenomeBuild): RecognizedNotation | null {
  const parts = text.split(':');
  if (parts.length !== 4) return null;
  const [accession, pos, deleted, inserted] = parts;
  if (!isChromosomeAccession(accession) || !/^\d+$/.test(pos)) return null;
  if (!(/^[ACGTacgt]*$/.test(deleted) || /^\d+$/.test(deleted)) || !/^[ACGTacgt]*$/.test(inserted)) return null;
  const embeddedBuild = buildOfAccession(accession) ?? undefined;
  const { effectiveBuild, buildConflict } = resolveBuild(embeddedBuild, selectedBuild);
  return {
    status: buildConflict ? 'problem' : 'valid', kind: 'spdi', label: 'SPDI',
    embeddedBuild, effectiveBuild, needsBuild: false, buildConflict, message: buildConflict,
  };
}

function recognizePosition(
  text: string,
  embeddedBuild: GenomeBuild | undefined,
  selectedBuild: GenomeBuild | undefined,
): RecognizedNotation | null {
  const tokens = text.split(/[-:>\/\s]+/).filter(Boolean);
  if (tokens.length !== 4 && tokens.length !== 5) return null;
  const [chrom, pos, ref, alt] = tokens.length === 4 ? tokens : [tokens[0], tokens[1], tokens[3], tokens[4]];
  if (!normalizeChromosome(chrom) || !/^[1-9]\d*$/.test(pos)) return null;
  if (!/^[ACGTacgt]+$/.test(ref) || !/^[ACGTacgt]+$/.test(alt) || ref.toUpperCase() === alt.toUpperCase()) return null;
  const { effectiveBuild, buildConflict } = resolveBuild(embeddedBuild, selectedBuild);
  const needsBuild = !effectiveBuild;
  return {
    status: buildConflict ? 'problem' : needsBuild ? 'needs_build' : 'valid',
    kind: 'position', label: 'Genomic position', embeddedBuild, effectiveBuild, needsBuild, buildConflict,
    message: buildConflict ?? (needsBuild ? 'Choose GRCh37 or GRCh38; bare coordinates never guess a build.' : undefined),
  };
}

function recognizeTranscriptHgvs(
  reference: string,
  embeddedBuild: GenomeBuild | undefined,
  selectedBuild: GenomeBuild | undefined,
  gene: string | undefined,
  protein: string | undefined,
): RecognizedNotation {
  const upper = reference.toUpperCase();
  if (!upper) return problem('Missing transcript', 'Name the transcript before c., for example NM_000540.3:c.7354C>T.');
  if (/^(?:NP_|XP_|YP_|ENSP)/.test(upper)) return problem('Protein accession', 'NP_ is a protein; c. positions belong to a transcript such as NM_….');
  const accessionLike = upper.includes('_') || upper.startsWith('ENST') || upper.startsWith('LRG');
  if (!accessionLike && isSymbolToken(reference)) {
    return problem('Gene instead of transcript', `${reference} is a gene, not a transcript. Name the versioned transcript (for example NM_000540.3:c.…).`, { gene: upper });
  }
  if (!(upper.startsWith('LRG') || /\.\d+$/.test(upper))) {
    return problem('Unversioned transcript', `Add the version to ${reference} (for example ${reference}.3): versions can number bases differently.`, { transcript: upper, gene });
  }
  return {
    status: 'valid', kind: 'transcript_hgvs', label: 'Transcript HGVS',
    transcript: upper, gene, protein, embeddedBuild, effectiveBuild: embeddedBuild ?? selectedBuild, needsBuild: false,
  };
}

function recognizeGenomicHgvs(
  reference: string,
  embeddedBuild: GenomeBuild | undefined,
  selectedBuild: GenomeBuild | undefined,
): RecognizedNotation {
  if (!reference) return problem('Missing genomic reference', 'Name a RefSeq chromosome accession (NC_…) or chromosome before g..');
  const isBareChrom = normalizeChromosome(reference) !== null;
  const accBuild = isBareChrom ? undefined : buildOfAccession(reference) ?? undefined;
  if (accBuild && embeddedBuild && accBuild !== embeddedBuild) {
    const msg = `Accession names ${accBuild}, but ${embeddedBuild} is also stated. Keep one build.`;
    return problem('Conflicting genome builds', msg, { buildConflict: msg });
  }
  const combinedEmbedded = accBuild ?? embeddedBuild;
  const { effectiveBuild, buildConflict } = resolveBuild(combinedEmbedded, selectedBuild);
  const needsBuild = isBareChrom && !effectiveBuild;
  return {
    status: buildConflict ? 'problem' : needsBuild ? 'needs_build' : 'valid',
    kind: 'genomic_hgvs', label: 'Genomic HGVS', embeddedBuild: combinedEmbedded, effectiveBuild, needsBuild, buildConflict,
    message: buildConflict ?? (needsBuild ? 'Choose GRCh37 or GRCh38 for a bare chromosome HGVS string.' : undefined),
  };
}

function recognizeHgvs(
  text: string,
  embeddedBuild: GenomeBuild | undefined,
  selectedBuild: GenomeBuild | undefined,
  gene: string | undefined,
  protein: string | undefined,
): RecognizedNotation {
  const colonIdx = text.indexOf(':');
  const reference = colonIdx >= 0 ? text.slice(0, colonIdx).trim() : '';
  const body = colonIdx >= 0 ? text.slice(colonIdx + 1).trim() : text;
  if (colonIdx >= 0 && !/^[cgnmpr]\./i.test(body)) {
    return recognizeSpdi(text, selectedBuild) ?? problem('Unrecognized notation', UNKNOWN_MSG);
  }
  const prefix = body.slice(0, 2);
  if (/^[A-Z]\./.test(prefix)) return problem('HGVS prefix case', 'HGVS types are lower case: c., g., n., m.');
  if (prefix === 'p.') {
    return problem('Protein notation only', 'A protein change alone is not enough: several DNA changes give the same protein change. Type the DNA change (c. or g.), a position, or an id.', { protein: body });
  }
  if (prefix === 'c.' || prefix === 'n.') return recognizeTranscriptHgvs(reference, embeddedBuild, selectedBuild, gene, protein);
  if (prefix === 'g.' || prefix === 'm.') return recognizeGenomicHgvs(reference, embeddedBuild, selectedBuild);
  return problem('Unrecognized notation', UNKNOWN_MSG);
}

export function recognizeVariantNotation(input: string, selectedBuild?: GenomeBuild): RecognizedNotation {
  const trimmed = input.trim();
  if (!trimmed) return { status: 'empty', kind: 'empty', label: 'No variant entered', needsBuild: false };
  const proteinMatch = trimmed.match(/^(\S+)\s+\((p\.[^)]+)\)$/i);
  const core = proteinMatch ? proteinMatch[1] : trimmed;
  const protein = proteinMatch ? proteinMatch[2] : undefined;
  const { cleaned, embeddedBuild, gene, twoBuilds } = stripBrackets(core);
  if (twoBuilds) {
    return problem('Two genome builds', 'This names two genome builds. Keep one.', { buildConflict: 'This names two genome builds. Keep one.' });
  }
  const ident = recognizeIdentifier(cleaned);
  if (ident) return ident;
  if ((cleaned.includes('.') && cleaned.includes(':')) || /^[cgnmpr]\./i.test(cleaned)) {
    return recognizeHgvs(cleaned, embeddedBuild, selectedBuild, gene, protein);
  }
  const spdi = recognizeSpdi(cleaned, selectedBuild);
  if (spdi) return spdi;
  const pos = recognizePosition(cleaned, embeddedBuild, selectedBuild);
  if (pos) return pos;
  if (/^[A-Z][a-z]{2}\d+/.test(cleaned) || /^p\./i.test(cleaned)) {
    return problem('Protein notation only', 'A protein change alone is not enough: several DNA changes give the same protein change. Type the DNA change (c. or g.), a position, or an id.', { protein: cleaned });
  }
  return problem('Unrecognized notation', UNKNOWN_MSG, { gene, protein });
}
