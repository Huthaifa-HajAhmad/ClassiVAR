import { describe, expect, it } from 'vitest';
import { BRCA1_VCV17677_SUBMISSIONS } from '../test-fixtures/clinvarBrca1';
import { planClinVarImport } from './clinvarImport';
import type { Submission } from './types';

const clean: Submission = {
  ...BRCA1_VCV17677_SUBMISSIONS[0]!,
  accession: 'SCV000123456', submitter: 'Lab A', last_evaluated: '2024-01-01', class: 'pathogenic',
  review_status: 'criteria provided', stated_criteria: 'PVS1', narrative: 'Text.', pubmed_ids: ['22185575'],
  condition: { name: 'Condition A', mondo: 'mondo:0011450', inheritance: 'unknown' },
};
const importOne = (change: Partial<Submission>) =>
  planClinVarImport([{ ...clean, ...change }], { existingRecords: [], today: '2026-12-21' });

describe('a ClinVar submission as a record', () => {
  it.each([
    ['2024-02-29', true], ['2023-02-29', false], ['2000-02-29', true], ['1900-02-29', false],
    ['2024-04-30', true], ['2024-04-31', false], ['2024-12-31', true], ['2024-01-32', false],
    ['2024-00-10', false], ['2024-13-10', false], ['2024-05-00', false], ['1899-05-05', false], ['May 2024', false],
  ])('reads the date %s as valid: %s', (last_evaluated, valid) => {
    expect(importOne({ last_evaluated }).records[0]!.year).toBe(valid ? last_evaluated : null);
  });

  it('gives no warning when every field fits, also when a field is empty or has outer spaces', () => {
    const warning = /shortened or omitted/;
    expect(importOne({}).summary).not.toMatch(warning);
    expect(importOne({ submitter: '', narrative: ' Text. ', review_status: ' criteria ' }).summary).not.toMatch(warning);
    const empty = { condition: null, last_evaluated: null, stated_criteria: null, narrative: '', pubmed_ids: [] };
    expect(importOne(empty).summary).not.toMatch(warning);
  });

  it.each<[string, Partial<Submission>]>([
    ['lab name', { submitter: 'L'.repeat(400) }],
    ['condition name', { condition: { name: 'C'.repeat(400), inheritance: 'unknown' } }],
    ['MONDO id', { condition: { name: 'Condition A', mondo: 'INVALID', inheritance: 'unknown' } }],
    ['MONDO id without a name', { condition: { name: ' ', mondo: 'MONDO:0011450', inheritance: 'unknown' } }],
    ['accession', { accession: 'S'.repeat(400) }],
    ['review status', { review_status: 'r'.repeat(400) }],
    ['date', { last_evaluated: '2023-02-29' }],
    ['criteria', { stated_criteria: Array.from({ length: 99 }, () => 'PS4').join(', ') }],
    ['narrative', { narrative: 'n'.repeat(4000) }],
    ['PubMed ids', { pubmed_ids: ['22185575', 'bad'] }],
  ])('warns when the %s does not fit', (_, change) => {
    expect(importOne(change).summary).toMatch(/shortened or omitted/);
  });
});
