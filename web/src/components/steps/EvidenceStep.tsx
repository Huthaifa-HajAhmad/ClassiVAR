import { useEffect, useState } from 'react';
import {
  addObservation,
  formatLookupObservationFinding,
  isObservationAlreadyKept,
  isSingleSubstitutionGrch38,
} from '../../lib/caseHelpers';
import { choosePredictionTool, chosenTool } from '../../lib/predictionTool';
import { SOURCE_COVERAGE } from '../../lib/sourceCoverage';
import type { Assessment, CaseFile, LookupItem, StepId } from '../../lib/types';
import { rulesBundle } from '../../reviewEngine';
import { IconChevronRight, IconExternalLink } from '../Icons';
import { LookupCard } from '../LookupCard';
import { PageFrame } from '../PageFrame';
import { BackgroundRetrievalPanel } from './BackgroundRetrievalPanel';
import { LabReportsSection } from './LabReportsSection';
import { ObservationSection } from './ObservationSection';
import { PredictionToolChoice } from './PredictionToolChoice';

interface EvidenceStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => string | null | void;
  onGoTo: (step: StepId) => void;
}

const COVERAGE_STATUS_LABELS = {
  available: 'Available',
  partial: 'Partial',
  not_integrated: 'External link only',
} as const;

const VARIANT_SOURCES = [
  {
    endpoint: 'gnomad',
    buttonLabel: 'Check gnomAD v4.1',
    emptyText: 'gnomAD v4.1 returned no data for this GRCh38 HGVS.',
  },
  {
    endpoint: 'protvar',
    buttonLabel: 'Check ProtVar',
    emptyText: 'EMBL-EBI ProtVar returned no protein mappings for this GRCh38 HGVS.',
  },
  {
    endpoint: 'vep',
    buttonLabel: 'Check REVEL & SpliceAI',
    emptyText: 'Ensembl VEP returned no REVEL, SpliceAI or PubMed annotations for this GRCh38 change.',
  },
] as const;

function variantCoordSlug(hgvs: string): string | null {
  if (!isSingleSubstitutionGrch38(hgvs)) return null;
  const m = hgvs.trim().match(/^NC_0*(\d+)\.\d+:g\.(\d+)([ACGT])>([ACGT])$/);
  if (!m) return null;
  const chr = m[1] === '23' ? 'X' : m[1] === '24' ? 'Y' : m[1];
  return `${chr}-${m[2]}-${m[3]}-${m[4]}`;
}

