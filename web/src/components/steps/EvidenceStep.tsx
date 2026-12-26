import { useEffect, useState } from 'react';
import { addObservation, formatLookupObservationFinding } from '../../lib/caseHelpers';
import type { Assessment, CaseFile, LookupItem, StepId } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { IconChevronRight } from '../Icons';
import { PageFrame } from '../PageFrame';
import { BackgroundRetrievalPanel } from './BackgroundRetrievalPanel';
import { LabReportsSection } from './LabReportsSection';
import { ObservationSection } from './ObservationSection';
import { VariantAnnotations } from './VariantAnnotations';

interface EvidenceStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => string | null | void;
  onGoTo: (step: StepId) => void;
}

function keepAsObservation(
  { caseFile, onChange }: Pick<EvidenceStepProps, 'caseFile' | 'onChange'>,
  item: LookupItem,
  source: string,
  fetchedOn: string,
  queriedHgvs?: string,
): ActionNote {
  const queried = queriedHgvs?.trim();
  const confirmed = caseFile.identity?.grch38?.trim() ?? '';
  const otherQuery = queried && queried !== confirmed ? queried : undefined;
  try {
    const next = addObservation(caseFile, {
      source: `${source} (${fetchedOn})`,
      finding: formatLookupObservationFinding(item.title, item.detail, source, otherQuery),
      reason: 'Kept from explicit lookup as reference evidence; no criterion applied automatically.',
      origin: 'documented',
      verified: false,
      codes: [],
      report: null,
    });
    const rejected = onChange(next);
    if (rejected) return { ok: false, message: rejected };
    return { ok: true, message: `Kept "${item.title}" under Observations. No criterion was applied.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Unable to keep this observation.' };
  }
}

export function EvidenceStep({ caseFile, assessment, onChange, onGoTo }: EvidenceStepProps) {
  const identity = caseFile.identity;
  const [hgvsQuery, setHgvsQuery] = useState(identity?.grch38 ?? '');
  const [clinvarId, setClinvarId] = useState(
    identity?.clinvar_variation ? String(identity.clinvar_variation) : '',
  );

  useEffect(() => {
    if (identity?.grch38) setHgvsQuery(identity.grch38);
    if (identity?.clinvar_variation) setClinvarId(String(identity.clinvar_variation));
  }, [identity?.allele_id, identity?.grch38, identity?.clinvar_variation]);

  const keep = (item: LookupItem, source: string, fetchedOn: string, queriedHgvs?: string) =>
    keepAsObservation({ caseFile, onChange }, item, source, fetchedOn, queriedHgvs);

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
      <BackgroundRetrievalPanel hgvsQuery={hgvsQuery} clinvarId={clinvarId} gene={caseFile.gene} />
      <VariantAnnotations
        caseFile={caseFile}
        query={hgvsQuery}
        onQueryChange={setHgvsQuery}
        onChange={onChange}
        onKeep={keep}
      />
      <ObservationSection caseFile={caseFile} onChange={onChange} />
      <LabReportsSection
        caseFile={caseFile}
        onChange={onChange}
        onKeepLookup={keep}
        clinvarId={clinvarId}
        onClinvarIdChange={setClinvarId}
        ruleStatus={assessment.status}
      />
    </PageFrame>
  );
}
