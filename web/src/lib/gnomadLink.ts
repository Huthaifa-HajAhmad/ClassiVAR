import { isSingleSubstitutionGrch38 } from './caseHelpers';

/** The substitution as public browsers write it, such as 19-38500636-C-T, or null for any other change. */
export function variantSlug(grch38: string | null | undefined): string | null {
  if (!grch38 || !isSingleSubstitutionGrch38(grch38)) return null;
  const match = grch38.trim().match(/^NC_0*(\d+)\.\d+:g\.(\d+)([ACGT])>([ACGT])$/);
  if (!match) return null;
  const [, number, position, from, to] = match;
  const chromosome = number === '23' ? 'X' : number === '24' ? 'Y' : number;
  return `${chromosome}-${position}-${from}-${to}`;
}

/** The gnomAD page of one substitution, or null when its GRCh38 position cannot be written that way. */
export function gnomadVariantUrl(grch38: string | null | undefined): string | null {
  const slug = variantSlug(grch38);
  return slug && `https://gnomad.broadinstitute.org/variant/${slug}?dataset=gnomad_r4`;
}
