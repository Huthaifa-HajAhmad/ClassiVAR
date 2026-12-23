import { useState } from 'react';
import { STEPS } from '../lib/steps';
import type { CriteriaViewMode } from '../lib/types';
import { IconFolderOpen } from './Icons';
import { PrivacyNotice } from './PrivacyNotice';

interface StartScreenProps {
  criteriaView?: CriteriaViewMode;
  criteriaCount?: number;
  onChangeCriteriaView?: (mode: CriteriaViewMode) => void;
  onStartNew: (initialVariant: string) => void;
  onOpenFile: () => void;
}

function reviewModes(criteriaCount: number): readonly {
  id: CriteriaViewMode;
  label: string;
  summary: string;
}[] {
  return [
    {
      id: 'suggested',
      label: 'Suggested',
      summary: 'Prioritizes open questions from your confirmed variant, gene, and prefetched findings.',
    },
    {
      id: 'guided',
      label: 'Guided',
      summary: 'Walks through each evidence category step by step in rule-file order.',
    },
    {
      id: 'all',
      label: 'All criteria',
      summary: `Shows all ${criteriaCount} ACMG/AMP criteria together with instant code and text search.`,
    },
  ];
}

export function StartScreen({
  criteriaView = 'guided',
  criteriaCount = 28,
  onChangeCriteriaView,
  onStartNew,
  onOpenFile,
}: StartScreenProps) {
  const [variantInput, setVariantInput] = useState('');
  const modes = reviewModes(criteriaCount);

  function handleStart(e: React.FormEvent) {
    e.preventDefault();
    onStartNew(variantInput.trim());
  }

  return (
    <main id="main-content" className="start-screen">
      <section className="cv-panel start-card" aria-labelledby="start-new-title">
        <span className="t-label">New case</span>
        <h1 id="start-new-title" className="t-title">
          Classify a variant
        </h1>
        <p className="t-body" style={{ color: 'var(--muted-foreground)' }}>
          You choose each criterion. ClassiVAR adds the points and explains the class. Nothing is
          applied automatically.
        </p>
        <form onSubmit={handleStart} className="row-nowrap">
          <label htmlFor="start-variant-input" className="sr-only">
            Variant coordinate, HGVS, or rsID
          </label>
          <input
            id="start-variant-input"
            className="input"
            type="text"
            value={variantInput}
            onChange={(e) => setVariantInput(e.target.value)}
            placeholder="Coordinate, HGVS, or rsID (optional)"
            aria-label="Variant coordinate, HGVS, or rsID"
            maxLength={300}
          />
          <button id="btn-start-case" type="submit" className="btn primary">
            Start
          </button>
        </form>
      </section>

      <section className="cv-panel start-card" aria-labelledby="start-open-title">
        <span className="t-label">Local file</span>
        <h2 id="start-open-title" className="t-title">
          Open a saved case
        </h2>
        <p className="t-body" style={{ color: 'var(--muted-foreground)' }}>
          Open a <code className="t-code">.classivar.json</code> file from your computer. Cases
          stay local in your browser unless you run an explicit database lookup.
        </p>
        <div className="row">
          <button id="btn-start-open-file" type="button" className="btn secondary" onClick={onOpenFile}>
            <IconFolderOpen />
            Open saved file
          </button>
        </div>
      </section>

      <section className="cv-panel start-modes" aria-labelledby="start-mode-title">
        <div className="start-modes-head">
          <div>
            <span className="t-label">Step 4 review flow</span>
            <h2 id="start-mode-title" className="t-heading">
              Choose how criteria are presented
            </h2>
          </div>
          <p className="t-caption">
            All modes share one case, prefetched public sources, ClinVar import, and live scoring — switch anytime.
          </p>
        </div>
        <div className="start-mode-grid" role="group" aria-label="Criteria review mode">
          {modes.map((mode) => {
            const active = criteriaView === mode.id;
            return (
              <button
                key={mode.id}
                id={`btn-start-mode-${mode.id}`}
                type="button"
                className={`start-mode-card${active ? ' active' : ''}`}
                aria-pressed={active}
                onClick={() => onChangeCriteriaView?.(mode.id)}
              >
                <span className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <strong className="t-heading" style={{ fontSize: '15px' }}>
                    {mode.label}
                  </strong>
                  <span className="code-chip neutral">{active ? 'Selected' : 'Select'}</span>
                </span>
                <span className="t-caption">{mode.summary}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="cv-panel start-journey" aria-label="Five steps of a review">
        {STEPS.map((step) => (
          <div key={step.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span className="t-code" style={{ color: 'var(--muted-foreground)' }}>
              0{step.number}
            </span>
            <strong className="t-heading" style={{ fontSize: '15px' }}>
              {step.name}
            </strong>
            <span className="t-caption">{step.journeyHint}</span>
          </div>
        ))}
      </section>

      <div style={{ gridColumn: '1 / -1', padding: '0 4px' }}>
        <PrivacyNotice
          serviceLabel="Public lookups"
          summary="Cases stay local in your browser. Confirming or running a lookup sends only public variant or gene identifiers to public genomics providers in memory (excluded from offline caches)."
        />
      </div>
    </main>
  );
}
