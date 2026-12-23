import type { RecognizedNotation } from '../../lib/intake';

interface VariantNotationSummaryProps {
  notation: RecognizedNotation;
  currentGene: string;
  onApplyGene: (gene: string) => void;
}

export function VariantNotationSummary({
  notation,
  currentGene,
  onApplyGene,
}: VariantNotationSummaryProps) {
  if (notation.status === 'empty') return null;

  return (
    <div className="cv-sunken" aria-live="polite">
      <div className="row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
          <span className="t-label">Recognized notation</span>
          <span className="code-chip neutral">{notation.label}</span>
          {notation.effectiveBuild ? (
            <span className="code-chip neutral">{notation.effectiveBuild}</span>
          ) : null}
        </div>
        {notation.ambiguousId ? (
          <span className="t-caption">May match multiple alleles</span>
        ) : null}
      </div>

      {notation.transcript || notation.protein || notation.gene ? (
        <div className="kv">
          {notation.transcript ? (
            <>
              <span className="t-label">Transcript</span>
              <span className="t-code">{notation.transcript}</span>
            </>
          ) : null}
          {notation.protein ? (
            <>
              <span className="t-label">Protein</span>
              <span className="t-code">{notation.protein}</span>
            </>
          ) : null}
          {notation.gene ? (
            <>
              <span className="t-label">Suggested gene</span>
              <div className="row">
                <span className="t-code">{notation.gene}</span>
                <span className="code-chip neutral">Suggested</span>
                {currentGene.trim().toUpperCase() !== notation.gene ? (
                  <button
                    id="btn-use-notation-gene"
                    type="button"
                    className="btn quiet sm"
                    onClick={() => onApplyGene(notation.gene!)}
                  >
                    Use gene {notation.gene}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {notation.message ? (
        <span className="t-caption" role={notation.status === 'problem' ? 'alert' : undefined}>
          {notation.message}
        </span>
      ) : null}
    </div>
  );
}
