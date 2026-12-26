import type { PendingSwitch } from '../../hooks/useVariantDraft';
import { describeVariantEvidence, type VariantEvidenceSummary } from '../../lib/caseHelpers';
import { ConfirmDialog } from '../ConfirmDialog';

const CLEAR_IDENTITY = {
  title: 'Clear checked identity and remove BA1?',
  body: 'BA1 is applied to this checked variant. Clearing the identity also removes BA1 so the BA1 exception-list safeguard is never bypassed.',
  confirmLabel: 'Clear identity and remove BA1',
};

function dialogWords(pending: PendingSwitch | null, evidence: VariantEvidenceSummary) {
  if (pending?.kind === 'clear_identity') return CLEAR_IDENTITY;
  return {
    title: 'Switch variant and clear prior evidence?',
    body: pending
      ? `Switching to ${pending.label} will clear ${describeVariantEvidence(evidence)} so evidence from the previous variant is never carried over.`
      : '',
    confirmLabel: 'Clear evidence and switch',
  };
}

interface VariantSwitchDialogProps {
  pending: PendingSwitch | null;
  evidence: VariantEvidenceSummary;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before a change of the variant removes evidence from the case. */
export function VariantSwitchDialog({ pending, evidence, onConfirm, onCancel }: VariantSwitchDialogProps) {
  return <ConfirmDialog open={pending !== null} {...dialogWords(pending, evidence)} onConfirm={onConfirm} onCancel={onCancel} />;
}
