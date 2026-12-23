import type { CachedFinding, PrefetchCategory } from '../../lib/prefetch';
import type { CaseFile, Criterion, Observation } from '../../lib/types';
import type { RulesBundle, StepPlan } from '../../reviewEngine';
import { IconCheck } from '../Icons';
import { StepHintsCard } from './FactsCard';
import type { HelperActions } from './HelperLocusForms';
import { HelperPanel } from './HelperPanel';
import { RetrievedContextStrip } from './RetrievedContextStrip';

export interface GuidedEntry {
  group: { id: string; label: string; question: string; codes: readonly string[] };
  items: Criterion[];
  helper: string | null;
}

export function buildGuidedGroups(
  bundle: RulesBundle | null,
  activeCriteria: Criterion[],
): GuidedEntry[] {
  if (bundle && bundle.path.length > 0) {
    const byCode = new Map(activeCriteria.map((c) => [c.code, c]));
    return bundle.path.map((step) => ({
      group: { id: step.id, label: step.name, question: step.question, codes: step.criteria },
      items: step.criteria
        .map((code) => byCode.get(code))
        .filter((c): c is Criterion => Boolean(c)),
      helper: step.helper,
    }));
  }
  // Rules without a review path: one plain list, because the order is the rules' to give.
  const codes = activeCriteria.map((c) => c.code);
  const group = { id: 'all', label: 'All criteria', question: 'Which criteria does the evidence meet?', codes };
  return activeCriteria.length > 0 ? [{ group, items: activeCriteria, helper: null }] : [];
}

interface CriteriaGuidedBodyProps {
  grouped: GuidedEntry[];
  safeIndex: number;
  appliedMap: Map<string, unknown>;
  decisions: Record<string, string>;
  stepPlan: StepPlan | undefined;
  observations: Observation[];
  retrievedByCategory?: Record<PrefetchCategory, CachedFinding[]>;
  bundle: RulesBundle | null;
  caseFile: CaseFile;
  ba1Exception: boolean;
  helperActions: HelperActions;
  onSelectGroup: (index: number) => void;
}

export function CriteriaGuidedBody({
  grouped,
  safeIndex,
  appliedMap,
  decisions,
  stepPlan,
  observations,
  retrievedByCategory,
  bundle,
  caseFile,
  ba1Exception,
  helperActions,
  onSelectGroup,
}: CriteriaGuidedBodyProps) {
  const currentGroup = grouped[safeIndex];
  const groupId = currentGroup?.group.id;
  const retrievedFindings =
    retrievedByCategory && (groupId === 'population' || groupId === 'variant-type' || groupId === 'predictors')
      ? retrievedByCategory[groupId]
      : [];

  return (
    <>
      <div className="substeps" role="tablist" aria-label="Evidence categories">
        {grouped.map((entry, idx) => {
          const active = idx === safeIndex;
          const allDone = entry.items.every(
            (c) => appliedMap.has(c.code) || decisions[c.code] === 'does_not_apply',
          );
          return (
            <button
              key={entry.group.id}
              id={`btn-group-${entry.group.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              className={`substep-btn${active ? ' active' : allDone ? ' done' : ''}`}
              onClick={() => onSelectGroup(idx)}
            >
              {allDone && !active ? <IconCheck size={12} /> : null}
              <span>{entry.group.label}</span>
            </button>
          );
        })}
      </div>
      {stepPlan && bundle ? (
        <StepHintsCard hints={stepPlan.matchingHints} sources={bundle.sources} />
      ) : null}
      <RetrievedContextStrip findings={retrievedFindings} />
      {observations.length > 0 ? (
        <section
          className="cv-card"
          style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '4px' }}
        >
          <strong className="t-label">Kept on Evidence · {observations.length}</strong>
          {observations.map((obs, idx) => (
            <span key={idx} className="t-caption">
              {obs.source}: {obs.finding} ({obs.codes.join(', ')})
            </span>
          ))}
        </section>
      ) : null}
      {bundle && currentGroup ? (
        <HelperPanel
          stepId={currentGroup.group.id}
          helperKey={currentGroup.helper}
          tables={bundle.helpers}
          defaultInheritance={caseFile.condition?.inheritance ?? null}
          ba1Exception={ba1Exception}
          actions={helperActions}
        />
      ) : null}
    </>
  );
}
