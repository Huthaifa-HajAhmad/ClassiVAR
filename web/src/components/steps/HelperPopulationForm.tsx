import { useMemo, useState } from 'react';
import type { CachedFinding } from '../../lib/prefetch';
import type { Inheritance } from '../../lib/types';
import { gnomadVariantUrl } from '../../lib/gnomadLink';
import { copiesSeen, foundPopulation, originWhileUnchanged } from '../../lib/worksheetValues';
import type { HelperTables } from '../../reviewEngine';
import { IconExternalLink } from '../Icons';
import { FoundPopulationValues, type PopulationValues } from './FoundValues';
import type { HelperActions } from './HelperLocusForms';
import { ArchitectureFields, FrequencyFields } from './HelperPopulationParts';
import { HelperInputError } from './HelperValidation';
import { PopulationResultList } from './PopulationResultList';
import { EMPTY_POPULATION, readPopulationFields, type PopulationFields } from './populationReading';

/** For the coverage of the site, which a lookup does not give. */
function GnomadLink({ grch38 }: { grch38: string | null | undefined }) {
  const url = gnomadVariantUrl(grch38);
  if (!url) return null;
  return (
    <div className="row">
      <a className="inline-link t-caption" href={url} target="_blank" rel="noreferrer">
        Open this variant in gnomAD
        <IconExternalLink size={12} />
      </a>
    </div>
  );
}

/** The numbers in the boxes, and the source they were copied from while they are unchanged. */
function usePopulationFields() {
  const [fields, setFields] = useState<PopulationFields>(EMPTY_POPULATION);
  const [absent, setAbsent] = useState(false);
  const [copied, setCopied] = useState<(PopulationValues & { absent: boolean }) | null>(null);
  const { frequency, alleles, faf95 } = fields;

  return {
    fields,
    absent,
    setAbsent,
    setField: (key: keyof PopulationFields, value: string) => setFields((prev) => ({ ...prev, [key]: value })),
    copyFound: ({ origin, ...values }: PopulationValues) => {
      setFields((prev) => ({ ...prev, ...values }));
      setAbsent(false);
      setCopied({ ...values, origin, absent: false });
    },
    // A changed box or "Absent" is the curator's own answer, so the source is no longer named.
    origin: originWhileUnchanged(copied, { frequency, alleles, faf95, absent }),
  };
}

interface PopulationHelperFormProps {
  tables: HelperTables;
  defaultInheritance: Inheritance | null;
  ba1Exception: boolean;
  found: readonly CachedFinding[];
  actions: HelperActions;
  grch38?: string | null;
}

export function PopulationHelperForm({ tables, defaultInheritance, ba1Exception, found, actions, grch38 }: PopulationHelperFormProps) {
  const { fields, absent, setAbsent, setField, copyFound, origin } = usePopulationFields();
  const [inheritance, setInheritance] = useState<Inheritance>(defaultInheritance ?? 'unknown');
  const inGnomad = useMemo(() => foundPopulation(found), [found]);
  const seen = copiesSeen(found);
  const { result, error } = useMemo(
    () => readPopulationFields(fields, { absent, seen, inheritance, ba1Exception }),
    [fields, absent, seen, inheritance, ba1Exception],
  );

  if (!tables.population) return null;

  return (
    <div className="stack">
      {ba1Exception ? (
        <div className="notice warning" role="note">
          This variant is on ClinGen&apos;s BA1 exception list (July 2018). Do not apply BA1.
        </div>
      ) : null}
      <FoundPopulationValues found={inGnomad} findings={found} onUse={copyFound} />
      <GnomadLink grch38={grch38} />
      <FrequencyFields fields={fields} onField={setField} />
      <label className="row t-caption">
        <input id="helper-pop-absent" type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} />
        Absent from well-covered population data (allele count 0)
      </label>
      <ArchitectureFields fields={fields} onField={setField} inheritance={inheritance} onInheritance={setInheritance} />
      {error ? <HelperInputError id="helper-pop-error" message={error} /> : null}
      {result ? <PopulationResultList result={result} origin={origin} actions={actions} /> : null}
    </div>
  );
}
