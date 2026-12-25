import { describe, expect, it } from 'vitest';
import { resetCustomRules, setCustomRules } from '../reviewEngine';
import { builtinRules } from '../test-fixtures/engineBytes';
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

  it('reads a score written with an exponent as the number it is', () => {
    expect(scoreBadgeForItem('REVEL (Ensembl VEP)', 'score 1.0e-2')).toEqual(
      scoreBadgeForItem('REVEL (Ensembl VEP)', 'score 0.010'),
    );
    expect(scoreBadgeForItem('AlphaMissense (ProtVar)', 'CUX2: 9.0E-2 (BENIGN)')?.cls).toBe('panel-green');
  });

  it('shows tools without a calibrated table as a plain number, with no colour that suggests a class', () => {
    const neutral = (label: string) => ({ label, cls: 'neutral' });
    expect(scoreBadgeForItem('CADD (ProtVar)', 'CUX2 · PHRED-scaled score 26.6')).toEqual(neutral('PHRED 26.6'));
    expect(scoreBadgeForItem('popEVE (ProtVar)', 'CUX2 · missense · score -3.824')).toEqual(neutral('-3.824'));
    expect(scoreBadgeForItem('EVE (ProtVar)', 'CUX2 · missense · score 7.509')).toEqual(neutral('7.509'));
    expect(scoreBadgeForItem('ESM-1v (ProtVar)', 'CUX2 · missense · score -2.821')).toEqual(neutral('-2.821'));
    expect(scoreBadgeForItem('Pangolin (gnomAD v4.1)', 'Computational prediction · score -0.0200')).toEqual(neutral('Δ -0.0200'));
  });

  it('follows the loaded rule file, not the published limits', async () => {
    const builtin = await builtinRules();
    const higherLimit = builtin.replace('{ strength = "supporting", at = 0.644 }', '{ strength = "supporting", at = 0.75 }');
    expect(higherLimit).not.toBe(builtin);
    try {
      setCustomRules(higherLimit);
      expect(scoreBadgeForItem('REVEL (gnomAD v4.1)', 'score 0.700')).toEqual({ label: '0.700 · Indeterminate', cls: 'panel-amber' });
    } finally {
      resetCustomRules();
    }
    expect(scoreBadgeForItem('REVEL (gnomAD v4.1)', 'score 0.700')?.label).toBe('PP3 Supporting');
  });

  it('colors gnomAD v4.1 population statuses and gene-validity ratings', () => {
    expect(
      scoreBadgeForItem('gnomAD v4.1', 'Absent from gnomAD v4.1 exomes and genomes (12-111263815-T-C)'),
    ).toEqual({ label: 'Absent · 0 alleles', cls: 'panel-amber' });
    expect(scoreBadgeForItem('gnomAD v4.1 exomes', '100 of 1000 alleles (AF 0.100)')).toEqual({
      label: 'AF 0.100',
      cls: 'neutral',
    });
    expect(scoreBadgeForItem('Epilepsy', 'Definitive · AD · MONDO:0100062')).toEqual({
      label: 'Definitive',
      cls: 'panel-green',
    });
  });
});
