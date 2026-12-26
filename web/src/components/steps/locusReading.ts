import { readLocus, type HelperTables } from '../../reviewEngine';
import { countOf, firstError, parseOptionalCount, parseOptionalNumber, readSafely } from './HelperValidation';

export interface LocusFields {
  yieldText: string;
  variantsOnAllele: string;
  /** Other genes can cause the same phenotype too, so PP1 may count. */
  pp1Allowed: boolean;
  /** Families that were typed, by kind of segregation. */
  families: Record<string, string>;
}

export const EMPTY_LOCUS: LocusFields = { yieldText: '', variantsOnAllele: '1', pp1Allowed: false, families: {} };

function parseFields(locus: NonNullable<HelperTables['locusEvidence']>, fields: LocusFields) {
  const diagnosticYield = parseOptionalNumber(fields.yieldText, 'PP4 diagnostic yield', { min: 0, max: 100, example: '60' });
  const variants = parseOptionalCount(fields.variantsOnAllele, 'Variants on allele', { min: 1, example: '1' });
  const families = locus.segregation.map(({ id, label }) => ({
    kind_id: id,
    parsed: parseOptionalCount(fields.families[id] ?? '', label, { example: '1' }),
  }));
  return {
    error: firstError([diagnosticYield, variants, ...families.map((f) => f.parsed)]),
    diagnosticYield: diagnosticYield.ok ? diagnosticYield.value : null,
    // An empty box means the usual case: one variant on the allele.
    variants: countOf(variants) || 1,
    segregation: families.map(({ kind_id, parsed }) => ({ kind_id, count: countOf(parsed) })),
  };
}

/** What the engine reads from the boxes. There is no reading before a yield or a family is typed. */
export function readLocusFields(locus: HelperTables['locusEvidence'], fields: LocusFields) {
  if (!locus) return { result: null, error: null };
  const { error, diagnosticYield, variants, segregation } = parseFields(locus, fields);
  if (error) return { result: null, error };
  if (diagnosticYield === null && segregation.every((s) => s.count === 0)) return { result: null, error: null };
  const safe = readSafely(() =>
    readLocus({
      diagnostic_yield: diagnosticYield,
      variants_on_allele: variants,
      segregation_counts: segregation,
      pp1_allowed: fields.pp1Allowed,
    }),
  );
  return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
}
