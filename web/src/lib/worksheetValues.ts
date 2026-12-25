import type { ContinentalReading } from '../generated/engine';
import type { HemizygoteCounts, Tool } from '../generated/lookup';
import { readPopulationGroups } from '../reviewEngine';
import type { CachedFinding } from './prefetch';

/** Where a filled value comes from, for the saved reason. */
function originOf({ title, source, fetchedOn }: CachedFinding): string {
  return `${title.includes(source) ? title : `${title}, ${source}`}, read ${fetchedOn}`;
}

export interface FoundPopulation {
  origin: string;
  /** Null when no continental group was tested. */
  reading: ContinentalReading | null;
  filteringFrequency: number | null;
  filteringGroup: string | null;
  /** Some group carries the variant, also one that does not count for BA1. */
  seen: boolean;
  warnings: string[];
  /** Null where people have two copies of the chromosome. */
  hemizygotes: HemizygoteCounts | null;
}

/** A lookup saw at least one copy, in any group or in an overall frequency. The variant is then not absent. */
export function copiesSeen(findings: readonly CachedFinding[]): boolean {
  return findings.some(
    ({ measure, population }) =>
      (measure.kind === 'frequency' && measure.value > 0) ||
      Boolean(population?.groups.some(({ observed }) => observed > 0)),
  );
}

/** The first retrieved record that has a count for each group. */
export function foundPopulation(findings: readonly CachedFinding[]): FoundPopulation | null {
  const finding = findings.find(({ population }) => population);
  if (!finding?.population) return null;
  const { groups, filtering_frequency, filtering_group, quality_warnings, hemizygotes } = finding.population;
  return {
    origin: originOf(finding),
    reading: readPopulationGroups(groups),
    filteringFrequency: filtering_frequency,
    filteringGroup: filtering_group,
    seen: copiesSeen(findings),
    warnings: quality_warnings,
    hemizygotes,
  };
}

export interface FoundScore {
  origin: string;
  value: number;
}

/** Only the scores of the tool the curator chose. */
export function foundScores(findings: readonly CachedFinding[], toolId: string): FoundScore[] {
  return findings.flatMap((finding) => {
    const { measure } = finding;
    return measure.kind === 'score' && measure.tool === (toolId as Tool)
      ? [{ origin: originOf(finding), value: measure.value }]
      : [];
  });
}

/**
 * Where the numbers in the boxes were copied from. Empty when one of them was changed:
 * then it is the curator's own number, and the saved reason names no source.
 */
export function originWhileUnchanged<T extends object>(
  copied: (T & { origin: string }) | null,
  current: T,
): string {
  if (!copied) return '';
  const keys = Object.keys(current) as (keyof T)[];
  return keys.every((key) => copied[key] === current[key]) ? copied.origin : '';
}
