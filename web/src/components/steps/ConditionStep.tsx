import { useEffect, useRef, useState } from 'react';
import { subscribeLookupCache } from '../../lib/api';
import { isMondoId, updateConditionWithDependencies } from '../../lib/caseHelpers';
import {
  geneLookupSuggestions,
  suggestConditionsFromReports,
  suggestGenesForCase,
  type ConditionSuggestion,
} from '../../lib/intake';
import {
  prefetchForGene,
  readCachedGeneSuggestions,
  subscribePrefetchState,
} from '../../lib/prefetch';
import {
  clearRecentInputs,
  isRecentInputsEnabled,
  readRecentInputs,
  recordRecentCondition,
  recordRecentGene,
  setRecentInputsEnabled,
  type RecentInputsStore,
} from '../../lib/recentInputs';
import type {
  Assessment,
  CaseFile,
  GeneDecision,
  Inheritance,
  LookupEndpoint,
  LookupItem,
  LookupResponse,
  StepId,
} from '../../lib/types';
import { IconChevronRight } from '../Icons';
import { PageFrame } from '../PageFrame';
import type { AreaStatusText, StatusArea } from './AreaStatus';
import { ConditionFieldsSection } from './ConditionFieldsSection';
import { GeneLinkSection, type GeneExplorerTab } from './GeneLinkSection';
import { RecentInputsControl } from './RecentInputsControl';

/** Points to the gene question while it is still open; it is never answered for the curator. */
function withOpenQuestion(note: string, decision: GeneDecision): string {
  return decision === 'not_decided' ? `${note} Next: answer “Does this gene cause this condition?” above.` : note;
}

interface ConditionStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => void;
  onGoTo: (step: StepId) => void;
}

