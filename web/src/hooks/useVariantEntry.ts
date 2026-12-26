import { useEffect, useRef } from 'react';
import type { RecognizedNotation } from '../engine';
import {
  applyRegistryIdentity,
  clearCheckedIdentity,
  clearVariantDependentState,
  hasVariantEvidenceConflict,
  identityDisplayName,
  needsIdentityClearConfirm,
  summarizeVariantEvidence,
  type VariantEvidenceSummary,
} from '../lib/caseHelpers';
import { recognizeVariantNotation } from '../lib/intake';
import { prefetchForIdentity } from '../lib/prefetch';
import type { RecentVariant } from '../lib/recentInputs';
import type { CaseFile, GenomeBuild, LookupItem, VariantIdentity } from '../lib/types';
import type { FoundResponse } from './useLookupRun';
import { useRecentInputs } from './useRecentInputs';
import { useVariantDraft, type PendingSwitch } from './useVariantDraft';

/** Saves the case. A returned text says why the case was refused. */
type SaveCase = (next: CaseFile) => string | null | void;

interface VariantPage {
  caseFile: CaseFile;
  onChange: SaveCase;
  draft: ReturnType<typeof useVariantDraft>;
  recent: ReturnType<typeof useRecentInputs>;
  evidence: VariantEvidenceSummary;
  notation: RecognizedNotation;
}

/** The newest case and question, for an answer that arrives after the page changed. */
function useNewest({ caseFile, draft }: Pick<VariantPage, 'caseFile' | 'draft'>) {
  const query = draft.text.trim();
  const { build } = draft;
  const question = useRef({ query, build });
  question.current = { query, build };
  const file = useRef(caseFile);
  file.current = caseFile;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return {
    file,
    question,
    mounted,
    /** True while the text and the build are still those of the lookup that was started. */
    isSameQuestion: () => question.current.query === query && question.current.build === build,
  };
}

type Newest = ReturnType<typeof useNewest>;

/** Typing, the build and the gene: edits that need no question to the curator. */
function entryActions({ caseFile, onChange, draft, evidence }: VariantPage, requestClearIdentity: () => void) {
  function changeText(value: string) {
    draft.setText(value);
    draft.setFeedback(null);
    draft.setRetrieved(null);
    if (evidence.hasAny) return;
    const next = { ...caseFile, variant: value, identity: null };
    draft.markOwnChange(next);
    onChange(next);
  }

  function toggleBuild(option: GenomeBuild) {
    if (caseFile.identity && needsIdentityClearConfirm(caseFile)) {
      requestClearIdentity();
      return;
    }
    draft.setBuild((prev) => (prev === option ? undefined : option));
    draft.setFeedback(null);
    draft.setRetrieved(null);
    if (caseFile.identity && !evidence.hasAny) onChange({ ...caseFile, identity: null });
  }

  function applyGene(gene: string) {
    const clean = gene.trim().toUpperCase();
    if (!clean) return;
    const gene_decision = caseFile.gene.trim().toUpperCase() === clean ? caseFile.gene_decision : 'not_decided';
    if (!onChange({ ...caseFile, gene: clean, gene_decision })) draft.setFeedback(`Gene symbol set to ${clean}.`);
  }

  return { changeText, toggleBuild, applyGene };
}

/** Puts an identity from the Allele Registry in the case, after a question when evidence would be lost. */
function identityActions({ onChange, draft, recent, notation }: VariantPage, newest: Newest) {
  function commitIdentity(identity: VariantIdentity, label: string, clearDependent: boolean) {
    const name = identityDisplayName(identity);
    const next = clearDependent
      ? clearVariantDependentState(newest.file.current, { variant: name ?? newest.question.current.query, identity })
      : applyRegistryIdentity(newest.file.current, identity);
    if (onChange(next)) return;
    newest.file.current = next;
    draft.markOwnChange(next);
    draft.setText(next.variant);
    draft.setRetrieved(null);
    recent.rememberVariant({ value: next.variant, build: notation.effectiveBuild, gene: identity.gene ?? undefined });
    void prefetchForIdentity(identity);
    const display = name ?? label;
    draft.setFeedback(clearDependent ? `Switched to ${display} and cleared prior variant evidence.` : `Variant identity confirmed: ${display}.`);
  }

  function requestIdentity(identity: VariantIdentity, label: string) {
    if (hasVariantEvidenceConflict(newest.file.current, newest.question.current.query, identity)) {
      draft.setPending({ kind: 'switch', variant: identityDisplayName(identity) ?? draft.text, identity, label });
      return;
    }
    commitIdentity(identity, label, false);
  }

  function lookupSucceeded({ source, fetched_on, data }: FoundResponse) {
    if (!newest.mounted.current || !newest.isSameQuestion()) return;
    draft.setRetrieved({ source, fetchedOn: fetched_on, items: data });
    const only = data.length === 1 ? data[0] : null;
    if (only?.identity && !hasVariantEvidenceConflict(newest.file.current, newest.question.current.query || draft.text, only.identity)) {
      commitIdentity(only.identity, only.title, false);
    }
  }

  function applyLookupItem(item: LookupItem) {
    if (newest.isSameQuestion() && item.identity) requestIdentity(item.identity, item.title);
  }

  return { commitIdentity, requestIdentity, lookupSucceeded, applyLookupItem };
}

