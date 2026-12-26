import { useState } from 'react';
import { compareConditions } from '../../lib/caseHelpers';
import { clinvarAccessionUrl, formatInheritanceLabel } from '../../lib/clinvarImport';
import { CLASS_SHORT } from '../../lib/format';
import type { Condition, SavedRecord } from '../../lib/types';
import { ActionNoteLine, type ActionNote } from '../ActionNote';
import { RuleStatusPill } from '../RuleStatusPill';
import { LabReasoningNote } from './LabReasoningNote';
import { SavedRecordBody } from './SavedRecordBody';

interface SavedLabRecordCardProps {
  record: SavedRecord;
  index: number;
  caseCondition: Condition | null | undefined;
  ruleStatus: string;
  reconstructedNoteCount: number;
  atObservationLimit?: boolean;
  note?: ActionNote | null;
  onRemove: (index: number) => void;
  onSaveReconstruction: (index: number, finding: string, codes: string[]) => boolean | void;
}

const MATCH_TEXT = {
  same: 'Same condition',
  different: 'Different condition (MONDO IDs differ) · excluded from comparison',
} as const;

function Accession({ accession }: { accession: string | undefined }) {
  if (!accession) return null;
  const href = clinvarAccessionUrl(accession);
  if (!href) return <span className="code-chip neutral">{accession}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="code-chip neutral">
      {accession}
    </a>
  );
}

function RecordTitle({ record, caseCondition, ruleStatus }: Pick<SavedLabRecordCardProps, 'record' | 'caseCondition' | 'ruleStatus'>) {
  const match = compareConditions(caseCondition, record.condition);
  return (
    <div className="stack-1">
      <div className="row">
        {record.class ? (
          <span className={`class-badge ${record.class}`}>{CLASS_SHORT[record.class]}</span>
        ) : (
          <span className="code-chip words neutral">No class</span>
        )}
        <strong>{record.label}</strong>
        <RuleStatusPill status={ruleStatus} />
      </div>
      <div className="row">
        <span className="t-caption">{record.year ?? 'Date unknown'}</span>
        <span className="t-caption">{match === 'same' || match === 'different' ? MATCH_TEXT[match] : 'Check condition'}</span>
        <Accession accession={record.source?.accession} />
      </div>
      {record.condition ? (
        <div className="row">
          <span className="t-caption">Condition: {record.condition.name}</span>
          {record.condition.mondo ? <span className="code-chip neutral">{record.condition.mondo}</span> : null}
          <span className="t-caption">Inheritance: {formatInheritanceLabel(record.condition.inheritance)}</span>
        </div>
      ) : null}
    </div>
  );
}

function CardActions({ index, hasSource, showProvenance, writing, onToggleProvenance, onToggleNote, onRemove }: {
  index: number;
  hasSource: boolean;
  showProvenance: boolean;
  writing: boolean;
  onToggleProvenance: () => void;
  onToggleNote: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="row">
      {hasSource ? (
        <button
          id={`btn-record-provenance-${index}`}
          type="button"
          className="btn quiet sm"
          aria-expanded={showProvenance}
          onClick={onToggleProvenance}
        >
          {showProvenance ? 'Hide provenance' : 'Provenance'}
        </button>
      ) : null}
      <button id={`btn-reconstruct-record-${index}`} type="button" className="btn quiet sm" aria-expanded={writing} onClick={onToggleNote}>
        Add a note on the lab&apos;s reasoning
      </button>
      <button id={`btn-remove-record-${index}`} type="button" className="btn quiet sm" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

export function SavedLabRecordCard(props: SavedLabRecordCardProps) {
  const { record, index, atObservationLimit = false } = props;
  const [showProvenance, setShowProvenance] = useState(false);
  const [writing, setWriting] = useState(false);

  return (
    <div className="cv-card">
      <div className="record-head">
        <RecordTitle record={record} caseCondition={props.caseCondition} ruleStatus={props.ruleStatus} />
        <CardActions
          index={index}
          hasSource={Boolean(record.source)}
          showProvenance={showProvenance}
          writing={writing}
          onToggleProvenance={() => setShowProvenance((prev) => !prev)}
          onToggleNote={() => setWriting((prev) => !prev)}
          onRemove={() => props.onRemove(index)}
        />
      </div>

      <SavedRecordBody record={record} noteCount={props.reconstructedNoteCount} showProvenance={showProvenance} />
      <ActionNoteLine note={props.note} />

      {writing ? (
        <LabReasoningNote
          index={index}
          atObservationLimit={atObservationLimit}
          onCancel={() => setWriting(false)}
          onSave={(finding, codes) => {
            if (props.onSaveReconstruction(index, finding, codes) !== false) setWriting(false);
          }}
        />
      ) : null}
    </div>
  );
}
