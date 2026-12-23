import { RuleStatusPill } from '../RuleStatusPill';
import { compareConditions } from '../../lib/caseHelpers';
import {
  clinvarSubmissionUrl,
  formatInheritanceLabel,
  pubmedUrl,
} from '../../lib/clinvarImport';
import { CLASS_LABELS, CLASS_SHORT } from '../../lib/format';
import type {
  ClinVarSubmissionItem,
  Condition,
  LookupItem,
} from '../../lib/types';

interface ClinVarSubmissionRowProps {
  ruleStatus: string;
  submission: ClinVarSubmissionItem;
  lookupItem?: LookupItem;
  caseCondition: Condition | null | undefined;
  alreadyImported: boolean;
  checked: boolean;
  expanded: boolean;
  source: string;
  fetchedOn: string;
  onToggleSelect: (accession: string) => void;
  onToggleExpand: (accession: string) => void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => void;
}

export function ClinVarSubmissionRow({
  ruleStatus,
  submission: sub,
  lookupItem,
  caseCondition,
  alreadyImported,
  checked,
  expanded,
  source,
  fetchedOn,
  onToggleSelect,
  onToggleExpand,
  onKeepLookup,
}: ClinVarSubmissionRowProps) {
  const unclassified = sub.class === null;
  const disabled = alreadyImported || unclassified;
  const match = compareConditions(caseCondition, sub.condition);
  const matchLabel =
    match === 'same'
      ? 'Same condition'
      : match === 'different'
        ? 'Different condition · excluded from comparison'
        : 'Condition unconfirmed';
  const sourceLink = clinvarSubmissionUrl(sub);

  return (
    <div className="cv-card">
      <div
        className="row"
        style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}
      >
        <label
          className="row"
          style={{ gap: '8px', alignItems: 'center', cursor: disabled ? 'default' : 'pointer' }}
        >
          <input
            type="checkbox"
            checked={!disabled && checked}
            disabled={disabled}
            onChange={() => onToggleSelect(sub.accession)}
            aria-label={`Select ${sub.submitter} (${sub.accession}) for import`}
          />
          {sub.class ? (
            <span className={`class-badge ${sub.class}`} title={CLASS_LABELS[sub.class]}>
              {CLASS_SHORT[sub.class]}
            </span>
          ) : (
            <span className="code-chip neutral">
              Unclassified: {sub.classification || 'not provided'}
            </span>
          )}
          <strong>{sub.submitter}</strong>
          <span className="code-chip neutral">{sub.accession}</span>
        </label>

        <div className="row" style={{ gap: '6px' }}>
          <RuleStatusPill status={ruleStatus} />
          {alreadyImported ? <span className="code-chip neutral">Already imported</span> : null}
          <button
            id={`btn-expand-scv-${sub.accession}`}
            type="button"
            className="btn quiet sm"
            aria-expanded={expanded}
            onClick={() => onToggleExpand(sub.accession)}
          >
            {expanded ? 'Hide details' : 'Details'}
          </button>
        </div>
      </div>

      <div className="row" style={{ flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
        <span className="t-caption">
          Evaluated: <span className="t-figure">{sub.last_evaluated ?? 'Date unknown'}</span>
        </span>
        <span className="t-caption">Review status: {sub.review_status || 'Unknown'}</span>
        <span className="t-caption">Condition: {sub.condition?.name || 'Unknown'}</span>
        {sub.condition?.mondo ? <span className="code-chip neutral">{sub.condition.mondo}</span> : null}
        <span className="t-caption">
          Inheritance: {formatInheritanceLabel(sub.condition?.inheritance)}
        </span>
        <span className="t-caption">{matchLabel}</span>
      </div>

      {expanded ? (
        <div
          className="cv-sunken"
          style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <div className="t-caption">
            <strong>Published class:</strong> {sub.classification || 'Unknown'} ·{' '}
            <strong>Retrieved:</strong> {fetchedOn}
          </div>
          <div className="t-caption">
            <strong>Lab-stated criteria (reference text only — never counted):</strong>{' '}
            {sub.stated_criteria ? <span className="t-code">{sub.stated_criteria}</span> : 'None stated'}
          </div>
          <div className="t-caption" style={{ whiteSpace: 'pre-wrap' }}>
            <strong>Narrative:</strong> {sub.narrative || 'No narrative provided.'}
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
            <span className="t-caption">
              <strong>Citations:</strong>
            </span>
            {sub.pubmed_ids.length === 0 ? (
              <span className="t-caption">None cited</span>
            ) : (
              sub.pubmed_ids.map((pmid) => {
                const href = pubmedUrl(pmid);
                return href ? (
                  <a
                    key={pmid}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="code-chip neutral"
                  >
                    PMID {pmid}
                  </a>
                ) : null;
              })
            )}
          </div>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            {sourceLink ? (
              <a href={sourceLink} target="_blank" rel="noopener noreferrer" className="t-caption">
                View on ClinVar ({sub.variation_accession ?? sub.accession})
              </a>
            ) : (
              <span className="t-caption">ClinVar link unavailable</span>
            )}
            {lookupItem ? (
              <button
                id={`btn-keep-scv-${sub.accession}`}
                type="button"
                className="btn quiet sm"
                onClick={() => onKeepLookup(lookupItem, source, fetchedOn)}
              >
                Keep as observation
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ClinVarPlainItemList({
  items,
  source,
  fetchedOn,
  onKeepLookup,
}: {
  items: LookupItem[];
  source: string;
  fetchedOn: string;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {items.map((item, idx) => (
        <div key={`${item.title}-${idx}`} className="cv-card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong className="t-body">{item.title}</strong>
            <button
              id={`btn-lookup-action-clinvar-${idx}`}
              type="button"
              className="btn quiet sm"
              onClick={() => onKeepLookup(item, source, fetchedOn)}
            >
              Keep as observation
            </button>
          </div>
          <p className="t-caption" style={{ whiteSpace: 'pre-wrap' }}>
            {item.detail}
          </p>
        </div>
      ))}
    </div>
  );
}
