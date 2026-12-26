import { useMemo, useState } from 'react';
import type { CriterionEditorDraft } from '../../hooks/useCriteriaWorkspaceState';
import { buildApplied, formatStrength } from '../../lib/criteria';
import type { Applied, Criterion, Strength } from '../../lib/types';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';
import {
  GeneLevelField,
  GuideField,
  ReasonField,
  SourceLine,
  StrengthField,
  StrengthHistory,
} from './CriterionEditorFields';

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

  const setStrength = (v: Strength) => { setStrengthState(v); onUpdateDraft?.({ strength: v }); };
  const setGeneLevel = (v: string) => { setGeneLevelState(v); onUpdateDraft?.({ geneLevel: v }); };
  const setSituation = (v: string) => { setSituationState(v); onUpdateDraft?.({ situation: v }); };
  const setReason = (v: string) => { setReasonState(v); onUpdateDraft?.({ reason: v }); };

  const discouraged = criterion.discouraged;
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

      <StrengthHistory detail={detail} />

      {hasGeneLevels ? (
        <GeneLevelField code={criterion.code} levels={allGeneLevels} value={geneLevel} onChange={handleGeneLevelChange} />
      ) : null}

      {hasGuides ? (
        <GuideField code={criterion.code} guides={allGuides} value={situation} onChange={handleGuideChange} />
      ) : null}

      {engineGuideCheck ? (
        <div className="notice" role="status">
          {engineGuideCheck.strength
            ? `Engine strength: ${formatStrength(engineGuideCheck.strength)}`
            : engineGuideCheck.reason ?? 'This combination does not apply.'}
        </div>
      ) : null}

      <StrengthField criterion={criterion} detail={detail} value={strength} onChange={setStrength} />
      <ReasonField criterion={criterion} detail={detail} strength={strength} value={reason} onChange={setReason} />

      {sourceRecord ? <SourceLine source={sourceRecord} /> : null}

      {error ? (
        <div className="notice warning" role="alert">
          {error}
        </div>
      ) : null}

      <div className="row end">
        <button
          id={`btn-cancel-${criterion.code}`}
          type="button"
          className="btn quiet sm"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button id={`btn-apply-${criterion.code}`} type="submit" className="btn secondary sm">
          Apply {criterion.code}
        </button>
      </div>
    </form>
  );
}
