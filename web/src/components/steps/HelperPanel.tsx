import type { CaseReview } from '../../generated/engine';
import type { CachedFinding, PrefetchCategory } from '../../lib/prefetch';
import type { Inheritance } from '../../lib/types';
import type { HelperTables } from '../../reviewEngine';
import { DeNovoHelperForm, Pm3HelperForm } from './HelperCaseCountForms';
import { FunctionalHelperForm } from './HelperFunctional';
import { LocusHelperForm, NonSegregationHelperForm, type HelperActions } from './HelperLocusForms';
import { PopulationHelperForm } from './HelperPopulationForm';
import { PredictorHelperForm } from './HelperPredictor';

interface HelperPanelProps {
  stepId: string;
  helperKey: string | null;
  tables: HelperTables;
  defaultInheritance: Inheritance | null;
  ba1Exception: boolean;
  review: CaseReview | undefined;
  /** What the lookups found. A worksheet offers its values; the curator copies them. */
  found: Record<PrefetchCategory, CachedFinding[]>;
  actions: HelperActions;
  grch38?: string | null;
  /** The group that already holds the PP1 and PP4 helper; this panel then only points to it. */
  locusHome?: { label: string; onOpen: () => void };
}

const HEADINGS: Record<string, string> = {
  population: 'Population frequency helper',
  predictor: 'Computational predictor helper',
  functional: 'Functional assay helper',
  segregation: 'Segregation and phenotype helpers',
  locus: 'PP1 / PP4 locus evidence helper',
  'de-novo': 'De novo evidence helper',
  pm3: 'PM3 allelic evidence helper',
};

function HelperForm({ helperKey, tables, actions, found, review, ...props }: HelperPanelProps) {
  switch (helperKey) {
    case 'population':
      return <PopulationHelperForm tables={tables} actions={actions} found={found.population} {...props} />;
    case 'predictor':
      return <PredictorHelperForm tables={tables} review={review} found={found.predictors} actions={actions} />;
    case 'functional':
      return <FunctionalHelperForm tables={tables} actions={actions} />;
    case 'segregation':
      return <NonSegregationHelperForm tables={tables} actions={actions} />;
    case 'de-novo':
      return <DeNovoHelperForm tables={tables} actions={actions} />;
    case 'pm3':
      return <Pm3HelperForm tables={tables} actions={actions} />;
    case null:
    default:
      return null;
  }
}

export function HelperPanel(props: HelperPanelProps) {
  const { stepId, helperKey, tables, actions, locusHome } = props;
  const wantsLocus = helperKey === 'locus' || stepId === 'case-data' || stepId === 'segregation';
  if (!helperKey && !wantsLocus) return null;

  if (!helperKey && locusHome) {
    return (
      <div className="row">
        <button id="btn-helper-open-locus" type="button" className="btn secondary sm" onClick={locusHome.onOpen}>
          The PP1 / PP4 helper is in {locusHome.label}
        </button>
      </div>
    );
  }

  const heading = (helperKey && HEADINGS[helperKey]) || 'PP1 / PP4 score helper';

  return (
    <section className="cv-card" aria-label={heading}>
      <strong className="t-label">{heading} · proposal only</strong>
      <HelperForm {...props} />
      {wantsLocus ? <LocusHelperForm tables={tables} actions={actions} /> : null}
    </section>
  );
}
