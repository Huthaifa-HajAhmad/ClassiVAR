import { useRef, useState } from 'react';
import { updateConditionWithDependencies } from '../lib/caseHelpers';
import {
  firstGeneTab,
  suggestRecentConditions,
  withOpenQuestion,
  type AreaStatusText,
  type GeneExplorerTab,
  type StatusArea,
} from '../lib/conditionPage';
import {
  geneLookupSuggestions,
  suggestConditionsFromReports,
  suggestGenesForCase,
  type ConditionSuggestion,
} from '../lib/intake';
import { prefetchForGene, readCachedGeneSuggestions } from '../lib/prefetch';
import type { CaseFile, Condition, GeneDecision, Inheritance, LookupEndpoint, LookupItem } from '../lib/types';
import type { FoundResponse } from './useLookupRun';
import { completeMondoId, useMondoDraft } from './useMondoDraft';
import { useRecentInputs } from './useRecentInputs';
import { useSourceUpdates } from './useSourceUpdates';

type ConditionPatch = { name?: string; mondo?: string; inheritance?: Inheritance };

interface ConditionPage {
  caseFile: CaseFile;
  onChange: (next: CaseFile) => void;
  mondo: ReturnType<typeof useMondoDraft>;
  recent: ReturnType<typeof useRecentInputs>;
  say: (area: StatusArea, text: string) => void;
}

function buildCondition(name: string, mondo: string, inheritance: Inheritance): Condition {
  return { name, ...(mondo ? { mondo } : {}), inheritance };
}

function conditionActions({ caseFile, onChange, mondo, recent, say }: ConditionPage) {
  const { name: currentName = '', inheritance: currentInheritance = 'unknown' } = caseFile.condition ?? {};

  function editCondition(patch: ConditionPatch) {
    const name = patch.name ?? currentName;
    // A new name is another condition, so the id of the old one goes.
    const mondoText = patch.name === undefined ? patch.mondo ?? mondo.text : '';
    const mondoId = completeMondoId(mondoText);
    const inheritance = patch.inheritance ?? currentInheritance;
    mondo.show(mondoText, mondoId);
    const isEmpty = !name.trim() && !mondoId && inheritance === 'unknown';
    const next = updateConditionWithDependencies(caseFile, isEmpty ? null : buildCondition(name, mondoId, inheritance));
    onChange(next);
    if (caseFile.gene_decision !== 'not_decided' && next.gene_decision === 'not_decided') {
      say('condition', 'Gene–condition validity decision was reset to Not decided because the condition changed.');
    }
  }

  /** Takes over what the curator chose in the gene evidence section, so the note is shown there. */
  function chooseCondition(condition: Condition, note: string) {
    onChange(updateConditionWithDependencies(caseFile, condition));
    recent.rememberCondition({ ...condition, mondo: condition.mondo ?? undefined });
    say('evidence', note);
  }

  function applyCondition({ name, mondo: suggestedId, inheritance, source }: ConditionSuggestion) {
    // A stored recent condition can hold null here.
    const mondoId = suggestedId ?? '';
    mondo.show(mondoId, mondoId);
    chooseCondition(
      buildCondition(name, mondoId, inheritance !== 'unknown' ? inheritance : currentInheritance),
      `Condition set to ${name} from ${source}.`,
    );
  }

  function applyInheritance(inheritance: Inheritance, source: string) {
    chooseCondition(
      buildCondition(currentName, completeMondoId(mondo.text), inheritance),
      `Inheritance set from ${source} (condition name and MONDO preserved).`,
    );
  }

  return { editCondition, applyCondition, applyInheritance };
}

function geneActions({ caseFile, onChange, recent, say }: ConditionPage) {
  const clean = (raw: string) => raw.trim().toUpperCase();

  function changeGene(raw: string): boolean {
    const gene = clean(raw);
    const changed = gene !== clean(caseFile.gene);
    onChange({ ...caseFile, gene, gene_decision: changed ? 'not_decided' : caseFile.gene_decision });
    return changed;
  }

  return {
    typeGene: (raw: string) => {
      if (changeGene(raw) && caseFile.gene_decision !== 'not_decided') {
        say('gene', 'Gene–condition validity decision was reset to Not decided because the gene changed.');
      }
    },
    applyGene: (symbol: string, source: string) => {
      changeGene(symbol);
      recent.rememberGene(clean(symbol));
      say('gene', `Gene set to ${symbol} from ${source}.`);
    },
    finishGene: (raw: string) => recent.rememberGene(clean(raw)),
    decideGeneLink: (gene_decision: GeneDecision) => onChange({ ...caseFile, gene_decision }),
  };
}

type ConditionActions = ReturnType<typeof conditionActions>;

/** The open tab of the gene evidence, and what its lookups do. An answer for another tab or gene changes nothing. */
function useGeneSources({ caseFile, recent }: ConditionPage, { applyCondition, applyInheritance }: ConditionActions) {
  const [tab, setTab] = useState<GeneExplorerTab>(() => firstGeneTab(caseFile));
  const shown = useRef({ tab, gene: '' });
  shown.current = { tab, gene: caseFile.gene.trim().toUpperCase() };
  const isShown = (endpoint: LookupEndpoint, gene: string) =>
    shown.current.tab === endpoint && shown.current.gene === gene;

  function lookupSucceeded(endpoint: LookupEndpoint, gene: string) {
    if (!isShown(endpoint, gene)) return;
    recent.rememberGene(gene);
    void prefetchForGene(gene, endpoint);
  }

  function applyLookupItem(endpoint: LookupEndpoint, gene: string, item: LookupItem, response: FoundResponse) {
    if (!isShown(endpoint, gene)) return;
    const { conditions: [condition], inheritances: [found] } = geneLookupSuggestions(endpoint, { ...response, data: [item] });
    if (condition) applyCondition(condition);
    else if (found) applyInheritance(found.inheritance, found.source);
  }

  return { tab, setTab, lookupSucceeded, applyLookupItem };
}

/** The condition page: the condition, the gene, and the suggestions from sources, reports and recent inputs. */
export function useConditionEntry(caseFile: CaseFile, onChange: (next: CaseFile) => void) {
  useSourceUpdates();
  const mondo = useMondoDraft(caseFile.condition?.mondo ?? '');
  const recent = useRecentInputs();
  const [status, setStatus] = useState<AreaStatusText | null>(null);
  const page: ConditionPage = {
    caseFile, onChange, mondo, recent,
    say: (area, text) => setStatus({ area, text }),
  };
  const actions = conditionActions(page);
  const sources = useGeneSources(page, actions);
  const cached = readCachedGeneSuggestions(caseFile.gene);
  const recents = recent.enabled ? recent.recents : null;

  return {
    ...page,
    ...actions,
    ...geneActions(page),
    sources: { ...sources, counts: cached.counts, loading: cached.loading },
    status,
    evidenceStatus: withOpenQuestion(status, caseFile.gene_decision),
    geneSuggestions: suggestGenesForCase(caseFile, recents?.genes),
    conditionSuggestions: [
      ...cached.conditions,
      ...suggestConditionsFromReports(caseFile),
      ...(recents ? suggestRecentConditions(recents) : []),
    ],
    extraInheritances: cached.inheritances,
  };
}

export type ConditionEntry = ReturnType<typeof useConditionEntry>;
