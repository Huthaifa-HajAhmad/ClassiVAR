import type { ConditionEntry } from '../../hooks/useConditionEntry';
import type { FoundResponse } from '../../hooks/useLookupRun';
import { isValidGeneSymbol } from '../../lib/caseHelpers';
import type { GeneExplorerTab } from '../../lib/conditionPage';
import type { LookupEndpoint, LookupItem } from '../../lib/types';
import { GeneRulesNote } from '../GeneRulesNote';
import { LookupCard } from '../LookupCard';
import { AreaStatus } from './AreaStatus';
import { ConditionSuggestionsPanel } from './ConditionSuggestionsPanel';
import { GeneSourceTabs, geneTabDomId } from './GeneSourceTabs';

const GENE_SOURCES: readonly {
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
  source: (typeof GENE_SOURCES)[number];
  gene: string;
  onSuccess: (response: FoundResponse) => void;
  onAction: (item: LookupItem, response: FoundResponse) => void;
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

function tabLabels({ sources, conditionSuggestions }: ConditionEntry): { id: GeneExplorerTab; label: string }[] {
  return [
    { id: 'curations', label: `Curations (${conditionSuggestions.length})` },
    ...GENE_SOURCES.map(({ id, label }) => {
      const count = sources.counts[id];
      return { id, label: count !== undefined ? `${label} (${count})` : label };
    }),
  ];
}

/** What the open tab holds: all curations together, or the lookup of one source. */
function GeneTabPanel({ entry }: { entry: ConditionEntry }) {
  const { caseFile: { gene, condition }, sources } = entry;
  const source = GENE_SOURCES.find(({ id }) => id === sources.tab);
  if (!source) {
    return (
      <ConditionSuggestionsPanel
        currentCondition={condition}
        conditions={entry.conditionSuggestions}
        extraInheritances={entry.extraInheritances}
        onApplyCondition={entry.applyCondition}
        onApplyInheritance={entry.applyInheritance}
      />
    );
  }
  // The gene these answers are about, also when the text changes before they arrive.
  const askedGene = gene.trim().toUpperCase();
  return (
    <SourceLookup
      source={source}
      gene={gene}
      onSuccess={() => sources.lookupSucceeded(source.id, askedGene)}
      onAction={(item, response) => sources.applyLookupItem(source.id, askedGene, item, response)}
    />
  );
}

export function GeneLinkSection({ entry }: { entry: ConditionEntry }) {
  const { caseFile: { gene }, sources } = entry;
  return (
    <div className="section">
      <div className="row between">
        <h2 className="t-heading">Gene–disease evidence</h2>
        {sources.loading && isValidGeneSymbol(gene) ? (
          <span className="code-chip words neutral" aria-live="polite">Looking up gene sources…</span>
        ) : null}
      </div>

      <AreaStatus area="evidence" status={entry.evidenceStatus} />

      <GeneSourceTabs tabs={tabLabels(entry)} selected={sources.tab} onSelect={sources.setTab} />

      <div id="gene-evidence-tabpanel" role="tabpanel" aria-labelledby={geneTabDomId(sources.tab)}>
        <GeneTabPanel entry={entry} />
      </div>

      {sources.tab === 'cspec' ? <GeneRulesNote gene={gene} /> : null}
    </div>
  );
}
