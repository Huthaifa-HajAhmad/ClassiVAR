import { describe, expect, it } from 'vitest';
import { clingenItem, g2pItem, panelItem } from '../test-fixtures/lookupItems';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import {
  collectInheritanceSuggestions,
  collectMondoSuggestions,
  filterSuggestions,
  geneLookupSuggestions,
  recognizeVariantNotation,
  suggestConditionsFromReports,
  suggestGenesForCase,
} from './intake';

describe('intake notation recognition', () => {
  it('takes the build from the chromosome accession and none from the mitochondrial one', () => {
    const buildOf = (accession: string) => recognizeVariantNotation(`${accession}:g.100A>G`).embeddedBuild;
    expect(buildOf('NC_000019.10')).toBe('GRCh38');
    expect(buildOf('NC_000019.9')).toBe('GRCh37');
    expect(buildOf('nc_000017.11')).toBe('GRCh38');
    expect(buildOf('NC_012920.1')).toBeUndefined();
    expect(buildOf('NC_000019.99')).toBeUndefined();
  });

  it('recognizes transcript HGVS with optional bracketed gene and trailing protein', () => {
    const parsed = recognizeVariantNotation('NM_000540.3(RYR1):c.7354C>T (p.Arg2452Trp)');
    expect(parsed.status).toBe('valid');
    expect(parsed.kind).toBe('transcript_hgvs');
    expect(parsed.transcript).toBe('NM_000540.3');
    expect(parsed.gene).toBe('RYR1');
    expect(parsed.protein).toBe('p.Arg2452Trp');
    expect(parsed.needsBuild).toBe(false);
  });

  it('requires explicit build for bare coordinates and never guesses one', () => {
    const bare = recognizeVariantNotation('19-38500636-C-T');
    expect(bare.status).toBe('needs_build');
    expect(bare.kind).toBe('position');
    expect(bare.needsBuild).toBe(true);
    expect(bare.effectiveBuild).toBeUndefined();

    const withSelected = recognizeVariantNotation('19-38500636-C-T', 'GRCh38');
    expect(withSelected.status).toBe('valid');
    expect(withSelected.effectiveBuild).toBe('GRCh38');
    expect(withSelected.needsBuild).toBe(false);

    const withEmbedded = recognizeVariantNotation('19-38500636-C-T (hg19)');
    expect(withEmbedded.status).toBe('valid');
    expect(withEmbedded.embeddedBuild).toBe('GRCh37');
    expect(withEmbedded.effectiveBuild).toBe('GRCh37');
  });

  it('flags conflicting builds between notation and selected build without guessing', () => {
    const conflict = recognizeVariantNotation('NC_000019.10:g.38500636C>T', 'GRCh37');
    expect(conflict.status).toBe('problem');
    expect(conflict.buildConflict).toMatch(/GRCh38.*GRCh37/i);

    const twoBuilds = recognizeVariantNotation('19-38500636-C-T (GRCh38) (GRCh37)');
    expect(twoBuilds.status).toBe('problem');
    expect(twoBuilds.message).toMatch(/two genome builds/i);
  });

  it('recognizes identifiers and flags rsID ambiguity and invalid notations clearly', () => {
    const ca = recognizeVariantNotation('CA024770');
    expect(ca.status).toBe('valid');
    expect(ca.kind).toBe('clingen_allele');

    const vcv = recognizeVariantNotation('VCV000065979.1');
    expect(vcv.status).toBe('valid');
    expect(vcv.kind).toBe('clinvar_vcv');

    const rs = recognizeVariantNotation('rs118192124');
    expect(rs.status).toBe('valid');
    expect(rs.kind).toBe('dbsnp');
    expect(rs.ambiguousId).toBe(true);

    const spdi = recognizeVariantNotation('NC_000019.10:38500635:C:T');
    expect(spdi.status).toBe('valid');
    expect(spdi.kind).toBe('spdi');
    expect(spdi.embeddedBuild).toBe('GRCh38');

    const geneInstead = recognizeVariantNotation('RYR1:c.7354C>T');
    expect(geneInstead.status).toBe('problem');
    expect(geneInstead.gene).toBe('RYR1');
    expect(geneInstead.message).toMatch(/gene, not a transcript/i);

    expect(recognizeVariantNotation('NM_000540:c.7354C>T').message).toMatch(/version/i);
    expect(recognizeVariantNotation('p.Arg2452Trp').message).toMatch(/protein change alone/i);
    expect(recognizeVariantNotation('RCV000012345').message).toMatch(/ClinVar record/i);
  });
});

