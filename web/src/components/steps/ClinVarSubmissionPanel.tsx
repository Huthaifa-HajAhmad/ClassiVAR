import { useEffect, useMemo, useState } from 'react';
import {
  formatLookupAge,
  getCachedLookup,
  performLookup,
  subscribeLookupCache,
} from '../../lib/api';
import { MAX_RECORDS, validateLookupQuery } from '../../lib/caseHelpers';
import {
  type ClinVarClassFilter,
  type ClinVarConditionFilter,
  type ClinVarImportPlan,
  type ClinVarStatusFilter,
  existingClinVarAccessions,
  filterClinVarSubmissions,
  planClinVarImport,
} from '../../lib/clinvarImport';
import type {
  CachedLookupEntry,
  CaseFile,
  ClinVarSubmissionItem,
  LookupItem,
  LookupResponse,
} from '../../lib/types';
import { IconRefresh, IconSearch } from '../Icons';
import { RuleStatusPill } from '../RuleStatusPill';
import { ClinVarFilterBar } from './ClinVarFilterBar';
import { ClinVarPlainItemList, ClinVarSubmissionRow } from './ClinVarSubmissionRow';

interface ClinVarSubmissionPanelProps {
  caseFile: CaseFile;
  clinvarId: string;
  ruleStatus: string;
  onImportPlan: (plan: ClinVarImportPlan) => boolean | void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => void;
}

export function ClinVarSubmissionPanel(props: ClinVarSubmissionPanelProps) {
  return <ClinVarSubmissionPanelInner key={props.clinvarId.trim()} {...props} />;
}

