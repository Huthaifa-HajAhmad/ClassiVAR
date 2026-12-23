import { isValidGeneSymbol } from '../../lib/caseHelpers';
import type { ConditionSuggestion, InheritanceSuggestion } from '../../lib/intake';
import type { Condition, Inheritance, LookupEndpoint, LookupItem, LookupResponse } from '../../lib/types';
import { LookupCard } from '../LookupCard';
import { ConditionSuggestionsPanel } from './ConditionSuggestionsPanel';

export type GeneExplorerTab = 'curations' | LookupEndpoint;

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
  { id: 'cspec', label: 'ClinGen CSPEC', empty: 'ClinGen CSPEC returned no rule specifications for this gene.' },
];

interface GeneLinkSectionProps {
  gene: string;
  currentCondition?: Condition | null;
  conditions: ConditionSuggestion[];
  extraInheritances: InheritanceSuggestion[];
  selectedTab: GeneExplorerTab;
  endpointCounts: Partial<Record<LookupEndpoint, number>>;
  loadingSources: boolean;
  onSelectTab: (tab: GeneExplorerTab) => void;
  onApplyCondition: (suggestion: ConditionSuggestion) => void;
  onApplyMondo: (mondo: string, source: string) => void;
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
  onSelectTab,
  onApplyCondition,
  onApplyMondo,
  onApplyInheritance,
  onLookupSuccess,
  onLookupAction,
}: GeneLinkSectionProps) {
  const activeEndpoint =
    selectedTab === 'curations'
      ? null
      : (GENE_ENDPOINTS.find((e) => e.id === selectedTab) ?? GENE_ENDPOINTS[0] ?? null);
  const capturedGene = gene.trim().toUpperCase();
  const tabIds: GeneExplorerTab[] = ['curations', ...GENE_ENDPOINTS.map((e) => e.id)];
  const tabDomId = (tab: GeneExplorerTab) => `btn-gene-src-${tab}`;

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, current: GeneExplorerTab) {
    const idx = tabIds.indexOf(current);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabIds.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabIds.length) % tabIds.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabIds.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const nextTab = tabIds[nextIdx];
    if (!nextTab) return;
    onSelectTab(nextTab);
    document.getElementById(tabDomId(nextTab))?.focus();
  }

  return (
    <div className="section">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <h2 className="t-heading">Gene–disease evidence</h2>
        {loadingSources && isValidGeneSymbol(gene) ? (
          <span className="code-chip neutral" aria-live="polite">Prefetching gene sources…</span>
        ) : null}
      </div>

      <div className="seg" role="tablist" aria-label="Gene evidence database">
        <button
          id="btn-gene-src-curations"
          type="button"
          role="tab"
          aria-selected={selectedTab === 'curations'}
          aria-controls="gene-evidence-tabpanel"
          tabIndex={selectedTab === 'curations' ? 0 : -1}
          onKeyDown={(e) => handleTabKeyDown(e, 'curations')}
          onClick={() => onSelectTab('curations')}
        >
          Curations ({conditions.length})
        </button>
        {GENE_ENDPOINTS.map((ep) => {
          const count = endpointCounts[ep.id];
          const label = count !== undefined ? `${ep.label} (${count})` : ep.label;
          return (
            <button
              key={ep.id}
              id={tabDomId(ep.id)}
              type="button"
              role="tab"
              aria-selected={selectedTab === ep.id}
              aria-controls="gene-evidence-tabpanel"
              tabIndex={selectedTab === ep.id ? 0 : -1}
              onKeyDown={(e) => handleTabKeyDown(e, ep.id)}
              onClick={() => onSelectTab(ep.id)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div id="gene-evidence-tabpanel" role="tabpanel" aria-labelledby={tabDomId(selectedTab)}>
        {activeEndpoint === null ? (
          <ConditionSuggestionsPanel
            currentCondition={currentCondition}
            conditions={conditions}
            extraInheritances={extraInheritances}
            onApplyCondition={onApplyCondition}
            onApplyMondo={onApplyMondo}
            onApplyInheritance={onApplyInheritance}
          />
        ) : (
          <LookupCard
            key={activeEndpoint.id}
            id={activeEndpoint.id}
            endpoint={activeEndpoint.id}
            query={gene}
            buttonLabel={`Check ${activeEndpoint.label}`}
            emptyText={activeEndpoint.empty}
            actionLabel={activeEndpoint.actionLabel}
            onSuccess={(response) => onLookupSuccess(activeEndpoint.id, capturedGene, response)}
            onAction={(item, response) => onLookupAction(activeEndpoint.id, capturedGene, item, response)}
          />
        )}
      </div>
    </div>
  );
}
