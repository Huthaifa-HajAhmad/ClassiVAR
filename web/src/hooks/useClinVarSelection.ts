import { useState } from 'react';
import {
  type ClinVarClassFilter,
  type ClinVarConditionFilter,
  type ClinVarStatusFilter,
  existingClinVarAccessions,
  filterClinVarSubmissions,
} from '../lib/clinvarImport';
import type { CaseFile, Submission } from '../lib/types';

export interface ClinVarFilters {
  search: string;
  classFilter: ClinVarClassFilter;
  conditionFilter: ClinVarConditionFilter;
  statusFilter: ClinVarStatusFilter;
}

function toggled(set: Set<string>, value: string): Set<string> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** Filters and ticked rows of the ClinVar list. A row stays ticked while it is filtered or folded away. */
export function useClinVarSelection(caseFile: CaseFile, submissions: Submission[]) {
  const [filters, setFilters] = useState<ClinVarFilters>({
    search: '',
    classFilter: 'all',
    conditionFilter: 'all',
    statusFilter: 'all',
  });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const existing = existingClinVarAccessions(caseFile.records);
  const importable = (s: Submission) => s.class !== null && !existing.has(s.accession);
  const filtered = filterClinVarSubmissions(submissions, {
    ...filters,
    caseCondition: caseFile.condition,
    existingAccessions: existing,
  });

  return {
    filters,
    filtered,
    existing,
    selected,
    importableCount: filtered.filter(importable).length,
    selectedCount: submissions.filter((s) => importable(s) && selected.has(s.accession)).length,
    changeFilters: (patch: Partial<ClinVarFilters>) => setFilters((f) => ({ ...f, ...patch })),
    toggle: (accession: string) => setSelected((prev) => toggled(prev, accession)),
    selectImportable: () => setSelected(new Set(filtered.filter(importable).map((s) => s.accession))),
    clear: () => setSelected(new Set()),
    drop: (accessions: string[]) =>
      setSelected((prev) => new Set([...prev].filter((a) => !accessions.includes(a)))),
  };
}
