import { describe, expect, it } from 'vitest';
import type { Tool } from '../generated/lookup';
import { resetCustomRules, setCustomRules } from '../reviewEngine';
import { builtinRules } from '../test-fixtures/engineBytes';
import { badgeForItem, scoreContext } from './scoreBadge';

const scored = (tool: Tool, value: number, chosen: Tool | null = tool) =>
  badgeForItem({ measure: { kind: 'score', tool, value } }, chosen);

describe('badgeForItem', () => {
  it('colors calibrated REVEL, AlphaMissense and SpliceAI scores using PP3/BP4 bands', () => {
    expect(scored('revel', 0.828)).toEqual({ label: 'PP3 Moderate', cls: 'panel-red' });
    expect(scored('revel', 0.405)).toEqual({ label: '0.405 · Indeterminate', cls: 'panel-amber' });
    expect(scored('spliceai', 0.19999)?.label).toBe('Δ 0.19999 · Indeterminate');
    expect(scored('revel', 0.12)).toEqual({ label: 'BP4 Moderate', cls: 'panel-green' });
    expect(scored('alphamissense', 0.8583)).toEqual({ label: 'PP3 Supporting', cls: 'panel-red' });
    expect(scored('spliceai', 0.25)).toEqual({ label: 'Δ 0.25 · PP3 Supporting', cls: 'panel-red' });
    expect(scored('spliceai', 0)).toEqual({ label: 'Δ 0 · BP4 Supporting', cls: 'panel-green' });
  });

  it('shows a strength only for the tool the curator chose', () => {
    expect(scored('alphamissense', 0.9916, 'revel')).toEqual({ label: '0.9916', cls: 'neutral' });
    expect(scored('alphamissense', 0.9916, null)).toEqual({ label: '0.9916', cls: 'neutral' });
  });

  it('shows tools without a calibrated table as a plain number, with no colour that suggests a class', () => {
    const neutral = (label: string) => ({ label, cls: 'neutral' });
    expect(scored('cadd', 26.6)).toEqual(neutral('PHRED 26.6'));
    expect(scored('popeve', -3.82418)).toEqual(neutral('-3.824'));
    expect(scored('eve', 7.509)).toEqual(neutral('7.509'));
    expect(scored('esm1v', -2.821)).toEqual(neutral('-2.821'));
    expect(scored('pangolin', -0.02)).toEqual(neutral('Δ -0.02'));
  });

  it('follows the loaded rule file, not the published limits', async () => {
    const builtin = await builtinRules();
    const higherLimit = builtin.replace('{ strength = "supporting", at = 0.644 }', '{ strength = "supporting", at = 0.75 }');
    expect(higherLimit).not.toBe(builtin);
    try {
      setCustomRules(higherLimit);
      expect(scored('revel', 0.7)).toEqual({ label: '0.7 · Indeterminate', cls: 'panel-amber' });
    } finally {
      resetCustomRules();
    }
    expect(scored('revel', 0.7)?.label).toBe('PP3 Supporting');
  });

  it('tells absent, not covered and a measured frequency apart', () => {
    expect(badgeForItem({ measure: { kind: 'absent' } })).toEqual({ label: 'Absent · 0 alleles', cls: 'panel-amber' });
    expect(badgeForItem({ measure: { kind: 'no_coverage' } })).toEqual({ label: 'AN = 0 · No coverage', cls: 'panel-amber' });
    expect(badgeForItem({ measure: { kind: 'frequency', value: 6.84339e-7 } })).toEqual({ label: 'AF 6.843e-7', cls: 'neutral' });
    expect(badgeForItem({ measure: { kind: 'frequency', value: 0 } })?.label).toBe('AF 0');
    expect(badgeForItem({ measure: { kind: 'citations' } })).toBeNull();
  });

  it('shows a gene rating in the words of its source', () => {
    const link = { disease_id: null, inheritance: 'unknown', suggested_decision: null } as const;
    expect(badgeForItem({ gene_link: { ...link, rating: 'Definitive', support: 'high' } })).toEqual({
      label: 'Definitive',
      cls: 'panel-green',
    });
    expect(badgeForItem({ gene_link: { ...link, rating: 'red (low)', support: 'low' } })?.cls).toBe('panel-red');
    expect(badgeForItem({ gene_link: { ...link, rating: 'not rated', support: 'unknown' } })?.cls).toBe('neutral');
    expect(badgeForItem({})).toBeNull();
  });

  it('says what a score looks at, and when the loaded rules have no cut-off for it', () => {
    const context = (tool: Tool) => scoreContext({ kind: 'score', tool, value: 0.5 });
    const uncalibrated = 'No calibrated cut-off in the loaded rules: shown for context only.';
    expect(context('revel')).toEqual({ looksAt: 'Protein effect', caveat: null });
    expect(context('spliceai')).toEqual({ looksAt: 'Splicing', caveat: null });
    expect(context('pangolin')).toEqual({ looksAt: 'Splicing', caveat: uncalibrated });
    expect(context('popeve')).toEqual({ looksAt: 'Protein effect', caveat: uncalibrated });
    expect(context('cadd')).toEqual({ looksAt: null, caveat: uncalibrated });
    expect(scoreContext({ kind: 'frequency', value: 0 })).toEqual({ looksAt: null, caveat: null });
    expect(scoreContext(undefined)).toEqual({ looksAt: null, caveat: null });
  });
});
