import { useMemo, useState } from 'react';
import type { CachedFinding } from '../../lib/prefetch';
import type { Inheritance } from '../../lib/types';
import { copiesSeen, foundPopulation, originWhileUnchanged } from '../../lib/worksheetValues';
import { readPopulation, type HelperTables } from '../../reviewEngine';
import { FoundPopulationValues, type PopulationValues } from './FoundValues';
import type { HelperActions } from './HelperLocusForms';
import {
  firstError,
  HelperInputError,
  parseOptionalCount,
  parseOptionalNumber,
  readSafely,
  SAFE_COUNT_MAX,
} from './HelperValidation';
import { NumberField } from './NumberField';
import { PopulationResultList } from './PopulationResultList';

export function PopulationHelperForm({
  tables,
  defaultInheritance,
  ba1Exception,
  found,
  actions,
}: {
  tables: HelperTables;
  defaultInheritance: Inheritance | null;
  ba1Exception: boolean;
  found: readonly CachedFinding[];
  actions: HelperActions;
}) {
  const [frequency, setFrequency] = useState('');
  const [alleles, setAlleles] = useState('');
  const [faf95, setFaf95] = useState('');
  const [absent, setAbsent] = useState(false);
  const [inheritance, setInheritance] = useState<Inheritance>(defaultInheritance ?? 'unknown');
  const [prevalence, setPrevalence] = useState('');
  const [penetrance, setPenetrance] = useState('');
  const [allelic, setAllelic] = useState('');
  const [genetic, setGenetic] = useState('1');
  const [geneBa1, setGeneBa1] = useState('');
  const [geneBs1, setGeneBs1] = useState('');
  const [genePm2, setGenePm2] = useState('');
  const [copied, setCopied] = useState<(PopulationValues & { absent: boolean }) | null>(null);

  function useFound(values: PopulationValues) {
    setFrequency(values.frequency);
    setAlleles(values.alleles);
    setFaf95(values.faf95);
    setAbsent(false);
    setCopied({ ...values, absent: false });
  }
  // A changed box or "Absent" is the curator's own answer, so the source is no longer named.
  const origin = originWhileUnchanged(copied, { frequency, alleles, faf95, absent });

  const inGnomad = useMemo(() => foundPopulation(found), [found]);
  const outcome = useMemo(() => {
    const frac = (raw: string, label: string, example: string) =>
      parseOptionalNumber(raw, label, { min: 0, max: 1, example });
    const posFrac = (raw: string, label: string, example: string) =>
      parseOptionalNumber(raw, label, { min: 0, max: 1, exclusiveMin: true, example });
    const pFreq = frac(frequency, 'Highest continental allele frequency', '0.0004');
    const pAlleles = parseOptionalCount(alleles, 'Alleles tested', {
      max: SAFE_COUNT_MAX,
      example: '30000',
    });
    const pFaf = frac(faf95, 'Filtering AF (FAF95)', '0.0002');
    const pPrev = posFrac(prevalence, 'Disease prevalence', '0.002');
    const pPen = posFrac(penetrance, 'Disease penetrance', '0.5');
    const pAll = posFrac(allelic, 'Allelic contribution', '0.02');
    const pGen = posFrac(genetic, 'Genetic contribution', '1');
    const pBa1 = posFrac(geneBa1, 'Gene-specific BA1 limit', '0.01');
    const pBs1 = posFrac(geneBs1, 'Gene-specific BS1 limit', '0.0001');
    const pPm2 = frac(genePm2, 'Gene-specific PM2 limit', '0.00002');
    const err = firstError([pFreq, pAlleles, pFaf, pPrev, pPen, pAll, pGen, pBa1, pBs1, pPm2]);
    if (err) return { result: null, error: err };
    const v = (p: typeof pFreq) => (p.ok ? p.value : null);
    const [prev, pen, allC, genC] = [v(pPrev), v(pPen), v(pAll), v(pGen)];
    const architecture =
      prev !== null && pen !== null && allC !== null && genC !== null
        ? {
            prevalence: prev,
            penetrance: pen,
            allelic_contribution: allC,
            genetic_contribution: genC,
          }
        : null;
    const hasInput =
      absent ||
      [frequency, faf95, alleles, geneBa1, geneBs1, genePm2].some((s) => s.trim() !== '');
    if (!hasInput) return { result: null, error: null };
    const safe = readSafely(() =>
      readPopulation(
        {
          frequency: v(pFreq),
          alleles: pAlleles.ok ? pAlleles.value : null,
          filtering_frequency: v(pFaf),
          absent,
          seen: copiesSeen(found),
          inheritance,
          architecture,
          gene_ba1: v(pBa1),
          gene_bs1: v(pBs1),
          gene_pm2: v(pPm2),
        },
        ba1Exception,
      ),
    );
    return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
  }, [
    frequency,
    alleles,
    faf95,
    absent,
    found,
    inheritance,
    prevalence,
    penetrance,
    allelic,
    genetic,
    geneBa1,
    geneBs1,
    genePm2,
    ba1Exception,
  ]);
  const { result, error } = outcome;

  if (!tables.population) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {ba1Exception ? (
        <div className="notice warning" role="note">
          This variant is on ClinGen&apos;s BA1 exception list (July 2018). Do not apply BA1.
        </div>
      ) : null}
      <FoundPopulationValues found={inGnomad} findings={found} onUse={useFound} />
      <div className="row" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <NumberField
          id="helper-pop-af"
          label="Highest continental allele frequency"
          step="any"
          value={frequency}
          onChange={setFrequency}
        />
        <NumberField
          id="helper-pop-alleles"
          label="Alleles tested in that group (allele number)"
          min="0"
          value={alleles}
          onChange={setAlleles}
        />
        <NumberField
          id="helper-pop-faf95"
          label="Filtering AF (FAF95)"
          spokenLabel="Filtering allele frequency FAF95"
          step="any"
          value={faf95}
          onChange={setFaf95}
        />
      </div>
      <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
        <input
          id="helper-pop-absent"
          type="checkbox"
          checked={absent}
          onChange={(e) => setAbsent(e.target.checked)}
        />
        Absent from well-covered population data (allele count 0)
      </label>
      <details>
        <summary className="t-caption" style={{ cursor: 'pointer' }}>
          BS1 disease architecture &amp; gene-specific limits
        </summary>
        <div className="row" style={{ flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
          <select
            id="helper-pop-inheritance"
            className="select"
            value={inheritance}
            onChange={(e) => setInheritance(e.target.value as Inheritance)}
            aria-label="Inheritance for population frequency"
          >
            <option value="unknown">Inheritance unknown</option>
            <option value="autosomal_dominant">Autosomal dominant</option>
            <option value="semidominant">Semidominant</option>
            <option value="autosomal_recessive">Autosomal recessive</option>
            <option value="x_linked">X-linked</option>
            <option value="mitochondrial">Mitochondrial</option>
          </select>
          <input
            className="input"
            placeholder="Prevalence"
            aria-label="Disease prevalence"
            value={prevalence}
            onChange={(e) => setPrevalence(e.target.value)}
          />
          <input
            className="input"
            placeholder="Penetrance"
            aria-label="Disease penetrance"
            value={penetrance}
            onChange={(e) => setPenetrance(e.target.value)}
          />
          <input
            className="input"
            placeholder="Allelic share"
            aria-label="Allelic contribution"
            value={allelic}
            onChange={(e) => setAllelic(e.target.value)}
          />
          <input
            className="input"
            placeholder="Gene share"
            aria-label="Genetic contribution"
            value={genetic}
            onChange={(e) => setGenetic(e.target.value)}
          />
          <input
            className="input"
            placeholder="Gene BA1"
            aria-label="Gene-specific BA1 limit"
            value={geneBa1}
            onChange={(e) => setGeneBa1(e.target.value)}
          />
          <input
            className="input"
            placeholder="Gene BS1"
            aria-label="Gene-specific BS1 limit"
            value={geneBs1}
            onChange={(e) => setGeneBs1(e.target.value)}
          />
          <input
            className="input"
            placeholder="Gene PM2"
            aria-label="Gene-specific PM2 limit"
            value={genePm2}
            onChange={(e) => setGenePm2(e.target.value)}
          />
        </div>
      </details>
      {error ? (
        <HelperInputError id="helper-pop-error" message={error} />
      ) : result ? (
        <PopulationResultList result={result} origin={origin} actions={actions} />
      ) : null}
    </div>
  );
}
