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

const PICTURE_LABELS: Record<PictureMode, string> = { dial: 'Dial', column: 'Column', track: 'Track' };
const PICTURE_MODES: readonly PictureMode[] = ['dial', 'column', 'track'];

function ResultTools({ pictureMode, onChangePictureMode }: Pick<ResultStepProps, 'pictureMode' | 'onChangePictureMode'>) {
  return (
    <>
      <div className="seg" role="group" aria-label="Result visualization mode">
        {PICTURE_MODES.map((mode) => (
          <button
            key={mode}
            id={`btn-pic-${mode}`}
            type="button"
            aria-pressed={pictureMode === mode}
            onClick={() => onChangePictureMode(mode)}
          >
            {PICTURE_LABELS[mode]}
          </button>
        ))}
      </div>
      <button id="print-summary" type="button" className="btn secondary" onClick={() => window.print()}>
        <IconPrinter size={15} />
        Print research summary
      </button>
    </>
  );
}

/** Printed only: names the variant and the condition at the top of the paper. */
function PrintContext({ caseFile: { variant, gene, condition } }: { caseFile: CaseFile }) {
  return (
    <div className="print-context">
      <h2>ClassiVAR research summary</h2>
      <p>For research only. This is not a clinical report.</p>
      <p>
        {[
          [variant.trim(), gene.trim()].filter(Boolean).join(' '),
          [condition?.name.trim(), condition?.mondo?.trim()].filter(Boolean).join(' '),
        ].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

function EngineWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className="notice warning" role="note">
      <strong>Notes and warnings</strong>
      {warnings.map((warning, idx) => (
        <span key={idx}>{warning}</span>
      ))}
    </div>
  );
}

function ReasonsCard({ reasons }: { reasons: string[] }) {
  return (
    <section className="cv-card" aria-labelledby="result-reasons-title">
      <h2 id="result-reasons-title" className="t-heading">Reasons &amp; explanation</h2>
      {reasons.length === 0 ? (
        <p className="t-caption">No additional engine notes.</p>
      ) : (
        <ul className="bullets stack-1">
          {reasons.map((reason, idx) => (
            <li key={idx} className="t-body">
              {reason}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ResultStep({
  list, commit, caseFile, assessment, pictureMode, onChangePictureMode, onSave, onGoTo,
}: ResultStepProps) {
  const { status } = assessment;
  return (
    <PageFrame
      step="result"
      title="Result"
      assessment={assessment}
      onGoTo={onGoTo}
      tools={<ResultTools pictureMode={pictureMode} onChangePictureMode={onChangePictureMode} />}
      footerRight={
        <button id="btn-result-save" type="button" className="btn primary" onClick={onSave}>
          <IconDownload size={15} />
          Save case
        </button>
      }
    >
      <PrintContext caseFile={caseFile} />
      <ResultHero
        assessment={assessment}
        pictureMode={pictureMode}
        geneDecision={caseFile.gene_decision}
        onGoTo={onGoTo}
      />
      <ClassScale assessment={assessment} />
      <GeneRulesNote gene={caseFile.gene} />
      <EngineWarnings warnings={assessment.warnings} />
      <CriteriaBreakdown list={list} caseFile={caseFile} assessment={assessment} />
      <ReasonsCard reasons={assessment.reasons} />
      <ReportComparison file={caseFile} status={status} commit={commit} />
      <CombiningTableCard file={caseFile} status={status} />
      <Simulation file={caseFile} list={list} />
      <ReportTimeline file={caseFile} status={status} list={list} commit={commit} />
    </PageFrame>
  );
}
