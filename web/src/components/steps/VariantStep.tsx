import { useVariantEntry } from '../../hooks/useVariantEntry';
import type { Assessment, CaseFile } from '../../lib/types';
import { IconChevronRight } from '../Icons';
import { PageFrame } from '../PageFrame';
import { RecentInputsControl } from './RecentInputsControl';
import { VariantCandidatesPanel } from './VariantCandidatesPanel';
import { VariantEntry } from './VariantEntry';
import { VariantIdentityCard } from './VariantIdentityCard';
import { VariantSwitchBanner } from './VariantSwitchBanner';
import { VariantSwitchDialog } from './VariantSwitchDialog';

interface VariantStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => string | null | void;
  onGoTo: (step: 'condition' | 'result') => void;
}

/** The entry card with the lookup. Its own result list is hidden while the page below shows the answer. */
function EntrySection({ entry }: { entry: ReturnType<typeof useVariantEntry> }) {
  const { caseFile, draft, evidence, isOtherVariant } = entry;
  const severalRetrieved = Boolean(draft.retrieved && draft.retrieved.items.length > 1);
  return (
    <VariantEntry
      value={draft.text}
      build={draft.build}
      notation={entry.notation}
      currentGene={caseFile.gene}
      hideResultsList={severalRetrieved || Boolean(caseFile.identity && !isOtherVariant)}
      onInput={entry.changeText}
      onToggleBuild={entry.toggleBuild}
      onApplyGene={entry.applyGene}
      onSuccess={entry.lookupSucceeded}
      onAction={entry.applyLookupItem}
      switchBanner={isOtherVariant ? (
        <VariantSwitchBanner evidence={evidence} onRequestSwitch={entry.requestTypedVariant} onKeepCurrent={entry.keepCurrent} />
      ) : null}
    />
  );
}

export function VariantStep({ caseFile, assessment, onChange, onGoTo }: VariantStepProps) {
  const entry = useVariantEntry(caseFile, onChange);
  const { draft, recent } = entry;
  const { feedback, retrieved } = draft;
  const { identity } = caseFile;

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
      <EntrySection entry={entry} />
      {feedback ? <div className="notice confirm" role="status">{feedback}</div> : null}
      {retrieved ? <VariantCandidatesPanel {...retrieved} onConfirm={entry.requestIdentity} /> : null}
      {identity ? (
        <VariantIdentityCard identity={identity} currentGene={caseFile.gene} onUseGene={entry.applyGene} onClear={entry.requestClearIdentity} />
      ) : null}
      <RecentInputsControl
        idPrefix="variants"
        enabled={recent.enabled}
        hasItems={recent.recents.variants.length > 0}
        onToggle={recent.toggle}
        onClear={recent.clear}
        variants={recent.recents.variants}
        onSelectVariant={entry.selectRecent}
      />
      <VariantSwitchDialog
        pending={draft.pending}
        evidence={entry.evidence}
        onConfirm={entry.confirmPending}
        onCancel={() => draft.setPending(null)}
      />
    </PageFrame>
  );
}
