import { describe, expect, it } from 'vitest';
import { scoreBadgeForItem } from './scoreBadge';

describe('scoreBadgeForItem', () => {
  it('colors calibrated REVEL, AlphaMissense and SpliceAI scores using PP3/BP4 bands', () => {
    expect(scoreBadgeForItem('REVEL (gnomAD v4.1)', 'Computational prediction · score 0.828')).toEqual({
      label: 'PP3 Moderate',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('REVEL (Ensembl VEP)', 'CUX2 NM_015267.4: score 0.405')).toEqual({
      label: '0.405 · Indeterminate',
      cls: 'panel-amber',
    });
    expect(scoreBadgeForItem('REVEL (Ensembl VEP)', 'score 0.120')).toEqual({
      label: 'BP4 Moderate',
      cls: 'panel-green',
    });
    expect(scoreBadgeForItem('AlphaMissense (ProtVar)', 'CUX2 O14529 (Tyr93His): 0.8583 (PATHOGENIC)')).toEqual({
      label: 'PP3 Supporting',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('SpliceAI (Ensembl VEP)', 'CUX2: max delta 0.25 (AG 0.00, AL 0.25)')).toEqual({
      label: 'Δ 0.25 · PP3 Supporting',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('SpliceAI (gnomAD v4.1)', 'Computational prediction · score 0.00')).toEqual({
      label: 'Δ 0.00 · BP4 Supporting',
      cls: 'panel-green',
    });
  });

  it('colors uncalibrated reference predictors without inventing ACMG codes', () => {
    expect(scoreBadgeForItem('CADD (ProtVar)', 'CUX2 · PHRED-scaled score 26.6')).toEqual({
      label: 'PHRED 26.6',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('popEVE (ProtVar)', 'CUX2 · missense · score -3.824')).toEqual({
      label: '-3.824',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('EVE (ProtVar)', 'CUX2 · missense · score 7.509')).toEqual({
      label: '7.509',
      cls: 'panel-red',
    });
    expect(scoreBadgeForItem('ESM-1v (ProtVar)', 'CUX2 · missense · score -2.821')).toEqual({
      label: '-2.821',
      cls: 'panel-amber',
    });
  });

  it('colors gnomAD v4.1 population statuses and gene-validity ratings', () => {
    expect(
      scoreBadgeForItem('gnomAD v4.1', 'Absent from gnomAD v4.1 exomes and genomes (12-111263815-T-C)'),
    ).toEqual({ label: 'Absent · 0 alleles', cls: 'panel-amber' });
    expect(scoreBadgeForItem('gnomAD v4.1 exomes', '100 of 1000 alleles (AF 0.100)')).toEqual({
      label: 'AF 0.100',
      cls: 'panel-green',
    });
    expect(scoreBadgeForItem('Epilepsy', 'Definitive · AD · MONDO:0100062')).toEqual({
      label: 'Definitive',
      cls: 'panel-green',
    });
  });
});
