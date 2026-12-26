import type { GuidedEntry } from '../../lib/guidedGroups';
import type { Observation } from '../../lib/types';
import { IconCheck } from '../Icons';

export function GroupTabs({
  grouped,
  safeIndex,
  isDone,
  onSelectGroup,
}: {
  grouped: GuidedEntry[];
  safeIndex: number;
  isDone: (code: string) => boolean;
  onSelectGroup: (index: number) => void;
}) {
  return (
    <div className="substeps" role="tablist" aria-label="Evidence categories">
      {grouped.map((entry, idx) => {
        const active = idx === safeIndex;
        const allDone = entry.items.every((c) => isDone(c.code));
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
  );
}

export function KeptObservations({ observations }: { observations: Observation[] }) {
  if (observations.length === 0) return null;
  return (
    <section className="cv-card">
      <strong className="t-label">Kept on Evidence · {observations.length}</strong>
      {observations.map((obs, idx) => (
        <span key={idx} className="t-caption">
          {obs.source}: {obs.finding} ({obs.codes.join(', ')})
        </span>
      ))}
    </section>
  );
}
