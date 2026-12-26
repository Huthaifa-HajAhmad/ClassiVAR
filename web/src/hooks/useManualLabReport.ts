import { useState } from 'react';
import {
  addRecord,
  MAX_CONDITION_CHARS,
  MAX_LAB_CHARS,
  MAX_RECORDS,
  MAX_YEAR,
  MIN_YEAR,
} from '../lib/caseHelpers';
import type { CaseFile, ClassKey } from '../lib/types';

/** What the curator has typed so far. It is kept here, so closing the form loses nothing. */
export interface LabReportDraft {
  name: string;
  year: string;
  class: ClassKey | '';
  condition: string;
}

function yearIsValid(text: string): boolean {
  if (!text.trim()) return true;
  const year = Number(text);
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

function toRecord(draft: LabReportDraft) {
  const condition = draft.condition.trim().slice(0, MAX_CONDITION_CHARS);
  return {
    label: draft.name.trim().slice(0, MAX_LAB_CHARS),
    year: draft.year.trim() ? Number(draft.year) : null,
    class: draft.class || null,
    condition: condition ? { name: condition, inheritance: 'unknown' as const } : null,
    criteria: [],
  };
}

export function useManualLabReport(
  caseFile: CaseFile,
  onChange: (next: CaseFile) => string | null | void,
  onSaved: () => void,
) {
  const [draft, setDraft] = useState<LabReportDraft>(() => ({
    name: '',
    year: String(new Date().getUTCFullYear()),
    class: '',
    condition: '',
  }));
  const [error, setError] = useState<string | null>(null);

  function save(): string | null {
    if (!yearIsValid(draft.year)) {
      return `Enter a report year between ${MIN_YEAR} and ${MAX_YEAR}, or leave it empty if it is unknown.`;
    }
    try {
      return onChange(addRecord(caseFile, toRecord(draft))) || null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to save lab report.';
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.name.trim() || caseFile.records.length >= MAX_RECORDS) return;
    const problem = save();
    setError(problem);
    if (problem) return;
    setDraft((prev) => ({ ...prev, name: '', condition: '', class: '' }));
    onSaved();
  }

  const change = (patch: Partial<LabReportDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  return { draft, error, change, submit };
}
