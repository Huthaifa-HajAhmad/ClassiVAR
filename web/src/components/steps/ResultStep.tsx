import { Simulation } from './Simulation';
import { CombiningTableCard } from './CombiningTableCard';
import { ClassScale } from './ClassScale';
import { CriteriaBreakdown } from './CriteriaBreakdown';
import { ReportComparison } from './ReportComparison';
import { ReportTimeline } from './ReportTimeline';
import { ResultHero } from './ResultHero';
import type { Criterion, Assessment, CaseFile, PictureMode, StepId } from '../../lib/types';
import { IconDownload, IconPrinter } from '../Icons';
import { GeneRulesNote } from '../GeneRulesNote';
import { PageFrame } from '../PageFrame';

interface ResultStepProps {
  list: Criterion[];
  commit: (next: CaseFile) => string | null;
  caseFile: CaseFile;
  assessment: Assessment;
  pictureMode: PictureMode;
  onChangePictureMode: (mode: PictureMode) => void;
  onSave: () => void;
  onGoTo: (step: StepId) => void;
}

export function ResultStep({
  list, commit, caseFile,
  assessment,
  pictureMode,
  onChangePictureMode,
  onSave,
  onGoTo,
}: ResultStepProps) {
  return (
    <PageFrame
      step="result"
      title="Result"
      assessment={assessment}
      onGoTo={onGoTo}
      tools={
        <>
          <div className="seg" role="group" aria-label="Result visualization mode">
            {(['dial', 'column', 'track'] as const).map((mode) => (
              <button
                key={mode}
                id={`btn-pic-${mode}`}
                type="button"
                aria-pressed={pictureMode === mode}
                onClick={() => onChangePictureMode(mode)}
              >
                {mode === 'dial' ? 'Dial' : mode === 'column' ? 'Column' : 'Track'}
              </button>
            ))}
          </div>
          <button id="print-summary" type="button" className="btn secondary" onClick={() => window.print()}>
            <IconPrinter size={15} />
            Print research summary
          </button>
        </>
      }
      footerRight={
        <button id="btn-result-save" type="button" className="btn primary" onClick={onSave}>
          <IconDownload size={15} />
          Save case
        </button>
      }
    >
      <div className="print-context">
        <h2>ClassiVAR research summary</h2>
        <p>For research only. This is not a clinical report.</p>
        <p>
          {[
            [caseFile.variant.trim(), caseFile.gene.trim()].filter(Boolean).join(' '),
            [caseFile.condition?.name.trim(), caseFile.condition?.mondo?.trim()].filter(Boolean).join(' '),
          ].filter(Boolean).join(' · ')}
        </p>
      </div>

      <ResultHero
        assessment={assessment}
        pictureMode={pictureMode}
        geneDecision={caseFile.gene_decision}
        onGoTo={onGoTo}
      />
      <ClassScale assessment={assessment} />
      <GeneRulesNote gene={caseFile.gene} />

      {assessment.warnings.length > 0 ? (
        <div className="notice warning" role="note">
          <strong>Notes and warnings</strong>
          {assessment.warnings.map((warning, idx) => (
            <span key={idx}>{warning}</span>
          ))}
        </div>
      ) : null}

      <CriteriaBreakdown list={list} caseFile={caseFile} assessment={assessment} />

      <section className="cv-card" aria-labelledby="result-reasons-title">
        <h2 id="result-reasons-title" className="t-heading">Reasons &amp; explanation</h2>
        {assessment.reasons.length === 0 ? (
          <p className="t-caption">No additional engine notes.</p>
        ) : (
          <ul className="bullets stack-1">
            {assessment.reasons.map((reason, idx) => (
              <li key={idx} className="t-body">
                {reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReportComparison file={caseFile} status={assessment.status} commit={commit} />
      <CombiningTableCard file={caseFile} status={assessment.status} />
      <Simulation file={caseFile} list={list} />
      <ReportTimeline file={caseFile} status={assessment.status} list={list} commit={commit} />
    </PageFrame>
  );
}