export function EvidenceStep({ caseFile, assessment, onChange, onGoTo }: EvidenceStepProps) {
  const [hgvsQuery, setHgvsQuery] = useState(caseFile.identity?.grch38 ?? '');
  const [clinvarId, setClinvarId] = useState(
    caseFile.identity?.clinvar_variation ? String(caseFile.identity.clinvar_variation) : '',
  );
  const [showCoverage, setShowCoverage] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { predictors } = rulesBundle().helpers;
  const tool = chosenTool(caseFile.review, predictors);

  useEffect(() => {
    if (caseFile.identity?.grch38) setHgvsQuery(caseFile.identity.grch38);
    if (caseFile.identity?.clinvar_variation) setClinvarId(String(caseFile.identity.clinvar_variation));
  }, [caseFile.identity?.allele_id, caseFile.identity?.grch38, caseFile.identity?.clinvar_variation]);

  const confirmedGrch38 = caseFile.identity?.grch38?.trim() ?? '';
  const hgvsMismatch = Boolean(confirmedGrch38 && hgvsQuery.trim() && hgvsQuery.trim() !== confirmedGrch38);

  function mismatchFor(queriedHgvs?: string): string | undefined {
    const q = queriedHgvs?.trim();
    return q && q !== confirmedGrch38 ? q : undefined;
  }

  function handleKeepLookup(item: LookupItem, source: string, fetchedOn: string, queriedHgvs?: string) {
    try {
      const finding = formatLookupObservationFinding(item.title, item.detail, source, mismatchFor(queriedHgvs));
      const next = addObservation(caseFile, {
        source: `${source} (${fetchedOn})`,
        finding,
        reason: 'Kept from explicit lookup as reference evidence; no criterion applied automatically.',
        origin: 'documented',
        verified: false,
        codes: [],
        report: null,
      });
      if (!onChange(next)) {
        setFeedback(`Kept "${item.title}" as an observation. Criteria are not applied automatically.`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to keep this observation.');
    }
  }

  const isKept = (item: LookupItem, source: string, queriedHgvs?: string) =>
    isObservationAlreadyKept(
      caseFile,
      formatLookupObservationFinding(item.title, item.detail, source, mismatchFor(queriedHgvs)),
    );

  const slug = variantCoordSlug(hgvsQuery);
  const gnomadUrl = slug ? `https://gnomad.broadinstitute.org/variant/${slug}?dataset=gnomad_r4` : 'https://gnomad.broadinstitute.org/';
  const protvarUrl = slug ? `https://www.ebi.ac.uk/ProtVar/query?search=${slug}&assembly=GRCh38` : 'https://www.ebi.ac.uk/ProtVar/';
  const aouUrl = slug ? `https://databrowser.researchallofus.org/variants/${slug}` : 'https://databrowser.researchallofus.org/variants';
  const dbnsfpUrl = slug ? `https://query.dbnsfp.org/variant/${slug}` : 'https://query.dbnsfp.org/';

  return (
    <PageFrame
      step="evidence"
      assessment={assessment}
      onGoTo={onGoTo}
      footerRight={
        <button id="btn-next-criteria" type="button" className="btn primary" onClick={() => onGoTo('criteria')}>
          Continue to Criteria
          <IconChevronRight size={15} />
        </button>
      }
    >
      {feedback ? <div className="notice confirm" role="status">{feedback}</div> : null}

      <BackgroundRetrievalPanel hgvsQuery={hgvsQuery} clinvarId={clinvarId} gene={caseFile.gene} />

      <div className="section">
        <h2 className="t-heading">Public variant sources</h2>
        <div className="field">
          <label htmlFor="evidence-hgvs-input" className="t-label">GRCh38 NC_ HGVS</label>
          <input
            id="evidence-hgvs-input"
            className="input t-code"
            type="text"
            value={hgvsQuery}
            onChange={(e) => setHgvsQuery(e.target.value)}
            placeholder="NC_000019.10:g.38500636C>T"
            aria-label="GRCh38 NC_ genomic HGVS for gnomAD v4.1, EMBL-EBI ProtVar and Ensembl VEP"
          />
        </div>
        {hgvsMismatch ? (
          <div className="notice warning" role="status">
            Queried HGVS differs from this case&apos;s confirmed GRCh38 allele ({confirmedGrch38}). Kept observations will be tagged with the queried HGVS.
          </div>
        ) : null}

        <PredictionToolChoice
          tools={predictors}
          review={caseFile.review}
          onChoose={(toolId) => onChange(choosePredictionTool(caseFile, toolId))}
        />
        {VARIANT_SOURCES.map((source) => (
          <LookupCard
            key={source.endpoint}
            id={source.endpoint}
            {...source}
            query={hgvsQuery}
            predictionTool={tool?.id ?? null}
            actionLabel="Keep as observation"
            disabledActionLabel="Kept"
            isActionDisabled={(item, res) => isKept(item, res.source, hgvsQuery)}
            onAction={(item, res) => handleKeepLookup(item, res.source, res.fetched_on, hgvsQuery)}
          />
        ))}

        <div className="source-links" aria-label="External reference browsers">
          <span className="t-label">Open externally:</span>
          <a className="inline-link t-caption" href={gnomadUrl} target="_blank" rel="noreferrer">
            gnomAD v4.1 <IconExternalLink size={12} />
          </a>
          <a className="inline-link t-caption" href={protvarUrl} target="_blank" rel="noreferrer">
            ProtVar <IconExternalLink size={12} />
          </a>
          <a className="inline-link t-caption" href={aouUrl} target="_blank" rel="noreferrer">
            All of Us Data Browser (best-effort) <IconExternalLink size={12} />
          </a>
          <a className="inline-link t-caption" href={dbnsfpUrl} target="_blank" rel="noreferrer">
            dbNSFP <IconExternalLink size={12} />
          </a>
          <span className="grow" />
          <button
            id="btn-toggle-source-coverage"
            type="button"
            className="btn quiet sm"
            aria-expanded={showCoverage}
            onClick={() => setShowCoverage((prev) => !prev)}
          >
            {showCoverage ? 'Hide source coverage' : 'Source coverage & limits'}
          </button>
        </div>

        {showCoverage ? (
          <div className="cv-sunken" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {SOURCE_COVERAGE.map((entry) => (
              <div key={entry.id} className="cv-card">
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <strong className="t-body">{entry.categoryLabel}: {entry.name}</strong>
                  <span className="code-chip neutral">{COVERAGE_STATUS_LABELS[entry.status]}</span>
                </div>
                <p className="t-caption">{entry.summary}</p>
                <p className="t-caption" style={{ color: 'var(--muted-foreground)' }}>Limitations: {entry.limitations}</p>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <ObservationSection caseFile={caseFile} onChange={onChange} onFeedback={setFeedback} />
      <LabReportsSection
        caseFile={caseFile}
        onChange={onChange}
        onKeepLookup={handleKeepLookup}
        onFeedback={setFeedback}
        clinvarId={clinvarId}
        onClinvarIdChange={setClinvarId}
        ruleStatus={assessment.status}
      />
    </PageFrame>
  );
}
