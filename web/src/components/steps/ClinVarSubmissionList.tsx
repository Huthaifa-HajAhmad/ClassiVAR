import { useState } from 'react';
import { useClinVarSelection } from '../../hooks/useClinVarSelection';
import { MAX_RECORDS } from '../../lib/caseHelpers';
import { type ClinVarImportPlan, planClinVarImport } from '../../lib/clinvarImport';
import type { CaseFile, LookupItem, Submission } from '../../lib/types';
import { ActionNoteLine, type ActionNote } from '../ActionNote';
import { ClinVarFilterBar } from './ClinVarFilterBar';
import { ClinVarSubmissionRow } from './ClinVarSubmissionRow';

interface ClinVarSubmissionListProps {
  caseFile: CaseFile;
  items: Array<LookupItem & { submission: Submission }>;
  source: string;
  fetchedOn: string;
  pageSize?: number;
  onImportPlan: (plan: ClinVarImportPlan) => ActionNote;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

function countLine(submissions: Submission[], matching: number, imported: number, room: number): string {
  const total = submissions.length;
  const unclassified = submissions.filter((s) => s.class === null).length;
  return [
    `${total} submission${total === 1 ? '' : 's'}`,
    `${matching} match the filters`,
    unclassified > 0 ? `${unclassified} unclassified` : null,
    imported > 0 ? `${imported} already in case` : null,
    `Room for ${room} more`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ShowMoreButton({ folded, showAll, onToggle }: { folded: number; showAll: boolean; onToggle: () => void }) {
  if (folded <= 0) return null;
  return (
    <div className="row centre">
      <button id="btn-clinvar-show-more" type="button" className="btn quiet sm" aria-expanded={showAll} onClick={onToggle}>
        {showAll ? 'Show fewer' : `Show ${folded} more`}
      </button>
    </div>
  );
}

function SubmissionRows({ shown, list, ...props }: Omit<ClinVarSubmissionListProps, 'pageSize' | 'onImportPlan'> & {
  shown: Submission[];
  list: ReturnType<typeof useClinVarSelection>;
}) {
  return (
    <ul className="result-list">
      {shown.map((submission) => (
        <ClinVarSubmissionRow
          key={submission.accession}
          caseFile={props.caseFile}
          item={props.items.find((i) => i.submission.accession === submission.accession)!}
          alreadyImported={list.existing.has(submission.accession)}
          checked={list.selected.has(submission.accession)}
          source={props.source}
          fetchedOn={props.fetchedOn}
          onToggleSelect={list.toggle}
          onKeepLookup={props.onKeepLookup}
        />
      ))}
    </ul>
  );
}

function importTicked(
  { caseFile, onImportPlan }: Pick<ClinVarSubmissionListProps, 'caseFile' | 'onImportPlan'>,
  submissions: Submission[],
  selectedAccessions: ReadonlySet<string>,
) {
  const plan = planClinVarImport(submissions, { existingRecords: caseFile.records, selectedAccessions });
  return { result: onImportPlan(plan), imported: plan.importedAccessions };
}

export function ClinVarSubmissionList({ pageSize = 5, ...props }: ClinVarSubmissionListProps) {
  const { caseFile, items } = props;
  const submissions = items.map((item) => item.submission);
  const list = useClinVarSelection(caseFile, submissions);
  const [showAll, setShowAll] = useState(false);
  const [note, setNote] = useState<ActionNote | null>(null);
  const room = Math.max(0, MAX_RECORDS - caseFile.records.length);
  const shown = showAll ? list.filtered : list.filtered.slice(0, pageSize);
  const imported = submissions.filter((s) => list.existing.has(s.accession)).length;

  function importSelected() {
    const { result, imported: done } = importTicked(props, submissions, list.selected);
    setNote(result);
    if (result.ok) list.drop(done);
  }

  return (
    <>
      <ClinVarFilterBar
        {...list.filters}
        importableCount={list.importableCount}
        selectedCount={list.selectedCount}
        room={room}
        onFiltersChange={list.changeFilters}
        onSelectAllImportable={list.selectImportable}
        onClearSelection={list.clear}
        onImportSelected={importSelected}
      />
      <ActionNoteLine note={note} />
      <p className="t-caption" aria-live="polite">
        {countLine(submissions, list.filtered.length, imported, room)}
      </p>
      {list.filtered.length === 0 ? <p className="t-caption">No ClinVar submissions match the current filters.</p> : null}
      <SubmissionRows {...props} shown={shown} list={list} />
      <ShowMoreButton folded={list.filtered.length - pageSize} showAll={showAll} onToggle={() => setShowAll((prev) => !prev)} />
    </>
  );
}