function ClinVarSubmissionPanelInner({
  caseFile,
  clinvarId,
  ruleStatus,
  onImportPlan,
  onKeepLookup,
}: ClinVarSubmissionPanelProps) {
  const [cachedEntry, setCachedEntry] = useState<CachedLookupEntry | null>(() =>
    getCachedLookup('clinvar', clinvarId),
  );
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<Extract<LookupResponse, { ok: false }> | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [filters, setFilters] = useState<{
    search: string; classFilter: ClinVarClassFilter; conditionFilter: ClinVarConditionFilter; statusFilter: ClinVarStatusFilter;
  }>({ search: '', classFilter: 'all', conditionFilter: 'all', statusFilter: 'all' });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const sync = () => {
      const entry = getCachedLookup('clinvar', clinvarId);
      setCachedEntry(entry);
      if (entry) setFailure(null);
    };
    sync();
    return subscribeLookupCache(sync);
  }, [clinvarId]);

  const existingAccessions = useMemo(() => existingClinVarAccessions(caseFile.records), [caseFile.records]);
  const room = Math.max(0, MAX_RECORDS - caseFile.records.length);
  const okResponse = cachedEntry?.response ?? null;
  const structuredItems = useMemo(
    () => (okResponse?.data ?? []).filter((i): i is LookupItem & { submission: ClinVarSubmissionItem } => Boolean(i.submission)),
    [okResponse],
  );
  const submissions = useMemo(() => structuredItems.map((i) => i.submission), [structuredItems]);
  const itemByAccession = useMemo(
    () => new Map(structuredItems.map((item) => [item.submission.accession, item])),
    [structuredItems],
  );

  const filtered = useMemo(
    () =>
      filterClinVarSubmissions(submissions, {
        ...filters,
        caseCondition: caseFile.condition,
        existingAccessions,
      }),
    [submissions, filters, caseFile.condition, existingAccessions],
  );

  const importableFiltered = useMemo(
    () => filtered.filter((s) => s.class !== null && !existingAccessions.has(s.accession)),
    [filtered, existingAccessions],
  );

  const selectedImportableCount = useMemo(
    () =>
      submissions.filter(
        (s) => s.class !== null && !existingAccessions.has(s.accession) && selected.has(s.accession),
      ).length,
    [submissions, existingAccessions, selected],
  );

  async function runLookup(bypassCache = false) {
    const error = validateLookupQuery('clinvar', clinvarId);
    if (error) {
      setValidationError(error);
      setFailure(null);
      return;
    }
    setValidationError(null);
    setLoading(true);
    try {
      const result = await performLookup('clinvar', clinvarId, undefined, undefined, { bypassCache });
      if (result.ok) {
        setFailure(null);
        setCachedEntry(getCachedLookup('clinvar', clinvarId));
      } else {
        setFailure(result);
      }
    } finally {
      setLoading(false);
    }
  }

  function toggleSet(setter: React.Dispatch<React.SetStateAction<Set<string>>>, accession: string) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(accession)) next.delete(accession);
      else next.add(accession);
      return next;
    });
  }

  function handleImportSelected() {
    if (selectedImportableCount === 0) return;
    const plan = planClinVarImport(submissions, {
      existingRecords: caseFile.records,
      selectedAccessions: selected,
    });
    if (onImportPlan(plan) === false) return;
    setSelected((prev) => {
      const next = new Set(prev);
      for (const acc of plan.importedAccessions) next.delete(acc);
      return next;
    });
  }

  const unclassifiedTotal = submissions.filter((s) => s.class === null).length;
  const importedTotal = submissions.filter((s) => existingAccessions.has(s.accession)).length;

  return (
    <div className="cv-card" id="lookup-card-clinvar">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <span className="t-label">ClinVar submissions</span>
        {okResponse && !failure ? (
          <button
            id="btn-refresh-clinvar"
            type="button"
            className="btn secondary sm"
            disabled={loading}
            onClick={() => runLookup(true)}
          >
            <IconRefresh size={14} />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : (
          <button
            id="btn-lookup-clinvar"
            type="button"
            className="btn secondary sm"
            disabled={loading}
            onClick={() => runLookup(false)}
          >
            <IconSearch size={14} />
            {loading ? 'Looking up…' : 'Check ClinVar'}
          </button>
        )}
      </div>

      {validationError ? (
        <div className="notice warning" role="alert">
          <span>{validationError}</span>
        </div>
      ) : null}

      {failure ? (
        <div className="notice warning" role="alert">
          <strong>Lookup failed — results could not be retrieved.</strong>
          <span>{failure.message}</span>
          <div className="row">
            <button
              id="btn-retry-clinvar"
              type="button"
              className="btn secondary sm"
              disabled={loading}
              onClick={() => runLookup(true)}
            >
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {okResponse && !failure ? (
        <div className="cv-sunken" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
              <RuleStatusPill status={ruleStatus} />
              <span className="t-caption">
                Source: {okResponse.source} · Retrieved {okResponse.fetched_on}
                {cachedEntry ? ` · ${formatLookupAge(cachedEntry.retrievedAtMs)}` : ''}
              </span>
            </div>
            <span className="t-caption">
              {okResponse.data.length} submission{okResponse.data.length === 1 ? '' : 's'}
              {unclassifiedTotal > 0 ? ` · ${unclassifiedTotal} unclassified` : ''}
              {importedTotal > 0 ? ` · ${importedTotal} already in case` : ''}
              {` · Room for ${room} more`}
            </span>
          </div>

          {okResponse.data.length === 0 ? (
            <p className="t-body" style={{ color: 'var(--muted-foreground)' }}>
              ClinVar returned no submissions for this variation ID.
            </p>
          ) : structuredItems.length === 0 ? (
            <ClinVarPlainItemList
              items={okResponse.data}
              source={okResponse.source}
              fetchedOn={okResponse.fetched_on}
              onKeepLookup={onKeepLookup}
            />
          ) : (
            <>
              <ClinVarFilterBar
                {...filters}
                importableCount={importableFiltered.length}
                selectedCount={selectedImportableCount}
                room={room}
                onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
                onClassFilterChange={(classFilter) => setFilters((f) => ({ ...f, classFilter }))}
                onConditionFilterChange={(conditionFilter) => setFilters((f) => ({ ...f, conditionFilter }))}
                onStatusFilterChange={(statusFilter) => setFilters((f) => ({ ...f, statusFilter }))}
                onSelectAllImportable={() =>
                  setSelected(new Set(importableFiltered.map((s) => s.accession)))
                }
                onClearSelection={() => setSelected(new Set())}
                onImportSelected={handleImportSelected}
              />
              {filtered.length === 0 ? (
                <p className="t-caption">No ClinVar submissions match the current filters.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filtered.map((sub) => (
                    <ClinVarSubmissionRow
                      key={sub.accession}
                      ruleStatus={ruleStatus}
                      submission={sub}
                      lookupItem={itemByAccession.get(sub.accession)}
                      caseCondition={caseFile.condition}
                      alreadyImported={existingAccessions.has(sub.accession)}
                      checked={selected.has(sub.accession)}
                      expanded={expanded.has(sub.accession)}
                      source={okResponse.source}
                      fetchedOn={okResponse.fetched_on}
                      onToggleSelect={(acc) => toggleSet(setSelected, acc)}
                      onToggleExpand={(acc) => toggleSet(setExpanded, acc)}
                      onKeepLookup={onKeepLookup}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
