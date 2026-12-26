import { suggestConditionsFromReports, type ConditionSuggestion } from './intake';
import { readCachedGeneSuggestions } from './prefetch';
import type { RecentInputsStore } from './recentInputs';
import type { CaseFile, GeneDecision, LookupEndpoint } from './types';

/** The parts of the condition page that can say what just changed. */
export type StatusArea = 'gene' | 'condition' | 'evidence';

export interface AreaStatusText {
  area: StatusArea;
  text: string;
}

/** The tabs of the gene evidence: all curations together, or one source. */
export type GeneExplorerTab = 'curations' | LookupEndpoint;

/** Opens on the curations when there is something to choose, otherwise on the first source to ask. */
export function firstGeneTab(caseFile: CaseFile): GeneExplorerTab {
  const hasSuggestions =
    readCachedGeneSuggestions(caseFile.gene).conditions.length > 0 || suggestConditionsFromReports(caseFile).length > 0;
  return hasSuggestions ? 'curations' : 'clingen';
}

/** Points to the gene question while it is still open; it is never answered for the curator. */
export function withOpenQuestion(status: AreaStatusText | null, decision: GeneDecision): AreaStatusText | null {
  if (!status || decision !== 'not_decided') return status;
  return { ...status, text: `${status.text} Next: answer “Does this gene cause this condition?” above.` };
}

export function suggestRecentConditions({ conditions }: RecentInputsStore): ConditionSuggestion[] {
  return conditions.map((c) => ({
    key: `recent|${c.name.toLowerCase()}|${c.mondo ?? ''}|${c.inheritance}`,
    name: c.name,
    mondo: c.mondo,
    inheritance: c.inheritance,
    source: `Recent inputs (${c.updatedOn})`,
    provenance: 'suggested',
  }));
}
