import type { GenomeBuild, RecognizedNotation } from '../generated/engine';
import { is_grch38_substitution, recognize_variant_json } from '../pkg/classivar_wasm.js';

/** Read a variant description with the same Rust reader as the desktop. */
export function recognizeVariantNotation(input: string, selectedBuild?: GenomeBuild): RecognizedNotation {
  return JSON.parse(recognize_variant_json(input, selectedBuild)) as RecognizedNotation;
}

/** The frequency and prediction services are only asked about these changes. */
export function isSingleSubstitutionGrch38(value: string | null | undefined): boolean {
  return is_grch38_substitution(value?.trim() ?? '');
}
