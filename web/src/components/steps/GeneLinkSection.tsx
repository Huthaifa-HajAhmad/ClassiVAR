import { isValidGeneSymbol } from '../../lib/caseHelpers';
import type { ConditionSuggestion, InheritanceSuggestion } from '../../lib/intake';
import type { Condition, Inheritance, LookupEndpoint, LookupItem, LookupResponse } from '../../lib/types';
import { GeneRulesNote } from '../GeneRulesNote';
import { LookupCard } from '../LookupCard';
import { AreaStatus, type AreaStatusText } from './AreaStatus';
import { ConditionSuggestionsPanel } from './ConditionSuggestionsPanel';
import { GeneSourceTabs, geneTabDomId, type GeneExplorerTab } from './GeneSourceTabs';

export type { GeneExplorerTab };

const GENE_ENDPOINTS: readonly {
  id: LookupEndpoint;
  label: string;
  empty: string;
  actionLabel?: string;
}[] = [
  { id: 'clingen', label: 'ClinGen validity', empty: 'ClinGen returned no gene-disease ratings for this gene.', actionLabel: 'Use condition' },
  { id: 'g2p', label: 'Gene2Phenotype', empty: 'G2P returned no records for this gene.', actionLabel: 'Use condition' },
  { id: 'panelapp-uk', label: 'PanelApp England', empty: 'PanelApp England listed no panels for this gene.', actionLabel: 'Use inheritance' },
  { id: 'panelapp-au', label: 'PanelApp Australia', empty: 'PanelApp Australia listed no panels for this gene.', actionLabel: 'Use inheritance' },
  { id: 'cspec', label: 'ClinGen gene rules', empty: 'ClinGen listed no gene-specific rules for this gene.' },
];

const listsInheritance = (item: LookupItem) => (item.gene_link?.inheritance ?? 'unknown') !== 'unknown';

interface SourceLookupProps {
  source: (typeof GENE_ENDPOINTS)[number];
  gene: string;
  onSuccess: (response: Extract<LookupResponse, { ok: true }>) => void;
  onAction: (item: LookupItem, response: Extract<LookupResponse, { ok: true }>) => void;
}

function SourceLookup({ source, gene, onSuccess, onAction }: SourceLookupProps) {
  const isPanel = source.id === 'panelapp-uk' || source.id === 'panelapp-au';
  return (
    <LookupCard
      key={source.id}
      id={source.id}
      endpoint={source.id}
      query={gene}
      buttonLabel={`Check ${source.label}`}
      emptyText={source.empty}
      actionLabel={source.actionLabel}
      hasAction={isPanel ? listsInheritance : undefined}
      onSuccess={onSuccess}
      onAction={onAction}
    />
  );
}

interface GeneLinkSectionProps {
  gene: string;
  currentCondition?: Condition | null;
  conditions: ConditionSuggestion[];
  extraInheritances: InheritanceSuggestion[];
  selectedTab: GeneExplorerTab;
  endpointCounts: Partial<Record<LookupEndpoint, number>>;
  loadingSources: boolean;
  status: AreaStatusText | null;
  onSelectTab: (tab: GeneExplorerTab) => void;
  onApplyCondition: (suggestion: ConditionSuggestion) => void;
  onApplyInheritance: (inheritance: Inheritance, source: string) => void;
  onLookupSuccess: (endpoint: LookupEndpoint, gene: string, response: Extract<LookupResponse, { ok: true }>) => void;
  onLookupAction: (endpoint: LookupEndpoint, gene: string, item: LookupItem, response: Extract<LookupResponse, { ok: true }>) => void;
}

export function GeneLinkSection({
  gene,
  currentCondition,
  conditions,
  extraInheritances,
  selectedTab,
  endpointCounts,
  loadingSources,
  status,
  onSelectTab,
  onApplyCondition,
  onApplyInheritance,
  onLookupSuccess,
  onLookupAction,
}: GeneLinkSectionProps) {
  const activeEndpoint =
    selectedTab === 'curations'
      ? null
      : (GENE_ENDPOINTS.find((e) => e.id === selectedTab) ?? GENE_ENDPOINTS[0] ?? null);
  const capturedGene = gene.trim().toUpperCase();
  const tabs = [
    { id: 'curations' as const, label: `Curations (${conditions.length})` },
    ...GENE_ENDPOINTS.map(({ id, label }) => {
      const count = endpointCounts[id];
      return { id, label: count !== undefined ? `${label} (${count})` : label };
    }),
  ];

  return (
    <div className="section">
      <div className="row between">
        <h2 className="t-heading">Gene–disease evidence</h2>
        {loadingSources && isValidGeneSymbol(gene) ? (
          <span className="code-chip words neutral" aria-live="polite">Looking up gene sources…</span>
        ) : null}
      </div>

      <AreaStatus area="evidence" status={status} />

      <GeneSourceTabs tabs={tabs} selected={selectedTab} onSelect={onSelectTab} />

      <div id="gene-evidence-tabpanel" role="tabpanel" aria-labelledby={geneTabDomId(selectedTab)}>
        {activeEndpoint === null ? (
          <ConditionSuggestionsPanel
            currentCondition={currentCondition}
            conditions={conditions}
            extraInheritances={extraInheritances}
            onApplyCondition={onApplyCondition}
            onApplyInheritance={onApplyInheritance}
          />
        ) : (
          <SourceLookup
            source={activeEndpoint}
            gene={gene}
            onSuccess={(response) => onLookupSuccess(activeEndpoint.id, capturedGene, response)}
            onAction={(item, response) => onLookupAction(activeEndpoint.id, capturedGene, item, response)}
          />
        )}
      </div>

      {selectedTab === 'cspec' ? <GeneRulesNote gene={gene} /> : null}
    </div>
  );
}
