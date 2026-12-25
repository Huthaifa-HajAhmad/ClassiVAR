import { describe, expect, it } from 'vitest';
import { compareConditions, validateLookupQuery } from './caseHelpers';
import type { LookupEndpoint } from './types';

const SUBSTITUTION = 'NC_000019.10:g.38500636C>T';
const NEEDS_SMALL_CHANGE =
  'This lookup needs one changed base, or an insertion, deletion or duplication of at most 49 bases, on a GRCh38 chromosome (for example, NC_000017.11:g.43057065dup).';
const NEEDS_ONE_BASE =
  'ProtVar covers single-base changes on a GRCh38 chromosome only (for example, NC_000019.10:g.38500636C>T).';
const NEEDS_GENE = 'Enter a valid gene symbol (for example, RYR1 or BRCA1).';

describe('validateLookupQuery', () => {
  it.each<[LookupEndpoint, string, string]>([
    ['clinvar', ' 65979 ', 'ClinVar lookup requires a numeric variation ID (for example, 65979).'],
    ['gnomad', ` ${SUBSTITUTION} `, NEEDS_SMALL_CHANGE],
    ['protvar', SUBSTITUTION, NEEDS_ONE_BASE],
    ['vep', SUBSTITUTION, NEEDS_SMALL_CHANGE],
    ['clingen', ' RYR1 ', NEEDS_GENE],
    ['g2p', 'RYR1', NEEDS_GENE],
    ['panelapp-uk', 'RYR1', NEEDS_GENE],
    ['panelapp-au', 'RYR1', NEEDS_GENE],
    ['cspec', 'RYR1', NEEDS_GENE],
  ])('accepts a good query for %s and explains a bad one', (endpoint, good, problem) => {
    expect(validateLookupQuery(endpoint, good)).toBeNull();
    expect(validateLookupQuery(endpoint, 'not good!')).toBe(problem);
    expect(validateLookupQuery(endpoint, '  ')).toBe('Enter a query before running the lookup.');
  });

  it('accepts only the two known builds for the registry', () => {
    expect(validateLookupQuery('registry', '19-38500636-C-T', 'GRCh36' as 'GRCh37')).toBe(
      'Choose GRCh37 or GRCh38 for the registry lookup.',
    );
    expect(validateLookupQuery('registry', '19-38500636-C-T', 'GRCh37')).toBeNull();
  });
});

describe('compareConditions', () => {
  const compare = (a: [string, (string | null)?], b: [string, (string | null)?]) =>
    compareConditions(
      { name: a[0], mondo: a[1], inheritance: 'unknown' },
      { name: b[0], mondo: b[1], inheritance: 'unknown' },
    );

  it('lets two valid MONDO ids decide, whatever the names say', () => {
    expect(compare(['A', ' mondo:0011450 '], ['B', 'MONDO:0011450'])).toBe('same');
    expect(compare(['A', 'MONDO:0011450'], ['A', 'MONDO:0015356'])).toBe('different');
  });

  it('uses the names when an id is missing or invalid, and never proves a difference with them', () => {
    expect(compare([' Long  QT ', 'MONDO:0011450'], ['long qt'])).toBe('same');
    expect(compare(['A', 'MONDO:1'], ['a', 'MONDO:2'])).toBe('same');
    expect(compare(['A', 'MONDO:0011450'], ['B', 'bad'])).toBe('unknown');
    for (const blank of ['', '  ', null]) {
      expect(compare(['A', blank], ['B', 'MONDO:0011450'])).toBe('unknown');
      expect(compare(['A', blank], ['a', blank])).toBe('same');
    }
    expect(compareConditions(null, { name: 'A', inheritance: 'unknown' })).toBe('unknown');
    expect(compareConditions({ name: 'A', inheritance: 'unknown' }, undefined)).toBe('unknown');
  });
});
