import { describeVariantEvidence, type VariantEvidenceSummary } from '../../lib/caseHelpers';

interface VariantSwitchBannerProps {
  evidence: VariantEvidenceSummary;
  onRequestSwitch: () => void;
  onKeepCurrent: () => void;
}

export function VariantSwitchBanner({
  evidence,
  onRequestSwitch,
  onKeepCurrent,
}: VariantSwitchBannerProps) {
  return (
    <div className="notice warning" role="alert">
      <strong>
        Changing the variant cannot carry existing evidence ({describeVariantEvidence(evidence)}).
      </strong>
      <span>
        Confirm switching to clear prior variant evidence, check the new notation first, or keep
        the current variant.
      </span>
      <div className="row">
        <button
          id="btn-switch-variant-clear"
          type="button"
          className="btn secondary sm"
          onClick={onRequestSwitch}
        >
          Switch variant &amp; clear evidence…
        </button>
        <button
          id="btn-keep-current-variant"
          type="button"
          className="btn secondary sm"
          onClick={onKeepCurrent}
        >
          Keep current variant
        </button>
      </div>
    </div>
  );
}
