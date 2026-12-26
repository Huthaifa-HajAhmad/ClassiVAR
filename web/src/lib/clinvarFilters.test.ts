import { describe, expect, it } from 'vitest';
import { BRCA1_VCV17677_SUBMISSIONS } from '../test-fixtures/clinvarBrca1';
import { filterClinVarSubmissions, type ClinVarFilterOptions } from './clinvarFilters';
import type { ClassKey, Submission } from './types';

const base = BRCA1_VCV17677_SUBMISSIONS[0]!;
const CLASSES: (ClassKey | null)[] = ['benign', 'likely_benign', 'vus', 'likely_pathogenic', 'pathogenic', null];
/** One submission for each class, named after it, so a result reads as a list of classes. */
const EACH_CLASS: Submission[] = CLASSES.map((key) => ({ ...base, class: key, accession: key ?? 'none' }));

const shown = (options: Partial<ClinVarFilterOptions>, submissions = EACH_CLASS) =>
  filterClinVarSubmissions(submissions, {
    search: '', classFilter: 'all', conditionFilter: 'all', statusFilter: 'all',
    caseCondition: null, existingAccessions: new Set(['vus', 'none']), ...options,
  }).map((sub) => sub.accession);

describe('filterClinVarSubmissions', () => {
  it.each([
    ['all', ['benign', 'likely_benign', 'vus', 'likely_pathogenic', 'pathogenic', 'none']],
    ['classified', ['benign', 'likely_benign', 'vus', 'likely_pathogenic', 'pathogenic']],
    ['unclassified', ['none']],
    ['pathogenic', ['likely_pathogenic', 'pathogenic']],
    ['vus', ['vus']],
    ['benign', ['benign', 'likely_benign']],
  ] as const)('keeps the classes of the group "%s"', (classFilter, expected) => {
    expect(shown({ classFilter })).toEqual(expected);
  });

  it.each([
    ['importable', ['benign', 'likely_benign', 'likely_pathogenic', 'pathogenic']],
    ['already_imported', ['vus', 'none']],
    ['unclassified', ['none']],
  ] as const)('keeps the submissions with the status "%s"', (statusFilter, expected) => {
    expect(shown({ statusFilter })).toEqual(expected);
  });

  it.each([
    ['same', ['same id']],
    ['different', ['other id']],
    ['unknown', ['other name', 'no condition']],
  ] as const)('keeps the submissions whose condition is "%s"', (conditionFilter, expected) => {
    const caseCondition = { name: 'Condition A', mondo: 'MONDO:0011450', inheritance: 'unknown' } as const;
    const submissions: Submission[] = [
      { ...base, accession: 'same id', condition: { ...caseCondition, name: 'Other words' } },
      { ...base, accession: 'other id', condition: { ...caseCondition, mondo: 'MONDO:0015356' } },
      { ...base, accession: 'other name', condition: { name: 'Condition B', inheritance: 'unknown' } },
      { ...base, accession: 'no condition', condition: null },
    ];
    expect(shown({ conditionFilter, caseCondition }, submissions)).toEqual(expected);
  });

  it('combines the filters', () => {
    expect(shown({ classFilter: 'classified', statusFilter: 'already_imported' })).toEqual(['vus']);
  });

  it('searches every text of a submission, without regard to case or outer spaces', () => {
    const one: Submission = {
      ...base, submitter: 'LabName', accession: 'SCV1', classification: 'ClassText', review_status: 'StatusText',
      condition: { name: 'CondName', mondo: 'MONDO:1', inheritance: 'unknown' },
      stated_criteria: 'PS9', narrative: 'StoryText',
    };
    const texts = ['labname', 'scv1', 'classtext', 'statustext', 'condname', 'mondo:1', 'ps9', 'storytext'];
    for (const text of texts) expect(shown({ search: ` ${text} ` }, [one]), text).toEqual(['SCV1']);
    expect(shown({ search: 'missing' }, [one])).toEqual([]);
    const bare = { ...one, condition: null, stated_criteria: null };
    expect(shown({ search: 'null' }, [bare])).toEqual([]);
    expect(shown({ search: 'undefined' }, [bare])).toEqual([]);
  });
});
