import type { CaseFile, LookupItem } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { KeepObservationButton } from './KeepObservationButton';

export function ClinVarPlainItemList({
  caseFile,
  items,
  source,
  fetchedOn,
  onKeepLookup,
}: {
  caseFile: CaseFile;
  items: LookupItem[];
  source: string;
  fetchedOn: string;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}) {
  return (
    <ul className="result-list">
      {items.map((item, idx) => (
        <li key={`${item.title}-${idx}`} className="result-row">
          <strong className="t-body">{item.title}</strong>
          <KeepObservationButton
            id={`btn-lookup-action-clinvar-${idx}`}
            caseFile={caseFile}
            item={item}
            source={source}
            fetchedOn={fetchedOn}
            onKeepLookup={onKeepLookup}
          />
          <p className="t-caption pre-wrap result-detail">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}
