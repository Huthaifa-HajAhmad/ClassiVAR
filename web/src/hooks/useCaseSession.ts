import { useMemo, useState } from 'react';
import { assess, newCase, openCase, saveCase } from '../engine';
import { normalizeCaseForSave, safeCaseFilename } from '../lib/caseHelpers';
import { buildStepFacts, errorText, openedNotice, withoutConfirmation, type NoticeState } from '../lib/caseSession';
import { downloadJsonFile, readFileText } from '../lib/fileIo';
import type { CaseFile, StepId } from '../lib/types';
import { useCaseHistory } from './useCaseHistory';
import { useRuleEngine } from './useRuleEngine';

type History = ReturnType<typeof useCaseHistory>;

interface Screen {
  setStep: (step: StepId) => void;
  setNotice: (notice: NoticeState | null) => void;
}

/** Starting, opening and closing: everything that puts another case on the screen. */
function caseOpeners(history: History, { setStep, setNotice }: Screen) {
  function closeCase() {
    history.replaceCase(null, false);
    setStep('variant');
    setNotice(null);
  }

  function startNewCase(initialVariant = '') {
    try {
      const fresh = newCase();
      const caseFile = initialVariant ? { ...fresh, variant: initialVariant } : fresh;
      history.replaceCase({ caseFile, assessment: assess(caseFile) }, Boolean(initialVariant));
      setStep('variant');
      setNotice(null);
    } catch (err) {
      history.dropCase();
      setNotice({ kind: 'warning', text: errorText(err, 'Unable to start a new case.') });
    }
  }

  function openText(text: string, filename?: string) {
    try {
      const { caseFile, ...report } = openCase(text);
      const assessment = assess(caseFile);
      history.replaceCase({ caseFile, assessment }, !filename || report.notes.length > 0);
      setStep(caseFile.today.length > 0 ? 'criteria' : 'variant');
      setNotice(openedNotice(report, assessment.status, filename));
    } catch (err) {
      setNotice({ kind: 'warning', text: errorText(err, 'Could not open this case file.') });
    }
  }

  async function openCaseFile(file: File) {
    try {
      openText(await readFileText(file), file.name);
    } catch (err) {
      setNotice({ kind: 'warning', text: String(err) });
    }
  }

  return { closeCase, startNewCase, openCaseFile, restore: (text: string) => openText(text) };
}

export function useCaseSession() {
  const { reloadCriteria, ...engine } = useRuleEngine();
  const [step, setStep] = useState<StepId>('variant');
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const history = useCaseHistory({ onTravel: () => setNotice(null) });
  const { session, generation, dirty, undo, redo } = history;

  function commitCase(next: CaseFile): string | null {
    try {
      const assessment = assess(next);
      // Loading rules replaces the reference even when both files declare the same version.
      const newRules = session !== null && next.rule_set !== session.caseFile.rule_set;
      if (newRules) reloadCriteria();
      history.recordEdit({ caseFile: next, assessment }, newRules);
      setNotice(withoutConfirmation);
      return null;
    } catch (err) {
      const text = errorText(err, 'The change could not be scored.');
      setNotice({ kind: 'warning', text });
      return text;
    }
  }

  function saveCurrentCase() {
    if (!session) return;
    try {
      const caseFile = normalizeCaseForSave({ ...session.caseFile, rule_set: newCase().rule_set });
      const json = saveCase(caseFile);
      const assessment = assess(caseFile);
      const filename = safeCaseFilename(caseFile);
      downloadJsonFile(filename, json);
      history.markSaved({ caseFile, assessment });
      setNotice({ kind: 'confirm', text: `Saved to ${filename}.` });
    } catch (err) {
      setNotice({ kind: 'warning', text: errorText(err, 'Could not save this case file.') });
    }
  }

  const facts = useMemo(() => buildStepFacts(session, engine.criteriaList), [session, engine.criteriaList]);

  return {
    ...engine,
    ...caseOpeners(history, { setStep, setNotice }),
    session, generation, dirty, undo, redo,
    step, setStep,
    notice, setNotice,
    facts,
    commitCase, saveCurrentCase,
  };
}
