import { flushSync } from 'react-dom';
import {
  applyCriterionToCase,
  removeCriterionFromCase,
  setFactAnswer,
  setReviewDecision,
} from '../lib/criteria';
import type { Applied, Assessment, CaseFile, Criterion, ReviewDecision } from '../lib/types';
import type { RulesBundle } from '../reviewEngine';
import { useCriteriaPlan } from './useCriteriaPlan';
import {
  useCachedStepContext,
  useCriteriaWorkspaceState,
  type CriteriaWorkspaceActions,
  type CriteriaWorkspaceState,
} from './useCriteriaWorkspaceState';
import { goToPageStart } from './usePageStart';

export interface CriteriaReviewInput {
  caseFile: CaseFile;
  criteriaList: Criterion[];
  assessment: Assessment;
  /** View choices held by the app, so that they outlive this page. Without them the page holds its own. */
  uiState?: CriteriaWorkspaceState;
  uiActions?: CriteriaWorkspaceActions;
  /** Saves the case. A returned text says why the case was refused. */
  onTryChange: (next: CaseFile) => string | null;
}

/** What the curator can change in the case. A refused change leaves the view as it is. */
function caseChanges({ caseFile, onTryChange }: CriteriaReviewInput, actions: CriteriaWorkspaceActions) {
  function clearKept(code: string) {
    actions.setKeptProposals((prev) => {
      const next = new Set(prev);
      next.delete(code);
      return next;
    });
  }

  function applyCriterion(applied: Applied): string | null {
    const refused = onTryChange(applyCriterionToCase(caseFile, applied));
    if (!refused) clearKept(applied.code);
    return refused;
  }

  function acceptRules(bundle: RulesBundle): string | null {
    const refused = onTryChange({ ...caseFile, rule_set: bundle.reference });
    if (refused) return refused;
    actions.setCustomBundle(bundle.meta.isCustom ? bundle : null);
    actions.setGroupIndex(0);
    return null;
  }

  return {
    clearKept,
    applyCriterion,
    acceptRules,
    removeCriterion: (code: string) => onTryChange(removeCriterionFromCase(caseFile, code)),
    decide: (code: string, decision: ReviewDecision | null) => onTryChange(setReviewDecision(caseFile, code, decision)),
    answerFact: (id: string, answer: string | null) => onTryChange(setFactAnswer(caseFile, id, answer)),
  };
}

/** The criteria page: the review plan, the view choices, what the sources found, and the changes to the case. */
export function useCriteriaReview(input: CriteriaReviewInput) {
  const { caseFile, criteriaList, assessment, uiState, uiActions, onTryChange } = input;
  const local = useCriteriaWorkspaceState();
  const ui = uiState ?? local.state;
  const actions = uiActions ?? local.actions;
  const found = useCachedStepContext(caseFile);
  const plan = useCriteriaPlan(caseFile, criteriaList, assessment, ui);

  function openGroup(index: number) {
    // Drawn at once, so that the focused title already has the words of the new group.
    flushSync(() => actions.setGroupIndex(index));
    goToPageStart('page-title-criteria');
  }

  return {
    ...plan,
    ...caseChanges(input, actions),
    caseFile,
    onTryChange,
    ui,
    actions,
    found,
    decisions: caseFile.review?.decisions ?? {},
    openGroup,
  };
}

export type CriteriaReview = ReturnType<typeof useCriteriaReview>;