export function ConditionStep({ caseFile, assessment, onChange, onGoTo }: ConditionStepProps) {
  const conditionName = caseFile.condition?.name ?? '';
  const savedMondo = caseFile.condition?.mondo ?? '';
  const [mondoValue, setMondoValue] = useState(savedMondo);
  const [status, setStatus] = useState<AreaStatusText | null>(null);
  const [cacheTick, setCacheTick] = useState(0);
  const [recentEnabled, setRecentEnabled] = useState<boolean>(isRecentInputsEnabled);
  const [recents, setRecents] = useState<RecentInputsStore>(readRecentInputs);
  const [selectedTab, setSelectedTab] = useState<GeneExplorerTab>(() => {
    const initialGene = readCachedGeneSuggestions(caseFile.gene);
    const hasSuggestions = initialGene.conditions.length > 0 || suggestConditionsFromReports(caseFile).length > 0;
    return hasSuggestions ? 'curations' : 'clingen';
  });

  const inheritance = caseFile.condition?.inheritance ?? 'unknown';
  const mondoInvalid = mondoValue.trim().length > 0 && !isMondoId(mondoValue);

  useEffect(() => {
    const bump = () => setCacheTick((n) => n + 1);
    const u1 = subscribeLookupCache(bump);
    const u2 = subscribePrefetchState(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  const lastSavedMondoRef = useRef(savedMondo);
  useEffect(() => {
    if (savedMondo !== lastSavedMondoRef.current) {
      lastSavedMondoRef.current = savedMondo;
      setMondoValue(savedMondo);
    }
  }, [savedMondo]);

  const activeLookupRef = useRef({ tab: selectedTab, gene: caseFile.gene.trim().toUpperCase() });
  activeLookupRef.current = { tab: selectedTab, gene: caseFile.gene.trim().toUpperCase() };

  const say = (area: StatusArea, text: string) => setStatus({ area, text });

  function commitCondition(nextCondition: CaseFile['condition'], note?: string, recordRecent = false) {
    const hadDecision = caseFile.gene_decision !== 'not_decided';
    const next = updateConditionWithDependencies(caseFile, nextCondition);
    onChange(next);
    if (recordRecent && recentEnabled && nextCondition?.name.trim()) {
      setRecents(
        recordRecentCondition({
          name: nextCondition.name,
          mondo: nextCondition.mondo ?? undefined,
          inheritance: nextCondition.inheritance,
        }),
      );
    }
    // A note comes from a choice in the gene evidence section, so it is shown there.
    if (note) say('evidence', note);
    else if (hadDecision && next.gene_decision === 'not_decided') {
      say('condition', 'Gene–condition validity decision was reset to Not decided because the condition changed.');
    }
  }

  function updateCondition(patch: { name?: string; mondo?: string; inheritance?: Inheritance }) {
    const name = patch.name ?? conditionName;
    const draft = patch.name === undefined ? patch.mondo ?? mondoValue : '';
    setMondoValue(draft);
    const mondo = isMondoId(draft) ? draft.trim().toUpperCase() : '';
    lastSavedMondoRef.current = mondo;
    const nextInheritance = patch.inheritance ?? inheritance;
    if (!name.trim() && !mondo.trim() && nextInheritance === 'unknown') {
      commitCondition(null);
      return;
    }
    commitCondition({ name, ...(mondo ? { mondo } : {}), inheritance: nextInheritance });
  }

  function handleApplyConditionSuggestion(suggestion: ConditionSuggestion) {
    const nextMondo = suggestion.mondo ?? '';
    const nextInheritance = suggestion.inheritance !== 'unknown' ? suggestion.inheritance : inheritance;
    setMondoValue(nextMondo);
    lastSavedMondoRef.current = nextMondo;
    commitCondition(
      { name: suggestion.name, ...(nextMondo ? { mondo: nextMondo } : {}), inheritance: nextInheritance },
      `Condition set to ${suggestion.name} from ${suggestion.source}.`,
      true,
    );
  }

  function handleApplyInheritanceSuggestion(nextInh: Inheritance, source: string) {
    const cleanMondo = isMondoId(mondoValue) ? mondoValue.trim().toUpperCase() : '';
    commitCondition(
      { name: conditionName, ...(cleanMondo ? { mondo: cleanMondo } : {}), inheritance: nextInh },
      `Inheritance set from ${source} (condition name and MONDO preserved).`,
      true,
    );
  }

  function handleGeneChange(raw: string, note?: string, recordNow = false) {
    const nextGene = raw.trim().toUpperCase();
    const hadDecision = caseFile.gene_decision !== 'not_decided';
    const changed = nextGene !== caseFile.gene.trim().toUpperCase();
    onChange({ ...caseFile, gene: nextGene, gene_decision: changed ? 'not_decided' : caseFile.gene_decision });
    if (recordNow && recentEnabled && nextGene) setRecents(recordRecentGene(nextGene));
    if (note) say('gene', note);
    else if (changed && hadDecision) {
      say('gene', 'Gene–condition validity decision was reset to Not decided because the gene changed.');
    }
  }

  function handleGeneCommit(raw: string) {
    const nextGene = raw.trim().toUpperCase();
    if (recentEnabled && nextGene) setRecents(recordRecentGene(nextGene));
  }

  function handleLookupSuccess(endpoint: LookupEndpoint, gene: string) {
    if (activeLookupRef.current.tab !== endpoint || activeLookupRef.current.gene !== gene) return;
    if (recentEnabled && gene) setRecents(recordRecentGene(gene));
    void prefetchForGene(gene, endpoint);
    setCacheTick((n) => n + 1);
  }

  function handleLookupAction(
    endpoint: LookupEndpoint,
    gene: string,
    item: LookupItem,
    response: Extract<LookupResponse, { ok: true }>,
  ) {
    if (activeLookupRef.current.tab !== endpoint || activeLookupRef.current.gene !== gene) return;
    const single = geneLookupSuggestions(endpoint, { ...response, data: [item] });
    if (single.conditions[0]) handleApplyConditionSuggestion(single.conditions[0]);
    else if (single.inheritances[0]) {
      handleApplyInheritanceSuggestion(single.inheritances[0].inheritance, single.inheritances[0].source);
    }
  }

  void cacheTick;
  const cachedGene = readCachedGeneSuggestions(caseFile.gene);
  const reportConditions = suggestConditionsFromReports(caseFile);
  const recentConditions: ConditionSuggestion[] = recentEnabled
    ? recents.conditions.map((c) => ({
        key: `recent|${c.name.toLowerCase()}|${c.mondo ?? ''}|${c.inheritance}`,
        name: c.name,
        mondo: c.mondo,
        inheritance: c.inheritance,
        source: `Recent inputs (${c.updatedOn})`,
        provenance: 'suggested',
      }))
    : [];
  const allConditionSuggestions = [...cachedGene.conditions, ...reportConditions, ...recentConditions];
  const geneSuggestions = suggestGenesForCase(caseFile, recentEnabled ? recents.genes : []);

  return (
    <PageFrame
      step="condition"
      assessment={assessment}
      onGoTo={onGoTo}
      footerRight={
        <button id="btn-next-evidence" type="button" className="btn primary" onClick={() => onGoTo('evidence')}>
          Continue to Evidence
          <IconChevronRight size={15} />
        </button>
      }
    >
      <div className="section">
        <ConditionFieldsSection
          conditionName={conditionName}
          mondoValue={mondoValue}
          mondoInvalid={mondoInvalid}
          inheritance={inheritance}
          gene={caseFile.gene}
          geneDecision={caseFile.gene_decision}
          geneSuggestions={geneSuggestions}
          status={status}
          onUpdate={updateCondition}
          onGeneChange={handleGeneChange}
          onGeneCommit={handleGeneCommit}
          onGeneDecisionChange={(gene_decision) => onChange({ ...caseFile, gene_decision })}
        />
      </div>

      <GeneLinkSection
        gene={caseFile.gene}
        currentCondition={caseFile.condition}
        conditions={allConditionSuggestions}
        extraInheritances={cachedGene.inheritances}
        selectedTab={selectedTab}
        endpointCounts={cachedGene.counts}
        loadingSources={cachedGene.loading}
        status={status && { ...status, text: withOpenQuestion(status.text, caseFile.gene_decision) }}
        onSelectTab={setSelectedTab}
        onApplyCondition={handleApplyConditionSuggestion}
        onApplyInheritance={handleApplyInheritanceSuggestion}
        onLookupSuccess={handleLookupSuccess}
        onLookupAction={handleLookupAction}
      />

      <RecentInputsControl
        idPrefix="conditions"
        enabled={recentEnabled}
        hasItems={recents.genes.length > 0 || recents.conditions.length > 0}
        onToggle={(next) => {
          setRecentEnabled(next);
          setRecents(setRecentInputsEnabled(next));
        }}
        onClear={() => setRecents(clearRecentInputs())}
      />
    </PageFrame>
  );
}