type CommitIdentity = ReturnType<typeof identityActions>['commitIdentity'];

/** Changes that remove something from the case, so they wait for the curator's yes. */
function switchActions({ caseFile, onChange, draft, recent }: VariantPage, commitIdentity: CommitIdentity) {
  function clearIdentity() {
    const next = clearCheckedIdentity(caseFile);
    if (onChange(next)) return;
    draft.markOwnChange(next);
    draft.setFeedback('Cleared checked identity and removed BA1 so the BA1 exception-list check cannot be bypassed.');
  }

  function switchText({ variant, build }: PendingSwitch) {
    const next = clearVariantDependentState(caseFile, { variant, identity: null });
    if (onChange(next)) return;
    draft.markOwnChange(next);
    draft.setText(next.variant);
    if (build) draft.setBuild(build);
    draft.setRetrieved(null);
    if (variant.trim()) recent.rememberVariant({ value: variant, build });
    draft.setFeedback(`Switched variant to ${variant || '(blank)'} and cleared prior variant evidence.`);
  }

  function confirmPending() {
    const target = draft.pending;
    if (!target) return;
    draft.setPending(null);
    if (target.kind === 'clear_identity') clearIdentity();
    else if (target.identity) commitIdentity(target.identity, target.label, true);
    else switchText(target);
  }

  return { confirmPending };
}

/** Asks first when the change would remove evidence; otherwise makes it at once. */
function requestActions({ caseFile, onChange, draft }: VariantPage) {
  function requestTypedVariant() {
    draft.setPending({ kind: 'switch', variant: draft.text, identity: null, label: draft.text || 'new variant' });
  }

  function requestClearIdentity() {
    if (needsIdentityClearConfirm(caseFile)) {
      const label = caseFile.identity?.allele_id ?? caseFile.variant;
      draft.setPending({ kind: 'clear_identity', variant: caseFile.variant, identity: null, label });
      return;
    }
    onChange({ ...caseFile, identity: null });
  }

  function selectRecent({ value, build }: RecentVariant) {
    draft.setFeedback(null);
    if (hasVariantEvidenceConflict(caseFile, value, null)) {
      draft.setPending({ kind: 'switch', variant: value, identity: null, build, label: value });
      return;
    }
    const next = { ...caseFile, variant: value, identity: null };
    if (onChange(next)) return;
    draft.setText(value);
    if (build) draft.setBuild(build);
    draft.setRetrieved(null);
    draft.markOwnChange(next);
  }

  function keepCurrent() {
    draft.setText(caseFile.variant);
    draft.setRetrieved(null);
  }

  return { requestTypedVariant, requestClearIdentity, selectRecent, keepCurrent };
}

/** The variant page: the text and the build, the answer of the Allele Registry, and what a change would remove. */
export function useVariantEntry(caseFile: CaseFile, onChange: SaveCase) {
  const draft = useVariantDraft(caseFile);
  const recent = useRecentInputs();
  const newest = useNewest({ caseFile, draft });
  const page: VariantPage = {
    caseFile,
    onChange,
    draft,
    recent,
    evidence: summarizeVariantEvidence(caseFile),
    notation: recognizeVariantNotation(draft.text, draft.build),
  };
  const { commitIdentity, ...identity } = identityActions(page, newest);
  const requests = requestActions(page);
  return {
    ...page,
    /** The typed text is another variant than the one the evidence is about. */
    isOtherVariant:
      page.evidence.hasAny && draft.text.trim().toLowerCase() !== caseFile.variant.trim().toLowerCase(),
    ...entryActions(page, requests.requestClearIdentity),
    ...identity,
    ...switchActions(page, commitIdentity),
    ...requests,
  };
}
