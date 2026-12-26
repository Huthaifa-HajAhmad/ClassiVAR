import { useState, type FormEvent } from 'react';
import { buildApplied } from '../lib/criteria';
import type { Applied, Criterion, Strength } from '../lib/types';
import type { GuideStrengthResult } from '../reviewEngine';
import type { CriterionEditorDraft } from './useCriteriaWorkspaceState';

/** Asks the engine which strength a guide answer gives; null when it cannot be asked. */
type CheckGuide = (code: string, situation: string, geneLevel?: string | null) => GuideStrengthResult | null;

interface EditorAnswers {
  strength: Strength;
  geneLevel: string;
  situation: string;
  reason: string;
}

export interface CriterionEditorInput {
  criterion: Criterion;
  initialApplied?: Applied;
  /** Unfinished input that the page kept while the editor was not shown. */
  draft?: CriterionEditorDraft;
  onUpdateDraft?: (patch: Partial<CriterionEditorDraft>) => void;
  checkGuide?: CheckGuide;
  onApply: (applied: Applied) => string | null;
  onDone: () => void;
}

/** Unfinished input comes first, then the applied criterion, then an empty answer. */
function startingAnswers(
  criterion: Criterion,
  applied: Partial<Applied>,
  unfinished: Partial<CriterionEditorDraft>,
): EditorAnswers {
  return {
    strength: unfinished.strength ?? applied.strength ?? criterion.defaultStrength,
    geneLevel: unfinished.geneLevel ?? applied.gene_level ?? '',
    situation: unfinished.situation ?? applied.situation ?? '',
    reason: unfinished.reason ?? applied.reason ?? '',
  };
}

type GuideAnswers = Pick<EditorAnswers, 'situation' | 'geneLevel'>;

function askEngine({ criterion, checkGuide }: CriterionEditorInput, { situation, geneLevel }: GuideAnswers) {
  if (!situation || !checkGuide) return null;
  return checkGuide(criterion.code, situation, criterion.geneLevels.length > 0 ? geneLevel || null : null);
}

/** The strength these answers set, or nothing when they leave the chosen strength as it is. */
function strengthFrom(input: CriterionEditorInput, answers: GuideAnswers): { strength?: Strength } {
  const { criterion } = input;
  if (!answers.situation) return {};
  const checked = askEngine(input, answers);
  const guide = checked ?? criterion.guides.find((g) => g.id === answers.situation);
  return guide?.strength && criterion.strengths.includes(guide.strength) ? { strength: guide.strength } : {};
}

/** The answers in one criterion editor, the strength the engine reads from them, and saving them in the case. */
export function useCriterionEditor(input: CriterionEditorInput) {
  const { criterion } = input;
  const [answers, setAnswers] = useState(() => startingAnswers(criterion, input.initialApplied ?? {}, input.draft ?? {}));
  const [error, setError] = useState<string | null>(null);
  const hasGeneLevels = criterion.geneLevels.length > 0;
  const hasGuides = criterion.guides.length > 0;

  function change(patch: Partial<EditorAnswers>) {
    setAnswers((prev) => ({ ...prev, ...patch }));
    input.onUpdateDraft?.(patch);
  }

  function answerGuide(patch: Partial<GuideAnswers>) {
    change({ ...patch, ...strengthFrom(input, { ...answers, ...patch }) });
  }

  function save(): string | null {
    const { strength, geneLevel, situation, reason } = answers;
    try {
      return input.onApply(
        buildApplied(criterion, {
          strength,
          geneLevel: hasGeneLevels ? geneLevel : undefined,
          situation: hasGuides ? situation : undefined,
          reason,
        }),
      );
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to apply criterion.';
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = save();
    setError(problem || null);
    if (!problem) input.onDone();
  }

  return {
    answers,
    error,
    hasGeneLevels,
    hasGuides,
    engineReading: hasGuides ? askEngine(input, answers) : null,
    change,
    answerGuide,
    submit,
  };
}
