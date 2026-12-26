import type { RecognizedNotation } from '../../engine';

interface VariantNotationSummaryProps {
  notation: RecognizedNotation;
  currentGene: string;
  hideMessage?: boolean;
  onApplyGene: (gene: string) => void;
}

export function VariantNotationSummary({
  notation,
  currentGene,
  hideMessage = false,
  onApplyGene,
}: VariantNotationSummaryProps) {
  if (notation.status === 'empty') return null;

  return (
    <div className="cv-sunken" aria-live="polite">
      <div className="row between">
        <div className="row">
          <span className="t-label">Recognized notation</span>
          <span className="code-chip words neutral">{notation.label}</span>
          {notation.effectiveBuild ? (
            <span className="code-chip neutral">{notation.effectiveBuild}</span>
          ) : null}
        </div>
        {notation.ambiguousId ? (
          <span className="t-caption">May match multiple alleles</span>
        ) : null}
      </div>

      <NotationParts notation={notation} currentGene={currentGene} onApplyGene={onApplyGene} />

      {notation.message && !hideMessage ? (
        <span className="t-caption" role={notation.status === 'problem' ? 'alert' : undefined}>
          {notation.message}
        </span>
      ) : null}
    </div>
  );
}

function NotationParts({ notation, currentGene, onApplyGene }: Omit<VariantNotationSummaryProps, 'hideMessage'>) {
  const { transcript, protein, gene } = notation;
  if (!transcript && !protein && !gene) return null;

  return (
    <div className="identity-grid">
      {transcript ? (
        <div className="identity-cell">
          <span className="t-label">Transcript</span>
          <span className="t-code">{transcript}</span>
        </div>
      ) : null}
      {protein ? (
        <div className="identity-cell">
          <span className="t-label">Protein</span>
          <span className="t-code">{protein}</span>
        </div>
      ) : null}
      {gene ? (
        <div className="identity-cell">
          <span className="t-label">Suggested gene</span>
          <div className="row">
            <span className="t-code">{gene}</span>
            <span className="code-chip words neutral">Suggested</span>
            {currentGene.trim().toUpperCase() !== gene ? (
              <button id="btn-use-notation-gene" type="button" className="btn secondary sm" onClick={() => onApplyGene(gene)}>
                Use gene {gene}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
