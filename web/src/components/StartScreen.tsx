import { useState } from 'react';
import { MAX_VARIANT_CHARS } from '../lib/caseHelpers';
import { STEPS } from '../lib/steps';
import { IconFolderOpen } from './Icons';
import { PrivacyNotice } from './PrivacyNotice';

interface StartScreenProps {
  onStartNew: (initialVariant: string) => void;
  onOpenFile: () => void;
}

function NewCaseCard({ onStartNew }: Pick<StartScreenProps, 'onStartNew'>) {
  const [variantInput, setVariantInput] = useState('');

  function handleStart(e: React.FormEvent) {
    e.preventDefault();
    onStartNew(variantInput.trim());
  }

  return (
    <section className="cv-panel start-card" aria-labelledby="start-new-title">
      <span className="t-label">New case</span>
      <h1 id="start-new-title" className="t-title">
        Classify a variant
      </h1>
      <p className="t-body muted">
        You choose each criterion. ClassiVAR adds the points and explains the class. Nothing is applied
        automatically.
      </p>
      <form onSubmit={handleStart} className="stack">
        <label htmlFor="start-variant-input" className="t-label">
          Variant coordinate, HGVS or id (optional)
        </label>
        <div className="row-nowrap">
          <input
            id="start-variant-input"
            className="input"
            type="text"
            value={variantInput}
            onChange={(e) => setVariantInput(e.target.value)}
            placeholder="e.g. NM_000540.3:c.7354C>T"
            aria-describedby="start-variant-help"
            maxLength={MAX_VARIANT_CHARS}
          />
          <button id="btn-start-case" type="submit" className="btn primary">
            Start
          </button>
        </div>
        <span id="start-variant-help" className="t-caption">
          Accepts HGVS (NM_…:c. or NC_…:g.), a genomic position such as 19-38500636-C-T, SPDI, a ClinVar
          variation (VCV…), an rsID or a ClinGen CA id.
        </span>
      </form>
    </section>
  );
}

export function StartScreen({ onStartNew, onOpenFile }: StartScreenProps) {
  return (
    <main id="main-content" className="start-screen">
      <NewCaseCard onStartNew={onStartNew} />

      <section className="cv-panel start-card" aria-labelledby="start-open-title">
        <span className="t-label">Local file</span>
        <h2 id="start-open-title" className="t-title">
          Open a saved case
        </h2>
        <p className="t-body muted">
          Open a <code className="t-code">.classivar.json</code> file from your computer. It is read inside
          this browser and is not uploaded.
        </p>
        <div className="row">
          <button id="btn-start-open-file" type="button" className="btn secondary" onClick={onOpenFile}>
            <IconFolderOpen />
            Open saved file
          </button>
        </div>
      </section>

      <section className="cv-panel start-journey" aria-label="Five steps of a review">
        {STEPS.map((step) => (
          <div key={step.id} className="stack-1">
            <span className="t-code muted">0{step.number}</span>
            <strong className="t-body">{step.name}</strong>
            <span className="t-caption">{step.journeyHint}</span>
          </div>
        ))}
      </section>

      <div className="span-all">
        <PrivacyNotice
          serviceLabel="Public lookups"
          summary="Your case stays in this browser. A lookup sends only the variant or gene name to public genetics databases."
        />
      </div>
    </main>
  );
}