describe('intake suggestions', () => {
  it('suggests deduplicated genes from confirmed identity, notation, and opt-in recents', () => {
    const suggestions = suggestGenesForCase(
      {
        ...REAL_RYR1_CASE,
        variant: 'NM_000540.3(RYR1):c.7354C>T',
        gene: '',
      },
      ['RYR1', 'BRCA1'],
    );
    expect(suggestions.map((s) => s.symbol)).toEqual(['RYR1', 'BRCA1']);
    expect(suggestions[0]!.provenance).toBe('confirmed');
    expect(suggestions[0]!.source).toMatch(/Allele Registry/i);
    expect(suggestions[1]!.provenance).toBe('suggested');
    expect(suggestions[1]!.source).toMatch(/Recent/i);
  });

  it('extracts condition, MONDO, and inheritance suggestions from existing lab reports', () => {
    const conditions = suggestConditionsFromReports(REAL_RYR1_CASE);
    expect(conditions).toHaveLength(2);
    expect(conditions[0]!.name).toBe('malignant hyperthermia, susceptibility to, 1');
    expect(conditions[0]!.mondo).toBe('MONDO:0007783');
    expect(conditions[0]!.source).toMatch(/Malignant Hyperthermia/i);
    expect(conditions[1]!.mondo).toBe('MONDO:0100150');

    const mondos = collectMondoSuggestions(conditions);
    expect(mondos.map((m) => m.mondo)).toEqual(['MONDO:0007783', 'MONDO:0100150']);
  });

  it('turns ClinGen, G2P and PanelApp records into sourced suggestions without auto-deciding', () => {
    const clingen = geneLookupSuggestions('clingen', {
      ok: true,
      source: 'ClinGen Gene-Disease Validity',
      fetched_on: '2026-12-21',
      data: [
        clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive'),
        clingenItem('Malignant hyperthermia susceptibility', null, 'autosomal_dominant'),
        clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive'),
      ],
    });
    expect(clingen.conditions).toHaveLength(2);
    expect(clingen.conditions[0]).toMatchObject({
      name: 'RYR1-related myopathy',
      mondo: 'MONDO:0100150',
      inheritance: 'autosomal_recessive',
      validityHint: 'established',
      validityLabel: 'Definitive',
      provenance: 'retrieved',
    });
    expect(clingen.conditions[1]!.mondo).toBeUndefined();

    expect(clingen.conditions[0]).toEqual({
      key: 'clingen|ryr1-related myopathy|MONDO:0100150|autosomal_recessive',
      name: 'RYR1-related myopathy',
      mondo: 'MONDO:0100150',
      inheritance: 'autosomal_recessive',
      validityHint: 'established',
      validityLabel: 'Definitive',
      source: 'ClinGen Gene-Disease Validity (2026-12-21)',
      provenance: 'retrieved',
    });

    const g2p = geneLookupSuggestions('g2p', {
      ok: true,
      source: 'Gene2Phenotype (EMBL-EBI)',
      fetched_on: '2026-12-21',
      data: [g2pItem('RYR1-related myopathy', 'autosomal_dominant')],
    });
    expect(g2p.conditions[0]!.inheritance).toBe('autosomal_dominant');
    expect(g2p.conditions[0]!.validityHint).toBeUndefined();
    expect(g2p.conditions[0]!.validityLabel).toBeUndefined();

    const panel = geneLookupSuggestions('panelapp-uk', {
      ok: true,
      source: 'PanelApp England',
      fetched_on: '2026-12-21',
      data: [panelItem('Congenital myopathy', 'unknown'), panelItem('Malignant hyperthermia', 'autosomal_dominant')],
    });
    expect(panel.conditions).toHaveLength(0);
    expect(panel.inheritances.map((i) => i.context)).toEqual(['Malignant hyperthermia']);

    const combined = collectInheritanceSuggestions(clingen.conditions, panel.inheritances);
    expect(new Set(combined.map((i) => i.inheritance))).toEqual(new Set(['autosomal_recessive', 'autosomal_dominant']));
  });

  it('filters suggestions case-insensitively across multiple terms', () => {
    const conditions = suggestConditionsFromReports(REAL_RYR1_CASE);
    const filtered = filterSuggestions(
      conditions,
      '0100150 myopathy',
      (c) => `${c.name} ${c.mondo ?? ''} ${c.source}`,
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0]!.mondo).toBe('MONDO:0100150');
  });
});
