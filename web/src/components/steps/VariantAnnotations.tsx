import { formatLookupObservationFinding, isObservationAlreadyKept } from '../../lib/caseHelpers';
import { choosePredictionTool, chosenTool } from '../../lib/predictionTool';
import type { CaseFile, LookupItem } from '../../lib/types';
import { rulesBundle } from '../../reviewEngine';
import type { ActionNote } from '../ActionNote';
import { ExternalBrowserLinks } from './ExternalBrowserLinks';
import { PredictionToolChoice } from './PredictionToolChoice';
import { QueriedVariantField } from './QueriedVariantField';
import { VariantSourceCards } from './VariantSourceCards';

interface VariantAnnotationsProps {
  caseFile: CaseFile;
  query: string;
  onQueryChange: (next: string) => void;
  onChange: (next: CaseFile) => void;
  onKeep: (item: LookupItem, source: string, fetchedOn: string, queriedHgvs?: string) => ActionNote;
}

export function VariantAnnotations({ caseFile, query, onQueryChange, onChange, onKeep }: VariantAnnotationsProps) {
  const { predictors } = rulesBundle().helpers;
  const confirmed = caseFile.identity?.grch38?.trim() ?? '';
  const otherQuery = query.trim() && query.trim() !== confirmed ? query.trim() : undefined;
  const isKept = (item: LookupItem, source: string) =>
    isObservationAlreadyKept(
      caseFile,
      formatLookupObservationFinding(item.title, item.detail, source, otherQuery),
    );

  return (
    <div className="section">
      <h2 className="t-heading">Variant annotations</h2>
      <QueriedVariantField value={query} confirmed={confirmed} onChange={onQueryChange} />
      <PredictionToolChoice
        tools={predictors}
        review={caseFile.review}
        onChoose={(toolId) => onChange(choosePredictionTool(caseFile, toolId))}
      />
      <VariantSourceCards
        hgvs={query}
        predictionTool={chosenTool(caseFile.review, predictors)?.id ?? null}
        isKept={(item, res) => isKept(item, res.source)}
        onKeep={(item, res) => onKeep(item, res.source, res.fetched_on, query)}
      />
      <ExternalBrowserLinks hgvs={query} />
    </div>
  );
}
