import { useRef, useEffect, useMemo, useState } from 'react';
import { assess, criteria, initEngine, newCase, openCase, saveCase } from '../engine';
import { normalizeCaseForSave, safeCaseFilename } from '../lib/caseHelpers';
import { criterionReviewCounts } from '../lib/criteria';
import { downloadJsonFile, readFileText } from '../lib/fileIo';
import { formatPoints, isAssessmentWithheld } from '../lib/format';
import { heldForGeneLink, type CaseStepFacts } from '../lib/steps';
import { typedField, TYPING_PAUSE_MS } from '../lib/typedField';
import type { Assessment, CaseFile, Criterion, StepId } from '../lib/types';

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

function buildStepFacts(
  session: ActiveSession | null,
  criteriaList: Criterion[],
): CaseStepFacts {
  if (!session) {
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
      totalCriteria: criteriaList.length,
      counted: 0,
      classSummary: 'No class yet',
    };
  }
  const { caseFile, assessment } = session;
  const counts = criterionReviewCounts(caseFile, criteriaList);
  const counted = assessment.items.filter((i) => i.counted).length;
  const classSummary = summarizeClass(caseFile, assessment);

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
    counted,
    classSummary,
  };
}

/** The browser asks before closing a tab that holds unsaved edits. */
function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
}

/** A "saved" or "opened" message is out of date after an edit. A warning, or a note about the rules, stays until dismissed. */
function withoutConfirmation(notice: NoticeState | null): NoticeState | null {
  return notice?.kind === 'warning' || notice?.lasting ? notice : null;
}

export function useCaseSession() {
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [criteriaList, setCriteriaList] = useState<Criterion[]>([]);
  const [emptyStatus, setEmptyStatus] = useState('UNVERIFIED rules');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const past = useRef<ActiveSession[]>([]);
  const future = useRef<ActiveSession[]>([]);
  const saved = useRef<ActiveSession | null>(null);
  /** The text box being typed in, and when its last keystroke came. */
  const typing = useRef<{ field: string; at: number } | null>(null);
  const [generation, setGeneration] = useState(0);
  const [step, setStep] = useState<StepId>('variant');
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    let active = true;
    initEngine()
      .then(() => {
        if (!active) return;
        const loadedCriteria = criteria();
        const freshAssessment = assess(newCase());
        setCriteriaList(loadedCriteria);
        setEmptyStatus(freshAssessment.status);
        setEngineReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setEngineError(
          err instanceof Error ? err.message : 'The ClassiVAR rule engine failed to initialize.',
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useUnsavedWarning(dirty);

  function replaceCase(next: ActiveSession | null, unsaved: boolean) {
    past.current = [];
    future.current = [];
    typing.current = null;
    saved.current = unsaved ? null : next;
    setSession(next);
    setDirty(unsaved);
    setGeneration(value => value + 1);
  }

  function closeCase() {
    replaceCase(null, false);
    setStep('variant');
    setNotice(null);
  }

  function travel(from: ActiveSession[], to: ActiveSession[]) {
    const target = from.pop();
    if (!target || !session) return;
    to.push(session);
    typing.current = null;
    setSession(target);
    setDirty(target !== saved.current);
    setNotice(null);
    setGeneration(value => value + 1);
  }

  /** Is this edit the next keystroke in the same text box? Then undo keeps one step for the run. */
  function continuesTyping(before: CaseFile, after: CaseFile): boolean {
    const field = typedField(before, after);
    const last = typing.current;
    const now = Date.now();
    typing.current = field ? { field, at: now } : null;
    return field !== null && last?.field === field && now - last.at < TYPING_PAUSE_MS;
  }

  function commitCase(next: CaseFile): string | null {
    try {
      const nextAssessment = assess(next);
      // Loading rules replaces the reference even when both files declare the same version.
      if (session && next.rule_set !== session.caseFile.rule_set) {
        setCriteriaList(criteria());
        past.current = [];
        typing.current = null;
      } else if (session && !continuesTyping(session.caseFile, next)) {
        past.current = [...past.current.slice(-99), session];
      }
      future.current = [];
      setSession({ caseFile: next, assessment: nextAssessment });
      setDirty(true);
      setNotice(withoutConfirmation);
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'The change could not be scored.';
      setNotice({ kind: 'warning', text: msg });
      return msg;
    }
  }

  function startNewCase(initialVariant = '') {
    try {
      const fresh = newCase();
      const withVariant = initialVariant ? { ...fresh, variant: initialVariant } : fresh;
      const freshAssessment = assess(withVariant);
      replaceCase({ caseFile: withVariant, assessment: freshAssessment }, Boolean(initialVariant));
      setStep('variant');
      setNotice(null);
    } catch (err) {
      setSession(null);
      setNotice({
        kind: 'warning',
        text: err instanceof Error ? err.message : 'Unable to start a new case.',
      });
    }
  }

  async function openCaseFile(file: File) {
    try {
      const text = await readFileText(file);
      openText(text, file.name);
    } catch (err) {
      setNotice({ kind: 'warning', text: String(err) });
    }
  }

  function openText(text: string, filename?: string) {
    try {
      const { caseFile: loaded, notes, rulesNote, rulesDiffer } = openCase(text);
      const scored = assess(loaded);
      replaceCase({ caseFile: loaded, assessment: scored }, !filename || notes.length > 0);
      setStep(loaded.today.length > 0 ? 'criteria' : 'variant');
      const message = filename ? `Opened ${filename}.` : 'Restored local copy. Save to download it.';
      const parts = [message];
      if (rulesNote) parts.push(rulesNote);
      if (rulesDiffer) parts.push(`Reassessed with ${scored.status}.`);
      if (notes.length > 0) parts.push(notes.join(' '));
      const isWarning = notes.length > 0 || rulesDiffer;
      setNotice({ kind: isWarning ? 'warning' : 'confirm', text: parts.join(' '), lasting: Boolean(rulesNote) });
    } catch (err) {
      setNotice({
        kind: 'warning',
        text: err instanceof Error ? err.message : 'Could not open this case file.',
      });
    }
  }

  function saveCurrentCase() {
    if (!session) return;
    try {
      const clean = normalizeCaseForSave({ ...session.caseFile, rule_set: newCase().rule_set });
      const json = saveCase(clean);
      const nextAssessment = assess(clean);
      const filename = safeCaseFilename(clean);
      downloadJsonFile(filename, json);
      typing.current = null;
      saved.current = { caseFile: clean, assessment: nextAssessment };
      setSession(saved.current);
      setDirty(false);
      setNotice({ kind: 'confirm', text: `Saved to ${filename}.` });
    } catch (err) {
      setNotice({
        kind: 'warning',
        text: err instanceof Error ? err.message : 'Could not save this case file.',
      });
    }
  }

  const facts = useMemo(() => buildStepFacts(session, criteriaList), [session, criteriaList]);

  return {
    engineReady,
    engineError,
    criteriaList,
    emptyStatus,
    session,
    step,
    setStep,
    dirty,
    notice,
    setNotice,
    facts,
    generation,
    undo: past.current.length ? () => travel(past.current, future.current) : undefined,
    redo: future.current.length ? () => travel(future.current, past.current) : undefined,
    restore: (text: string) => openText(text),
    commitCase,
    startNewCase,
    closeCase,
    openCaseFile,
    saveCurrentCase,
  };
}
