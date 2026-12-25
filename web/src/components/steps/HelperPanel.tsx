import type { CachedFinding, PrefetchCategory } from '../../lib/prefetch';
import type { CaseReview } from '../../generated/engine';
import type { Inheritance } from '../../lib/types';
import { chosenTool } from '../../lib/predictionTool';
import type { HelperTables } from '../../reviewEngine';
import { DeNovoHelperForm, Pm3HelperForm } from './HelperCaseCountForms';
import {
  LocusHelperForm,
  NonSegregationHelperForm,
  type HelperActions,
} from './HelperLocusForms';
import { PopulationHelperForm } from './HelperPopulationForm';
import { FunctionalHelperForm, PredictorHelperForm } from './HelperPredictorFunctional';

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

export function HelperPanel({
  stepId,
  helperKey,
  tables,
  defaultInheritance,
  ba1Exception,
  review,
  found,
  actions,
}: HelperPanelProps) {
  const showLocus = helperKey === 'locus' || stepId === 'case-data' || stepId === 'segregation';
  if (!helperKey && !showLocus) return null;

  const heading = (helperKey && HEADINGS[helperKey]) || 'PP1 / PP4 points helper';

  return (
    <section
      className="cv-card"
      style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 14px' }}
      aria-label={heading}
    >
      <strong className="t-label">{heading} · proposal only</strong>
      {helperKey === 'population' ? (
        <PopulationHelperForm
          tables={tables}
          defaultInheritance={defaultInheritance}
          ba1Exception={ba1Exception}
          found={found.population}
          actions={actions}
        />
      ) : null}
      {helperKey === 'predictor' ? (
        <PredictorHelperForm tables={tables} tool={chosenTool(review, tables.predictors)} found={found.predictors} actions={actions} />
      ) : null}
      {helperKey === 'functional' ? (
        <FunctionalHelperForm tables={tables} actions={actions} />
      ) : null}
      {helperKey === 'segregation' ? (
        <NonSegregationHelperForm tables={tables} actions={actions} />
      ) : null}
      {showLocus ? <LocusHelperForm tables={tables} actions={actions} /> : null}
      {helperKey === 'de-novo' ? <DeNovoHelperForm tables={tables} actions={actions} /> : null}
      {helperKey === 'pm3' ? <Pm3HelperForm tables={tables} actions={actions} /> : null}
    </section>
  );
}
