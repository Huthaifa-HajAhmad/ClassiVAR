import type { ContinentalReading } from '../generated/engine';
import type { Tool } from '../generated/lookup';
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
  warnings: string[];
}

/** The first retrieved record that has a count for each group. */
export function foundPopulation(findings: readonly CachedFinding[]): FoundPopulation | null {
  const finding = findings.find(({ population }) => population);
  if (!finding?.population) return null;
  const { groups, filtering_frequency, quality_warnings } = finding.population;
  return {
    origin: originOf(finding),
    reading: readPopulationGroups(groups),
    filteringFrequency: filtering_frequency,
    warnings: quality_warnings,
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
