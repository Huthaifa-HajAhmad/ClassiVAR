import type { ClinVarFilters } from '../../hooks/useClinVarSelection';
import { MAX_RECORDS } from '../../lib/caseHelpers';
import type {
  ClinVarClassFilter,
  ClinVarConditionFilter,
  ClinVarStatusFilter,
} from '../../lib/clinvarFilters';

interface ClinVarFilterBarProps {
  search: string;
  classFilter: ClinVarClassFilter;
  conditionFilter: ClinVarConditionFilter;
  statusFilter: ClinVarStatusFilter;
  importableCount: number;
  selectedCount: number;
  room: number;
  onFiltersChange: (patch: Partial<ClinVarFilters>) => void;
  onSelectAllImportable: () => void;
  onClearSelection: () => void;
  onImportSelected: () => void;
}

export function ClinVarFilterBar({
  search,
  classFilter,
  conditionFilter,
  statusFilter,
  importableCount,
  selectedCount,
  room,
  onFiltersChange,
  onSelectAllImportable,
  onClearSelection,
  onImportSelected,
}: ClinVarFilterBarProps) {
  return (
    <>
      <div className="row">
        <input
          id="clinvar-filter-search"
          className="input grow"
          type="text"
          value={search}
          onChange={(e) => onFiltersChange({ search: e.target.value })}
          placeholder="Filter by lab, condition, accession, code…"
          aria-label="Filter ClinVar submissions"
        />
        <select
          id="clinvar-filter-class"
          className="select compact"
          value={classFilter}
          onChange={(e) => onFiltersChange({ classFilter: e.target.value as ClinVarClassFilter })}
          aria-label="Filter by ClinVar classification"
        >
          <option value="all">All classes</option>
          <option value="classified">Classified (5-tier)</option>
          <option value="pathogenic">P / LP</option>
          <option value="vus">VUS</option>
          <option value="benign">B / LB</option>
          <option value="unclassified">Unclassified</option>
        </select>
        <select
          id="clinvar-filter-condition"
          className="select compact"
          value={conditionFilter}
          onChange={(e) => onFiltersChange({ conditionFilter: e.target.value as ClinVarConditionFilter })}
          aria-label="Filter by condition match"
        >
          <option value="all">All conditions</option>
          <option value="same">Same condition</option>
          <option value="different">Different condition</option>
          <option value="unknown">Condition unconfirmed</option>
        </select>
        <select
          id="clinvar-filter-status"
          className="select compact"
          value={statusFilter}
          onChange={(e) => onFiltersChange({ statusFilter: e.target.value as ClinVarStatusFilter })}
          aria-label="Filter by import status"
        >
          <option value="all">All statuses</option>
          <option value="importable">Importable</option>
          <option value="already_imported">Already imported</option>
          <option value="unclassified">Unclassified</option>
        </select>
      </div>

      <div className="row between">
        <div className="row">
          <button
            id="btn-clinvar-select-all"
            type="button"
            className="btn quiet sm"
            disabled={importableCount === 0}
            onClick={onSelectAllImportable}
          >
            Select importable ({importableCount})
          </button>
          <button
            id="btn-clinvar-clear-sel"
            type="button"
            className="btn quiet sm"
            disabled={selectedCount === 0}
            onClick={onClearSelection}
          >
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

      {selectedCount > room && room > 0 ? (
        <div className="notice warning" role="note">
          Selected {selectedCount} submissions, but only {room} slot{room === 1 ? '' : 's'} remain
          (limit {MAX_RECORDS}). The most recently evaluated submissions will be kept.
        </div>
      ) : null}

      {room === 0 ? (
        <div className="notice warning" role="note">
          This case already holds the maximum of {MAX_RECORDS} lab reports. Remove an earlier report
          before importing more ClinVar submissions.
        </div>
      ) : null}
    </>
  );
}
