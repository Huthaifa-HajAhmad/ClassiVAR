import type { LookupEndpoint } from '../../lib/types';

export type GeneExplorerTab = 'curations' | LookupEndpoint;

export const geneTabDomId = (tab: GeneExplorerTab) => `btn-gene-src-${tab}`;

interface GeneSourceTabsProps {
  tabs: readonly { id: GeneExplorerTab; label: string }[];
  selected: GeneExplorerTab;
  onSelect: (tab: GeneExplorerTab) => void;
}

export function GeneSourceTabs({ tabs, selected, onSelect }: GeneSourceTabsProps) {
  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
    const targets: Record<string, number> = {
      ArrowRight: (idx + 1) % tabs.length,
      ArrowLeft: (idx - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = tabs[targets[e.key] ?? -1];
    if (!next) return;
    e.preventDefault();
    onSelect(next.id);
    document.getElementById(geneTabDomId(next.id))?.focus();
  }

  return (
    <div className="seg" role="tablist" aria-label="Gene evidence database">
      {tabs.map((tab, idx) => (
        <button
          key={tab.id}
          id={geneTabDomId(tab.id)}
          type="button"
          role="tab"
          aria-selected={selected === tab.id}
          aria-controls="gene-evidence-tabpanel"
          tabIndex={selected === tab.id ? 0 : -1}
          onKeyDown={(e) => handleKeyDown(e, idx)}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
