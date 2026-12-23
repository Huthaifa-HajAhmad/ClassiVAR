import { useEffect, useRef, useState } from 'react';
import {
  applyRegistryIdentity,
  clearCheckedIdentity,
  clearVariantDependentState,
  describeVariantEvidence,
  hasVariantEvidenceConflict,
  identityDisplayName,
  MAX_VARIANT_CHARS,
  needsIdentityClearConfirm,
  summarizeVariantEvidence,
} from '../../lib/caseHelpers';
import { recognizeVariantNotation } from '../../lib/intake';
import { prefetchForIdentity } from '../../lib/prefetch';
import {
  clearRecentInputs,
  isRecentInputsEnabled,
  readRecentInputs,
  recordRecentVariant,
  setRecentInputsEnabled,
  type RecentInputsStore,
  type RecentVariant,
} from '../../lib/recentInputs';
import type { Assessment, CaseFile, GenomeBuild, LookupItem, LookupResponse, VariantIdentity } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { IconChevronRight } from '../Icons';
import { LookupCard } from '../LookupCard';
import { PageFrame } from '../PageFrame';
import { RecentInputsControl } from './RecentInputsControl';
import { VariantCandidatesPanel } from './VariantCandidatesPanel';
import { VariantIdentityCard } from './VariantIdentityCard';
import { VariantNotationSummary } from './VariantNotationSummary';
import { VariantSwitchBanner } from './VariantSwitchBanner';

interface VariantStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => string | null | void;
  onGoTo: (step: 'condition' | 'result') => void;
}

interface PendingSwitch {
  kind: 'switch' | 'clear_identity';
  variant: string;
  identity: VariantIdentity | null;
  build?: GenomeBuild;
  label: string;
}

interface RetrievedSet {
  source: string;
  fetchedOn: string;
  items: LookupItem[];
}

