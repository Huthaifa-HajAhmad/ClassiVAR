import type { GenomeBuild, RecognizedNotation } from '../generated/engine';
import { is_grch38_small_change, is_grch38_substitution, recognize_variant_json } from '../pkg/classivar_wasm.js';
import type { VariantIdentity } from './types';

/** Read a variant description with the same Rust reader as the desktop. */
export function recognizeVariantNotation(input: string, selectedBuild?: GenomeBuild): RecognizedNotation {
  return JSON.parse(recognize_variant_json(input, selectedBuild)) as RecognizedNotation;
}

export type VariantSource = 'gnomad' | 'protvar' | 'vep';

/** The sources that can be asked about this change. None for a form that no source covers. */
export function variantSourcesFor(value: string | null | undefined): readonly VariantSource[] {
  const hgvs = value?.trim() ?? '';
  if (!is_grch38_small_change(hgvs)) return [];
  return is_grch38_substitution(hgvs) ? ['gnomad', 'protvar', 'vep'] : ['gnomad', 'vep'];
}

/** One changed base: the only change that ProtVar covers. */
export function isSingleSubstitutionGrch38(value: string | null | undefined): boolean {
  return is_grch38_substitution(value?.trim() ?? '');
}

/** True when the allele is the reference itself: HGVS ending in "=", or the same base on both sides. */
export function isUnchangedAllele(identity: VariantIdentity): boolean {
  // The DNA forms decide. The protein form also ends in "=" for a real change that keeps the amino acid.
  const hgvs = identity.grch38 ?? identity.grch37 ?? identity.mane_select ?? identity.coding[0] ?? '';
  return /=$/.test(hgvs) || /(?<![ACGT])([ACGT]+)>\1$/.test(hgvs);
}
