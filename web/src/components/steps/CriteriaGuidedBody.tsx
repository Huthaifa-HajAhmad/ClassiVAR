import type { GuidedEntry } from '../../lib/guidedGroups';
import type { CachedFinding, PrefetchCategory } from '../../lib/prefetch';
import { chosenToolId } from '../../lib/predictionTool';
import type { CaseFile, Observation } from '../../lib/types';
import type { RulesBundle, StepPlan } from '../../reviewEngine';
import { GroupTabs, KeptObservations } from './CriteriaGuidedParts';
import { StepHintsCard } from './FactsCard';
import type { HelperActions } from './HelperLocusForms';
import { HelperPanel } from './HelperPanel';
import { RetrievedContextStrip } from './RetrievedContextStrip';

interface CriteriaGuidedBodyProps {
  grouped: GuidedEntry[];
  safeIndex: number;
  appliedMap: Map<string, unknown>;
  decisions: Record<string, string>;
  stepPlan: StepPlan | undefined;
  observations: Observation[];
  retrievedByCategory: Record<PrefetchCategory, CachedFinding[]>;
  bundle: RulesBundle | null;
  caseFile: CaseFile;
  ba1Exception: boolean;
  helperActions: HelperActions;
  onSelectGroup: (index: number) => void;
}

/** The PP1 and PP4 helper lives with segregation; the case data group points there. */
function locusHomeFor(grouped: GuidedEntry[], groupId: string, onSelectGroup: (index: number) => void) {
  const index = grouped.findIndex((entry) => entry.group.id === 'segregation');
  const home = grouped[index];
  if (groupId !== 'case-data' || !home) return undefined;
  return { label: home.group.label, onOpen: () => onSelectGroup(index) };
}

function GroupHelper({
  grouped,
  entry,
  bundle,
  caseFile,
  retrievedByCategory,
  ba1Exception,
  helperActions,
  onSelectGroup,
}: Pick<CriteriaGuidedBodyProps, 'grouped' | 'caseFile' | 'retrievedByCategory' | 'ba1Exception' | 'helperActions' | 'onSelectGroup'> & {
  entry: GuidedEntry;
  bundle: RulesBundle;
}) {
  return (
    <HelperPanel
      stepId={entry.group.id}
      helperKey={entry.helper}
      tables={bundle.helpers}
      defaultInheritance={caseFile.condition?.inheritance ?? null}
      ba1Exception={ba1Exception}
      actions={helperActions}
      review={caseFile.review}
      found={retrievedByCategory}
      grch38={caseFile.identity?.grch38}
      locusHome={locusHomeFor(grouped, entry.group.id, onSelectGroup)}
    />
  );
}

export function CriteriaGuidedBody(props: CriteriaGuidedBodyProps) {
  const { grouped, safeIndex, appliedMap, decisions, stepPlan, observations, bundle, caseFile, onSelectGroup } = props;
  const entry = grouped[safeIndex];
  // Only some steps have a category of retrieved findings.
  const found = props.retrievedByCategory[entry?.group.id as PrefetchCategory] ?? [];

  return (
    <>
      <GroupTabs
        grouped={grouped}
        safeIndex={safeIndex}
        isDone={(code) => appliedMap.has(code) || decisions[code] === 'does_not_apply'}
        onSelectGroup={onSelectGroup}
      />
      {stepPlan && bundle ? <StepHintsCard hints={stepPlan.matchingHints} sources={bundle.sources} /> : null}
      <RetrievedContextStrip findings={found} predictionTool={chosenToolId(caseFile.review, bundle)} />
      <KeptObservations observations={observations} />
      {bundle && entry ? (
        // A new key for each group, so that a half-filled helper never carries into another group.
        <GroupHelper key={entry.group.id} {...props} bundle={bundle} entry={entry} />
      ) : null}
    </>
  );
}
