import type { useClinVarSelection } from '../../hooks/useClinVarSelection';
import { MAX_RECORDS } from '../../lib/caseHelpers';
import type {
  ClinVarClassFilter,
  ClinVarConditionFilter,
  ClinVarStatusFilter,
} from '../../lib/clinvarFilters';

type ClinVarList = ReturnType<typeof useClinVarSelection>;

const CLASS_CHOICES: Record<ClinVarClassFilter, string> = {
  all: 'All classes',
  classified: 'Classified (5-tier)',
  pathogenic: 'P / LP',
  vus: 'VUS',
  benign: 'B / LB',
  unclassified: 'Unclassified',
};

const CONDITION_CHOICES: Record<ClinVarConditionFilter, string> = {
  all: 'All conditions',
  same: 'Same condition',
  different: 'Different condition',
  unknown: 'Condition unconfirmed',
};

const STATUS_CHOICES: Record<ClinVarStatusFilter, string> = {
  all: 'All statuses',
  importable: 'Importable',
  already_imported: 'Already imported',
  unclassified: 'Unclassified',
};

function FilterSelect<Choice extends string>({ id, label, value, choices, onChange }: {
  id: string;
  label: string;
  value: Choice;
  choices: Record<Choice, string>;
  onChange: (value: Choice) => void;
}) {
  return (
    <select id={id} className="select compact" value={value} onChange={(e) => onChange(e.target.value as Choice)} aria-label={label}>
      {Object.entries<string>(choices).map(([choice, text]) => (
        <option key={choice} value={choice}>{text}</option>
      ))}
    </select>
  );
}

function Filters({ filters, changeFilters }: Pick<ClinVarList, 'filters' | 'changeFilters'>) {
  return (
    <div className="row">
      <input
        id="clinvar-filter-search"
        className="input grow"
        type="text"
        value={filters.search}
        onChange={(e) => changeFilters({ search: e.target.value })}
        placeholder="Filter by lab, condition, accession, code…"
        aria-label="Filter ClinVar submissions"
      />
      <FilterSelect
        id="clinvar-filter-class"
        label="Filter by ClinVar classification"
        value={filters.classFilter}
        choices={CLASS_CHOICES}
        onChange={(classFilter) => changeFilters({ classFilter })}
      />
      <FilterSelect
        id="clinvar-filter-condition"
        label="Filter by condition match"
        value={filters.conditionFilter}
        choices={CONDITION_CHOICES}
        onChange={(conditionFilter) => changeFilters({ conditionFilter })}
      />
      <FilterSelect
        id="clinvar-filter-status"
        label="Filter by import status"
        value={filters.statusFilter}
        choices={STATUS_CHOICES}
        onChange={(statusFilter) => changeFilters({ statusFilter })}
      />
    </div>
  );
}

/** Says when not every selected submission fits in the case. */
function RoomNotice({ selectedCount, room }: { selectedCount: number; room: number }) {
  if (room === 0) {
    return (
      <div className="notice warning" role="note">
        This case already holds the maximum of {MAX_RECORDS} lab reports. Remove an earlier report
        before importing more ClinVar submissions.
      </div>
    );
  }
  if (selectedCount <= room) return null;
  return (
    <div className="notice warning" role="note">
      Selected {selectedCount} submissions, but only {room} slot{room === 1 ? '' : 's'} remain
      (limit {MAX_RECORDS}). The most recently evaluated submissions will be kept.
    </div>
  );
}

interface ClinVarFilterBarProps {
  list: ClinVarList;
  /** How many more lab reports the case can hold. */
  room: number;
  onImportSelected: () => void;
}

export function ClinVarFilterBar({ list, room, onImportSelected }: ClinVarFilterBarProps) {
  const { importableCount, selectedCount } = list;
  return (
    <>
      <Filters filters={list.filters} changeFilters={list.changeFilters} />
      <div className="row between">
        <div className="row">
          <button id="btn-clinvar-select-all" type="button" className="btn quiet sm" disabled={importableCount === 0} onClick={list.selectImportable}>
            Select importable ({importableCount})
          </button>
          <button id="btn-clinvar-clear-sel" type="button" className="btn quiet sm" disabled={selectedCount === 0} onClick={list.clear}>
            Clear selection
          </button>
        </div>
        <button
          id="btn-import-clinvar-selected"
          type="button"
          className="btn secondary sm"
          disabled={selectedCount === 0 || room === 0}
          onClick={onImportSelected}
        >
          Import selected ({selectedCount})
        </button>
      </div>
      <RoomNotice selectedCount={selectedCount} room={room} />
    </>
  );
}
