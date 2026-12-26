import type { Inheritance } from '../../lib/types';
import { readPopulation } from '../../reviewEngine';
import { firstError, parseOptionalCount, parseOptionalNumber, readSafely, SAFE_COUNT_MAX } from './HelperValidation';

export const EMPTY_POPULATION = {
  frequency: '',
  alleles: '',
  faf95: '',
  prevalence: '',
  penetrance: '',
  allelic: '',
  genetic: '1',
  geneBa1: '',
  geneBs1: '',
  genePm2: '',
};

export type PopulationFields = typeof EMPTY_POPULATION;

export interface PopulationChoices {
  absent: boolean;
  /** A lookup saw at least one copy, so "absent" cannot be true. */
  seen: boolean;
  inheritance: Inheritance;
  ba1Exception: boolean;
}

/** What each box holds: a number from 0 (or above 0) to 1, checked before the engine sees it. */
const FRACTIONS = {
  frequency: ['Highest continental allele frequency', false, '0.0004'],
  faf95: ['Filtering AF (FAF95)', false, '0.0002'],
  prevalence: ['Disease prevalence', true, '0.002'],
  penetrance: ['Disease penetrance', true, '0.5'],
  allelic: ['Allelic contribution', true, '0.02'],
  genetic: ['Genetic contribution', true, '1'],
  geneBa1: ['Gene-specific BA1 limit', true, '0.01'],
  geneBs1: ['Gene-specific BS1 limit', true, '0.0001'],
  genePm2: ['Gene-specific PM2 limit', false, '0.00002'],
} as const;

type FractionKey = keyof typeof FRACTIONS;

function parseFields(fields: PopulationFields) {
  const parsed = Object.entries(FRACTIONS).map(([key, [label, exclusiveMin, example]]) => ({
    key: key as FractionKey,
    result: parseOptionalNumber(fields[key as FractionKey], label, { min: 0, max: 1, exclusiveMin, example }),
  }));
  const alleles = parseOptionalCount(fields.alleles, 'Alleles tested', { max: SAFE_COUNT_MAX, example: '30000' });
  const error = firstError([alleles, ...parsed.map((p) => p.result)]);
  const values = Object.fromEntries(parsed.map((p) => [p.key, p.result.ok ? p.result.value : null])) as Record<
    FractionKey,
    number | null
  >;
  return { error, values, alleles: alleles.ok ? alleles.value : null };
}

/** The disease architecture is used only when all four of its values are given. */
function architectureOf(values: Record<FractionKey, number | null>) {
  const { prevalence, penetrance, allelic, genetic } = values;
  if (prevalence === null || penetrance === null || allelic === null || genetic === null) return null;
  return { prevalence, penetrance, allelic_contribution: allelic, genetic_contribution: genetic };
}

function hasInput(fields: PopulationFields, absent: boolean): boolean {
  const { frequency, faf95, alleles, geneBa1, geneBs1, genePm2 } = fields;
  return absent || [frequency, faf95, alleles, geneBa1, geneBs1, genePm2].some((s) => s.trim() !== '');
}

export function readPopulationFields(fields: PopulationFields, choices: PopulationChoices) {
  const { error, values, alleles } = parseFields(fields);
  if (error) return { result: null, error };
  if (!hasInput(fields, choices.absent)) return { result: null, error: null };
  const safe = readSafely(() =>
    readPopulation(
      {
        frequency: values.frequency,
        alleles,
        filtering_frequency: values.faf95,
        absent: choices.absent,
        seen: choices.seen,
        inheritance: choices.inheritance,
        architecture: architectureOf(values),
        gene_ba1: values.geneBa1,
        gene_bs1: values.geneBs1,
        gene_pm2: values.genePm2,
      },
      choices.ba1Exception,
    ),
  );
  return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
}