export function VariantStep({ caseFile, assessment, onChange, onGoTo }: VariantStepProps) {
  const [variantDraft, setVariantDraft] = useState(caseFile.variant);
  const [build, setBuild] = useState<GenomeBuild | undefined>(undefined);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [retrieved, setRetrieved] = useState<RetrievedSet | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);
  const [recentEnabled, setRecentEnabled] = useState<boolean>(isRecentInputsEnabled);
  const [recents, setRecents] = useState<RecentInputsStore>(readRecentInputs);
  const lastSyncedRef = useRef({ variant: caseFile.variant, allele: caseFile.identity?.allele_id ?? null });
  useEffect(() => {
    const allele = caseFile.identity?.allele_id ?? null;
    if (caseFile.variant === lastSyncedRef.current.variant && allele === lastSyncedRef.current.allele) return;
    lastSyncedRef.current = { variant: caseFile.variant, allele };
    setVariantDraft(caseFile.variant); setRetrieved(null); setPendingSwitch(null);
  }, [caseFile.variant, caseFile.identity?.allele_id]);
  const activeQueryRef = useRef({ query: variantDraft.trim(), build });
  activeQueryRef.current = { query: variantDraft.trim(), build };
  const latestCaseRef = useRef(caseFile);
  latestCaseRef.current = caseFile;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const identity = caseFile.identity;
  const evidence = summarizeVariantEvidence(caseFile);
  const hasDraftSwitch = evidence.hasAny && variantDraft.trim().toLowerCase() !== caseFile.variant.trim().toLowerCase();
  const notation = recognizeVariantNotation(variantDraft, build);
  const effectiveBuildSelected = (option: GenomeBuild) => build === option || (!build && notation.embeddedBuild === option);

  function commitIdentity(nextIdentity: VariantIdentity, label: string, clearDependent: boolean) {
    const current = latestCaseRef.current;
    const next = clearDependent
      ? clearVariantDependentState(current, { variant: identityDisplayName(nextIdentity) ?? activeQueryRef.current.query, identity: nextIdentity })
      : applyRegistryIdentity(current, nextIdentity);
    if (onChange(next)) return;
    latestCaseRef.current = next;
    lastSyncedRef.current = { variant: next.variant, allele: next.identity?.allele_id ?? null };
    setVariantDraft(next.variant);
    setRetrieved(null);
    if (recentEnabled) {
      setRecents(recordRecentVariant({ value: next.variant, build: notation.effectiveBuild, gene: nextIdentity.gene ?? undefined }));
    }
    void prefetchForIdentity(nextIdentity);
    const display = identityDisplayName(nextIdentity) ?? label;
    setFeedback(clearDependent ? `Switched to ${display} and cleared prior variant evidence.` : `Variant identity confirmed: ${display}.`);
  }

  function requestUseIdentity(nextIdentity: VariantIdentity, label: string) {
    if (hasVariantEvidenceConflict(latestCaseRef.current, activeQueryRef.current.query, nextIdentity)) {
      setPendingSwitch({ kind: 'switch', variant: identityDisplayName(nextIdentity) ?? variantDraft, identity: nextIdentity, label });
      return;
    }
    commitIdentity(nextIdentity, label, false);
  }

  function handleRegistrySuccess(res: Extract<LookupResponse, { ok: true }>) {
    if (!mountedRef.current || !isCurrentLookup()) return;
    setRetrieved({ source: res.source, fetchedOn: res.fetched_on, items: res.data });
    const only = res.data.length === 1 ? res.data[0] : null;
    if (only?.identity && !hasVariantEvidenceConflict(latestCaseRef.current, activeQueryRef.current.query || variantDraft, only.identity)) {
      commitIdentity(only.identity, only.title, false);
    }
  }

  function handleVariantInputChange(nextValue: string) {
    setVariantDraft(nextValue);
    setFeedback(null);
    setRetrieved(null);
    if (!evidence.hasAny) {
      lastSyncedRef.current = { variant: nextValue, allele: null };
      onChange({ ...caseFile, variant: nextValue, identity: null });
    }
  }

  function handleConfirmSwitch() {
    if (!pendingSwitch) return;
    const target = pendingSwitch;
    setPendingSwitch(null);
    if (target.kind === 'clear_identity') {
      const next = clearCheckedIdentity(caseFile);
      if (onChange(next)) return;
      lastSyncedRef.current = { variant: next.variant, allele: null };
      setFeedback('Cleared checked identity and removed BA1 so the BA1 exception-list check cannot be bypassed.');
      return;
    }
    if (target.identity) {
      commitIdentity(target.identity, target.label, true);
      return;
    }
    const next = clearVariantDependentState(caseFile, { variant: target.variant, identity: null });
    if (onChange(next)) return;
    lastSyncedRef.current = { variant: next.variant, allele: null };
    setVariantDraft(next.variant);
    if (target.build) setBuild(target.build);
    setRetrieved(null);
    if (recentEnabled && target.variant.trim()) {
      setRecents(recordRecentVariant({ value: target.variant, build: target.build }));
    }
    setFeedback(`Switched variant to ${target.variant || '(blank)'} and cleared prior variant evidence.`);
  }

  function handleSelectRecent(item: RecentVariant) {
    setFeedback(null);
    if (hasVariantEvidenceConflict(caseFile, item.value, null)) {
      setPendingSwitch({ kind: 'switch', variant: item.value, identity: null, build: item.build, label: item.value });
      return;
    }
    if (onChange({ ...caseFile, variant: item.value, identity: null })) return;
    setVariantDraft(item.value);
    if (item.build) setBuild(item.build);
    setRetrieved(null);
    lastSyncedRef.current = { variant: item.value, allele: null };
  }

  function handleApplySuggestedGene(gene: string) {
    const clean = gene.trim().toUpperCase();
    if (!clean) return;
    const gene_decision = caseFile.gene.trim().toUpperCase() === clean ? caseFile.gene_decision : 'not_decided';
    if (!onChange({ ...caseFile, gene: clean, gene_decision })) setFeedback(`Gene symbol set to ${clean}.`);
  }

  function requestClearIdentity() {
    if (needsIdentityClearConfirm(caseFile)) {
      setPendingSwitch({ kind: 'clear_identity', variant: caseFile.variant, identity: null, label: caseFile.identity?.allele_id ?? caseFile.variant });
      return;
    }
    onChange({ ...caseFile, identity: null });
  }

  function handleBuildToggle(option: GenomeBuild) {
    if (identity && needsIdentityClearConfirm(caseFile)) {
      requestClearIdentity();
      return;
    }
    setBuild((prev) => (prev === option ? undefined : option));
    setFeedback(null);
    setRetrieved(null);
    if (identity && !evidence.hasAny) onChange({ ...caseFile, identity: null });
  }

  const capturedQuery = variantDraft.trim();
  const capturedBuild = build;
  const isCurrentLookup = () =>
    activeQueryRef.current.query === capturedQuery && activeQueryRef.current.build === capturedBuild;
  const hideRegistryList =
    Boolean(retrieved && retrieved.items.length > 1) ||
    Boolean(identity && !hasDraftSwitch && (!retrieved || retrieved.items.length <= 1));

  return (
    <PageFrame
      step="variant"
      assessment={assessment}
      onGoTo={(s) => onGoTo(s === 'result' ? 'result' : 'condition')}
      footerRight={
        <button id="btn-next-condition" type="button" className="btn primary" onClick={() => onGoTo('condition')}>
          Continue to Condition &amp; gene
          <IconChevronRight size={15} />
        </button>
      }
    >
      <div className="section">
        <div className="field">
          <label htmlFor="variant-input" className="t-label">Coordinate or ID</label>
          <input id="variant-input" className="input" type="text" value={variantDraft} onChange={(e) => handleVariantInputChange(e.target.value)} placeholder="e.g. 19-38500636-C-T or NM_000540.3(RYR1):c.7354C>T" aria-label="Variant coordinate, HGVS notation, or identifier" maxLength={MAX_VARIANT_CHARS} />
        </div>

        <VariantNotationSummary notation={notation} currentGene={caseFile.gene} onApplyGene={handleApplySuggestedGene} />

        {hasDraftSwitch ? (
          <VariantSwitchBanner
            evidence={evidence}
            onRequestSwitch={() =>
              setPendingSwitch({ kind: 'switch', variant: variantDraft, identity: null, label: variantDraft || 'new variant' })
            }
            onKeepCurrent={() => {
              setVariantDraft(caseFile.variant);
              setRetrieved(null);
            }}
          />
        ) : null}

        <div className="field">
          <span className="t-label">Genome build</span>
          <div className="seg" role="group" aria-label="Genome build">
            {(['GRCh38', 'GRCh37'] as const).map((option) => (
              <button key={option} id={`btn-build-${option}`} type="button" aria-pressed={effectiveBuildSelected(option)} onClick={() => handleBuildToggle(option)}>
                {option}
              </button>
            ))}
          </div>
        </div>

        <LookupCard id="registry" endpoint="registry" query={variantDraft} build={build} buttonLabel="Check Allele Registry" emptyText="The ClinGen Allele Registry returned no matching allele for this notation and build." actionLabel="Use this identity" hideResultsList={hideRegistryList} onSuccess={handleRegistrySuccess} onAction={(item) => { if (isCurrentLookup() && item.identity) requestUseIdentity(item.identity, item.title); }} />
      </div>

      {feedback ? <div className="notice confirm" role="status">{feedback}</div> : null}

      {retrieved ? (
        <VariantCandidatesPanel source={retrieved.source} fetchedOn={retrieved.fetchedOn} items={retrieved.items} onConfirm={(id, label) => requestUseIdentity(id, label)} />
      ) : null}

      {identity ? (
        <VariantIdentityCard identity={identity} currentGene={caseFile.gene} onUseGene={handleApplySuggestedGene} onClear={requestClearIdentity} />
      ) : null}

      <RecentInputsControl
        idPrefix="variants"
        enabled={recentEnabled}
        hasItems={recents.variants.length > 0}
        onToggle={(next) => { setRecentEnabled(next); setRecents(setRecentInputsEnabled(next)); }}
        onClear={() => setRecents(clearRecentInputs())}
        variants={recents.variants}
        onSelectVariant={handleSelectRecent}
      />

      <ConfirmDialog
        open={pendingSwitch !== null}
        title={pendingSwitch?.kind === 'clear_identity' ? 'Clear checked identity and remove BA1?' : 'Switch variant and clear prior evidence?'}
        body={
          pendingSwitch?.kind === 'clear_identity'
            ? 'BA1 is applied to this checked variant. Clearing the identity also removes BA1 so the BA1 exception-list safeguard is never bypassed.'
            : pendingSwitch ? `Switching to ${pendingSwitch.label} will clear ${describeVariantEvidence(evidence)} so evidence from the previous variant is never carried over.` : ''
        }
        confirmLabel={pendingSwitch?.kind === 'clear_identity' ? 'Clear identity and remove BA1' : 'Clear evidence and switch'}
        onConfirm={handleConfirmSwitch}
        onCancel={() => setPendingSwitch(null)}
      />
    </PageFrame>
  );
}
