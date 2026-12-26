import type { OpenedCase } from '../generated/engine';
import { criterionReviewCounts } from './criteria';
import { formatPoints, isAssessmentWithheld } from './format';
import { heldForGeneLink, type CaseStepFacts } from './steps';
import type { Assessment, CaseFile, Criterion } from './types';

export interface ActiveSession {
  caseFile: CaseFile;
  assessment: Assessment;
}

export interface NoticeState {
  kind: 'confirm' | 'warning';
  text: string;
  /** Still true after an edit, so it stays until dismissed. */
  lasting?: boolean;
}

function summarizeClass(caseFile: CaseFile, assessment: Assessment): string {
  if (heldForGeneLink(caseFile, assessment)) return 'VUS held: gene link doubtful';
  if (assessment.classification) return `${assessment.classification} · ${formatPoints(assessment.points)}`;
  return isAssessmentWithheld(assessment) ? 'Class withheld' : 'No class yet';
}

function emptyFacts(totalCriteria: number): CaseStepFacts {
  return {
    variant: '',
    variantChecked: false,
    conditionName: null,
    gene: '',
    geneLinkDecided: false,
    observations: 0,
    reports: 0,
    reviewed: 0,
    deferred: 0,
    totalCriteria,
    counted: 0,
    classSummary: 'No class yet',
  };
}

/** What the step bar says about the open case. */
export function buildStepFacts(session: ActiveSession | null, criteriaList: Criterion[]): CaseStepFacts {
  if (!session) return emptyFacts(criteriaList.length);
  const { caseFile, assessment } = session;
  const counts = criterionReviewCounts(caseFile, criteriaList);
  return {
    variant: caseFile.variant,
    variantChecked: Boolean(caseFile.identity),
    conditionName: caseFile.condition?.name.trim() || null,
    gene: caseFile.gene,
    geneLinkDecided: caseFile.gene_decision !== 'not_decided',
    observations: caseFile.review?.observations?.length ?? 0,
    reports: caseFile.records.length,
    reviewed: counts.reviewed,
    deferred: counts.deferred,
    totalCriteria: counts.total,
    counted: assessment.items.filter((i) => i.counted).length,
    classSummary: summarizeClass(caseFile, assessment),
  };
}

export function errorText(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** A "saved" or "opened" message is out of date after an edit. A warning, or a note about the rules, stays until dismissed. */
export function withoutConfirmation(notice: NoticeState | null): NoticeState | null {
  return notice?.kind === 'warning' || notice?.lasting ? notice : null;
}

/** What opening a case reports: which rules it was saved with, and what the app had to change. */
export function openedNotice(
  { notes, rulesNote, rulesDiffer }: Omit<OpenedCase, 'caseFile'>,
  status: string,
  filename?: string,
): NoticeState {
  const parts = [filename ? `Opened ${filename}.` : 'Restored local copy. Save to download it.'];
  if (rulesNote) parts.push(rulesNote);
  if (rulesDiffer) parts.push(`Reassessed with ${status}.`);
  if (notes.length > 0) parts.push(notes.join(' '));
  const isWarning = notes.length > 0 || rulesDiffer;
  return { kind: isWarning ? 'warning' : 'confirm', text: parts.join(' '), lasting: Boolean(rulesNote) };
}
