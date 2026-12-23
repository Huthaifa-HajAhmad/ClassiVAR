import { useMemo, useState } from 'react';
import type { CriterionEditorDraft } from '../../hooks/useCriteriaWorkspaceState';
import {
  buildApplied,
  DISCOURAGED_CODES,
  formatStrength,
  MAX_REASON_CHARS,
  safeSourceUrl,
} from '../../lib/criteria';
import { formatPoints } from '../../lib/format';
import type { Applied, Criterion } from '../../lib/types';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';

interface CriterionEditorProps {
  criterion: Criterion;
  initialApplied?: Applied;
  detail?: CriterionDetail;
  sources?: RuleSource[];
  draft?: CriterionEditorDraft;
  onUpdateDraft?: (patch: Partial<CriterionEditorDraft>) => void;
  checkGuide?: (code: string, situation: string, geneLevel?: string | null) => GuideStrengthResult | null;
  onApply: (applied: Applied) => string | null;
  onDone: () => void;
  onCancel: () => void;
}

export function CriterionEditor({
  criterion,
  initialApplied,
  detail,
  sources,
  draft,
  onUpdateDraft,
  checkGuide,
  onApply,
  onDone,
  onCancel,
}: CriterionEditorProps) {
  const [strength, setStrengthState] = useState(draft?.strength ?? initialApplied?.strength ?? criterion.defaultStrength);
  const [geneLevel, setGeneLevelState] = useState(draft?.geneLevel ?? initialApplied?.gene_level ?? '');
  const [situation, setSituationState] = useState(draft?.situation ?? initialApplied?.situation ?? '');
  const [reason, setReasonState] = useState(draft?.reason ?? initialApplied?.reason ?? '');
  const [error, setError] = useState<string | null>(null);

  const setStrength = (v: string) => { setStrengthState(v); onUpdateDraft?.({ strength: v }); };
  const setGeneLevel = (v: string) => { setGeneLevelState(v); onUpdateDraft?.({ geneLevel: v }); };
  const setSituation = (v: string) => { setSituationState(v); onUpdateDraft?.({ situation: v }); };
  const setReason = (v: string) => { setReasonState(v); onUpdateDraft?.({ reason: v }); };

  const discouraged = detail?.discouraged ?? DISCOURAGED_CODES.has(criterion.code);
  const hasGeneLevels = criterion.geneLevels.length > 0;
  const hasGuides = criterion.guides.length > 0;

  const engineGuideCheck = useMemo(() => {
    if (!hasGuides || !situation || !checkGuide) return null;
    return checkGuide(criterion.code, situation, hasGeneLevels ? geneLevel || null : null);
  }, [hasGuides, hasGeneLevels, situation, geneLevel, criterion.code, checkGuide]);

  const sourceRecord = useMemo(() => {
    if (!detail || !sources) return null;
    return sources.find((s) => s.id === detail.strengthSource) ?? sources.find((s) => s.id === detail.source) ?? null;
  }, [detail, sources]);
  const sourceUrl = safeSourceUrl(sourceRecord?.url);

  function syncGuideStrength(nextSituation: string, nextGeneLevel: string) {
    if (!nextSituation) return;
    const checked = checkGuide
      ? checkGuide(criterion.code, nextSituation, hasGeneLevels ? nextGeneLevel || null : null)
      : null;
    if (checked?.strength && criterion.strengths.includes(checked.strength)) {
      setStrength(checked.strength);
      return;
    }
    const guide = criterion.guides.find((g) => g.id === nextSituation);
    if (!checked && guide?.strength && criterion.strengths.includes(guide.strength)) {
      setStrength(guide.strength);
    }
  }

  function handleGeneLevelChange(nextId: string) {
    setGeneLevel(nextId);
    syncGuideStrength(situation, nextId);
  }

  function handleGuideChange(nextId: string) {
    setSituation(nextId);
    syncGuideStrength(nextId, geneLevel);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const next = buildApplied(criterion, {
        strength,
        geneLevel: hasGeneLevels ? geneLevel : undefined,
        situation: hasGuides ? situation : undefined,
        reason,
      });
      const engineErr = onApply(next);
      if (engineErr) {
        setError(engineErr);
        return;
      }
      setError(null);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply criterion.');
    }
  }

  const allGeneLevels = detail?.geneLevels ?? criterion.geneLevels.map((g) => ({ ...g, situation: '', steps: 0 }));
  const allGuides = detail?.guides ?? criterion.guides.map((g) => ({ ...g, situation: '', strength: g.strength }));

  return (
    <form className="crit-editor" onSubmit={handleSubmit} aria-label={`Configure ${criterion.code}`}>
      {discouraged ? (
        <div className="notice warning" role="note">
          ClinGen recommends against counting {criterion.code}. If applied, it is listed for
          documentation without adding points.
        </div>
      ) : null}

      {detail?.note ? <p className="t-caption">{detail.note}</p> : null}

      {detail?.originalStrength ? (
        <p className="t-caption">
          2015 default: {formatStrength(detail.originalStrength)} → today:{' '}
          {formatStrength(detail.defaultStrength)}
          {detail.maxStrength ? ` (limit: ${formatStrength(detail.maxStrength)})` : ''}.
        </p>
      ) : detail?.maxStrength ? (
        <p className="t-caption">Published strength limit: {formatStrength(detail.maxStrength)}.</p>
      ) : null}

      {hasGeneLevels ? (
        <>
          <div className="field">
            <label htmlFor={`gene-level-${criterion.code}`} className="t-label">
              Gene-level mechanism
            </label>
            <select
              id={`gene-level-${criterion.code}`}
              className="select"
              value={geneLevel}
              onChange={(e) => handleGeneLevelChange(e.target.value)}
              aria-label={`${criterion.code} gene-level mechanism`}
            >
              <option value="">Choose gene-level answer…</option>
              {allGeneLevels.map((gl) => (
                <option key={gl.id} value={gl.id}>
                  {gl.label}
                  {gl.steps === null ? ' (does not apply)' : ''}
                </option>
              ))}
            </select>
          </div>
          <p className="t-caption" style={{ marginTop: '-4px' }}>
            Choose both the gene-level answer and variant situation. The engine checks that they
            agree with the selected strength before applying.
          </p>
        </>
      ) : null}

      {hasGuides ? (
        <div className="field">
          <label htmlFor={`guide-${criterion.code}`} className="t-label">
            Variant situation
          </label>
          <select
            id={`guide-${criterion.code}`}
            className="select"
            value={situation}
            onChange={(e) => handleGuideChange(e.target.value)}
            aria-label={`${criterion.code} guide situation`}
          >
            <option value="">Choose situation…</option>
            {allGuides.map((guide) => (
              <option key={guide.id} value={guide.id}>
                {guide.label} ({guide.strength ? formatStrength(guide.strength) : 'does not apply'})
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {engineGuideCheck ? (
        <div className="notice" role="status">
          {engineGuideCheck.strength
            ? `Engine strength: ${formatStrength(engineGuideCheck.strength)}`
            : engineGuideCheck.reason ?? 'This combination does not apply.'}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor={`strength-${criterion.code}`} className="t-label">
          Strength
        </label>
        <select
          id={`strength-${criterion.code}`}
          className="select"
          value={strength}
          onChange={(e) => setStrength(e.target.value)}
          aria-label={`${criterion.code} strength`}
        >
          {criterion.strengths.map((s) => {
            const pts = detail?.points[s];
            return (
              <option key={s} value={s}>
                {formatStrength(s)}{pts !== undefined ? ` (${formatPoints(pts)} pts)` : ''}
              </option>
            );
          })}
        </select>
      </div>

      <div className="field field-top">
        <label htmlFor={`reason-${criterion.code}`} className="t-label">
          Evidence note / reason
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <textarea
            id={`reason-${criterion.code}`}
            className="textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why this criterion applies (no patient identifiers)."
            aria-label={`Reason for ${criterion.code}`}
            maxLength={MAX_REASON_CHARS}
          />
          <span className="t-caption t-figure" style={{ textAlign: 'right' }}>
            {reason.length} / {MAX_REASON_CHARS}
          </span>
        </div>
      </div>

      {sourceRecord ? (
        <p className="t-caption">
          Source: {sourceRecord.citation}
          {sourceUrl ? (
            <>
              {' '}
              <a href={sourceUrl} target="_blank" rel="noreferrer">
                Open source
              </a>
            </>
          ) : null}
        </p>
      ) : null}

      {error ? (
        <div className="notice warning" role="alert">
          {error}
        </div>
      ) : null}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          id={`btn-cancel-${criterion.code}`}
          type="button"
          className="btn quiet sm"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button id={`btn-apply-${criterion.code}`} type="submit" className="btn primary sm">
          Apply {criterion.code}
        </button>
      </div>
    </form>
  );
}
