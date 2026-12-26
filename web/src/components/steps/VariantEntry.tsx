import { useState, type ReactNode } from 'react';
import { MAX_VARIANT_CHARS } from '../../lib/caseHelpers';
import type { RecognizedNotation } from '../../engine';
import type { GenomeBuild, LookupItem, LookupResponse } from '../../lib/types';
import { LookupCard } from '../LookupCard';
import { VariantNotationSummary } from './VariantNotationSummary';

interface VariantEntryProps {
  value: string;
  build?: GenomeBuild;
  notation: RecognizedNotation;
  currentGene: string;
  switchBanner: ReactNode;
  hideResultsList: boolean;
  onInput: (value: string) => void;
  onToggleBuild: (build: GenomeBuild) => void;
  onApplyGene: (gene: string) => void;
  onSuccess: (response: Extract<LookupResponse, { ok: true }>) => void;
  onAction: (item: LookupItem) => void;
}

export function VariantEntry(props: VariantEntryProps) {
  const { value, build, notation } = props;
  const [checked, setChecked] = useState<string | null>(null);
  const query = JSON.stringify([value, build]);
  // After Check, the lookup card says why the text cannot be used, so the summary does not say it again.
  const saidByLookup = checked === query && notation.status !== 'valid';
  const pressed = (option: GenomeBuild) => build === option || (!build && notation.embeddedBuild === option);

  return (
    <div className="section">
      <div className="field-stack">
        <label htmlFor="variant-input" className="t-label">Coordinate or ID</label>
        <input id="variant-input" className="input" type="text" value={value} onChange={(e) => props.onInput(e.target.value)} placeholder="e.g. 19-38500636-C-T or NM_000540.3(RYR1):c.7354C>T" aria-label="Variant coordinate, HGVS notation, or identifier" maxLength={MAX_VARIANT_CHARS} />
      </div>

      <VariantNotationSummary notation={notation} currentGene={props.currentGene} hideMessage={saidByLookup} onApplyGene={props.onApplyGene} />

      {props.switchBanner}

      <div className="field-stack">
        <span className="t-label">Genome build</span>
        <div className="seg" role="group" aria-label="Genome build">
          {(['GRCh38', 'GRCh37'] as const).map((option) => (
            <button key={option} id={`btn-build-${option}`} type="button" aria-pressed={pressed(option)} onClick={() => props.onToggleBuild(option)}>
              {option}
            </button>
          ))}
        </div>
      </div>

      <div onClickCapture={(e) => { if ((e.target as Element).closest('#btn-lookup-registry')) setChecked(query); }}>
        <LookupCard id="registry" endpoint="registry" query={value} build={build} buttonLabel="Check Allele Registry" emptyText="The ClinGen Allele Registry returned no matching allele for this notation and build." actionLabel="Use this identity" hideResultsList={props.hideResultsList} onSuccess={props.onSuccess} onAction={props.onAction} />
      </div>
    </div>
  );
}
