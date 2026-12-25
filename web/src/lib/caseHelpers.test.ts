import { describe, expect, it } from 'vitest';
import {
  addObservation,
  applyRegistryIdentity,
  clearVariantDependentState,
  compareConditions,
  formatLookupObservationFinding,
  hasVariantEvidenceConflict,
  isSameAlleleIdentity,
  normalizeCaseForSave,
  removeRecord,
  safeCaseFilename,
  summarizeVariantEvidence,
  updateConditionWithDependencies,
  validateLookupQuery,
} from './caseHelpers';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';

describe('caseHelpers', () => {
  it('keeps observations linked to the same lab when a report is removed', () => {
    const file = { ...REAL_RYR1_CASE, comparison_record: 1 };
    const remaining = removeRecord(file, 0);
    expect(remaining.comparison_record).toBe(0);
    expect(remaining.review?.observations?.[0]!.report).toBe(0);
    const removed = removeRecord(file, 1);
    expect(removed.comparison_record).toBeUndefined();
    expect(removed.review?.observations?.[0]!.report).toBeNull();
    expect(removed.review?.observations?.[0]!.source).toEqual(file.review?.observations?.[0]!.source);
  });

  it('validates endpoint-specific lookup queries', () => {
    expect(validateLookupQuery('registry', '19-38500636-C-T', 'GRCh38')).toBeNull();
    expect(validateLookupQuery('registry', '19-38500636-C-T')).toMatch(/which genome build/i);
    expect(validateLookupQuery('registry', 'chr19:38500636C>T')).toMatch(/not a form ClassiVAR reads/i);
    expect(validateLookupQuery('registry', 'NM_000540.3:c.7354C>T')).toBeNull();
    expect(validateLookupQuery('registry', '')).toMatch(/enter a query/i);
    expect(validateLookupQuery('clinvar', '65979')).toBeNull();
    expect(validateLookupQuery('clinvar', 'VCV000065979')).toMatch(/numeric/i);
    expect(validateLookupQuery('clingen', 'RYR1')).toBeNull();
    expect(validateLookupQuery('clingen', 'HLA-A')).toBeNull();
    expect(validateLookupQuery('clingen', 'bad gene!')).toMatch(/gene symbol/i);
    expect(validateLookupQuery('clingen', 'SMAD9_A')).toMatch(/gene symbol/i);
    expect(validateLookupQuery('clingen', 'GENE.1')).toMatch(/gene symbol/i);
    expect(validateLookupQuery('clingen', 'A'.repeat(21))).toMatch(/gene symbol/i);
    expect(validateLookupQuery('gnomad', 'NC_000019.10:g.38500636C>T')).toBeNull();
    expect(validateLookupQuery('gnomad', 'NM_000540.3:c.7354C>T')).toMatch(/NC_/i);
    expect(validateLookupQuery('vep', 'NC_000019.10:g.38500636C>T')).toBeNull();
    expect(validateLookupQuery('vep', '19-38500636-C-T')).toMatch(/NC_/i);
  });

  it('compares conditions strictly using MONDO ids', () => {
    expect(
      compareConditions(REAL_RYR1_CASE.condition, REAL_RYR1_CASE.records[0]!.condition),
    ).toBe('different');
    expect(
      compareConditions(REAL_RYR1_CASE.condition, REAL_RYR1_CASE.records[1]!.condition),
    ).toBe('same');
    expect(
      compareConditions(
        { name: 'Cystic fibrosis', inheritance: 'unknown' },
        { name: 'Mucoviscidosis', inheritance: 'unknown' },
      ),
    ).toBe('unknown');
  });

  it('applies registry identity without discarding unknown fields', () => {
    const updated = applyRegistryIdentity(
      { ...REAL_RYR1_CASE, variant: '', gene: '', identity: null },
      REAL_RYR1_CASE.identity!,
    );
    expect(updated.variant).toBe('NM_000540.3:c.7354C>T');
    expect(updated.gene).toBe('RYR1');
    expect(updated.identity?.allele_id).toBe('CA024770');
  });

  it('strips blank reasons and produces safe filenames on save', () => {
    const normalized = normalizeCaseForSave({
      ...REAL_RYR1_CASE,
      today: [{ code: 'PM2', strength: 'supporting', reason: '   ' }],
      condition: { name: ' RYR1-related myopathy ', mondo: 'mondo:0100150', inheritance: 'unknown' },
    });
    expect('reason' in normalized.today[0]!).toBe(false);
    expect(normalized.condition?.mondo).toBe('MONDO:0100150');
    expect(safeCaseFilename(normalized)).toBe('NM_000540.3_RYR1_c.7354C_T.classivar.json');
  });

  it('handles omitted optional/default core JSON fields safely', () => {
    const minimalIdentity = {
      ...REAL_RYR1_CASE.identity!,
    } as Record<string, unknown>;
    delete minimalIdentity.coding;
    const normalized = normalizeCaseForSave({
      ...REAL_RYR1_CASE,
      identity: minimalIdentity as unknown as typeof REAL_RYR1_CASE.identity,
      review: undefined,
      records: [{ label: 'Lab A', year: 2024, class: null, criteria: [] }],
    });
    expect(normalized.identity?.coding).toEqual([]);
    expect('review' in normalized).toBe(false);
    expect('condition' in normalized.records[0]!).toBe(false);
    expect('source' in normalized.records[0]!).toBe(false);
  });

  it('preserves an explicit differing gene edit when applying registry identity', () => {
    const updated = applyRegistryIdentity(
      { ...REAL_RYR1_CASE, gene: 'BRCA1', gene_decision: 'established' },
      REAL_RYR1_CASE.identity!,
    );
    expect(updated.gene).toBe('BRCA1');
    expect(updated.gene_decision).toBe('established');
  });

  it('detects variant-dependent evidence conflicts and clears dependent state explicitly', () => {
    const summary = summarizeVariantEvidence(REAL_RYR1_CASE);
    expect(summary).toMatchObject({
      appliedCriteria: 5,
      reports: 2,
      observations: 1,
      decisions: 0,
      facts: 0,
      hasAny: true,
    });

    const otherIdentity = {
      ...REAL_RYR1_CASE.identity!,
      allele_id: 'CA003404',
      grch38: 'NC_000017.11:g.43057065dup',
      grch37: 'NC_000017.10:g.41209082dup',
      mane_select: 'NM_007294.4:c.5266dup',
      gene: 'BRCA1',
      clinvar_variation: 17677,
    };

    expect(isSameAlleleIdentity(REAL_RYR1_CASE.identity, REAL_RYR1_CASE.identity)).toBe(true);
    expect(isSameAlleleIdentity(REAL_RYR1_CASE.identity, otherIdentity)).toBe(false);
    expect(hasVariantEvidenceConflict(REAL_RYR1_CASE, 'NM_007294.4:c.5266dup', otherIdentity)).toBe(true);
    expect(
      hasVariantEvidenceConflict(REAL_RYR1_CASE, REAL_RYR1_CASE.variant, REAL_RYR1_CASE.identity),
    ).toBe(false);

    const cleared = clearVariantDependentState(
      { ...REAL_RYR1_CASE, comparison_record: 1 },
      { variant: 'NM_007294.4:c.5266dup', identity: otherIdentity },
    );
    expect(cleared.variant).toBe('NM_007294.4:c.5266dup');
    expect(cleared.identity?.allele_id).toBe('CA003404');
    expect(cleared.gene).toBe('BRCA1');
    expect(cleared.gene_decision).toBe('not_decided');
    expect(cleared.today).toEqual([]);
    expect(cleared.records).toEqual([]);
    expect(cleared.comparison_record).toBeUndefined();
    expect(cleared.review).toBeUndefined();
  });

  it('clears dependent gene decision and incompatible comparison record on condition change', () => {
    const withComparison = { ...REAL_RYR1_CASE, comparison_record: 1 };
    const changedToOtherMondo = updateConditionWithDependencies(withComparison, {
      name: 'malignant hyperthermia, susceptibility to, 1',
      mondo: 'MONDO:0007783',
      inheritance: 'autosomal_dominant',
    });
    expect(changedToOtherMondo.gene_decision).toBe('not_decided');
    expect(changedToOtherMondo.comparison_record).toBeUndefined();

    const sameMondoUpdatedInheritance = updateConditionWithDependencies(withComparison, {
      name: 'RYR1-related myopathy',
      mondo: 'MONDO:0100150',
      inheritance: 'autosomal_recessive',
    });
    expect(sameMondoUpdatedInheritance.gene_decision).toBe('not_decided');
    expect(sameMondoUpdatedInheritance.comparison_record).toBe(1);
  });

  it('rejects conflicting builds and unsupported notations in registry lookup validation', () => {
    expect(validateLookupQuery('registry', 'NC_000019.10:g.38500636C>T', 'GRCh37')).toMatch(
      /GRCh38.*GRCh37/i,
    );
    expect(validateLookupQuery('registry', 'p.Arg2452Trp')).toMatch(/protein change alone/i);
    expect(validateLookupQuery('registry', 'RCV000012345')).toMatch(/ClinVar record/i);
    expect(validateLookupQuery('registry', '19-38500636-C-T (GRCh38)')).toBeNull();
  });

  it('asks gnomAD and Ensembl, but not ProtVar, about a small insertion, deletion or duplication', () => {
    for (const endpoint of ['gnomad', 'vep'] as const) {
      expect(validateLookupQuery(endpoint, 'NC_000017.11:g.43057065dup')).toBeNull();
      expect(validateLookupQuery(endpoint, 'NC_000007.14:g.117559592_117559594del')).toBeNull();
      expect(validateLookupQuery(endpoint, 'NC_000001.11:g.101_150del')).toMatch(/at most 49 bases/i);
      expect(validateLookupQuery(endpoint, 'NC_000001.11:g.100_101delinsTT')).toMatch(/at most 49 bases/i);
    }
    expect(validateLookupQuery('protvar', 'NC_000017.11:g.43057065dup')).toMatch(/single-base changes/i);
  });

  it('refuses another build, the mitochondrion and unclear bases for every variant source', () => {
    for (const endpoint of ['gnomad', 'protvar', 'vep'] as const) {
      expect(validateLookupQuery(endpoint, 'NC_000019.10:g.38500636C>T')).toBeNull();
      expect(validateLookupQuery(endpoint, 'NC_000019.9:g.38991276C>T')).toMatch(/GRCh38/i);
      expect(validateLookupQuery(endpoint, 'NC_000019.10:g.38500636c>t')).toMatch(/GRCh38/i);
      expect(validateLookupQuery(endpoint, 'NC_000019.10:g.38500636C>C')).toMatch(/GRCh38/i);
      expect(validateLookupQuery(endpoint, 'NC_012920.1:g.10A>G')).toMatch(/GRCh38/i);
    }
  });

  it('formats lookup observations without duplicate source prefix and rejects duplicates', () => {
    expect(
      formatLookupObservationFinding('gnomAD v4.1', 'Absent from gnomAD v4.1', 'gnomAD v4.1'),
    ).toBe('Absent from gnomAD v4.1');
    expect(
      formatLookupObservationFinding('AlphaMissense (ProtVar)', '0.8583', 'EMBL-EBI ProtVar', 'NC_000012.12:g.111263815T>C'),
    ).toBe('[Query NC_000012.12:g.111263815T>C] AlphaMissense (ProtVar): 0.8583');
    const once = addObservation({ ...REAL_RYR1_CASE, review: undefined }, {
      source: 'gnomAD v4.1 (2026-12-22)',
      finding: 'Absent from gnomAD v4.1',
      reason: '',
      origin: 'documented',
      verified: false,
      codes: [],
      report: null,
    });
    expect(() =>
      addObservation(once, {
        source: 'gnomAD v4.1 (2026-12-22)',
        finding: '  absent   from gnomAD v4.1 ',
        reason: '',
        origin: 'documented',
        verified: false,
        codes: [],
        report: null,
      }),
    ).toThrow(/already kept/i);
  });
});
