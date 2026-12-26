import type { Inheritance } from '../../lib/types';
import { TextField } from './HelperFields';
import type { PopulationFields } from './populationReading';

interface FieldsProps {
  fields: PopulationFields;
  onField: (key: keyof PopulationFields, value: string) => void;
}

export function FrequencyFields({ fields, onField }: FieldsProps) {
  return (
    <div className="form-grid">
      <TextField
        id="helper-pop-af"
        label="Highest continental allele frequency"
        type="number"
        step="any"
        value={fields.frequency}
        onValue={(v) => onField('frequency', v)}
      />
      <TextField
        id="helper-pop-alleles"
        label="Alleles tested in that group (allele number)"
        type="number"
        min="0"
        value={fields.alleles}
        onValue={(v) => onField('alleles', v)}
      />
      <TextField
        id="helper-pop-faf95"
        label="Filtering AF (FAF95)"
        type="number"
        step="any"
        value={fields.faf95}
        onValue={(v) => onField('faf95', v)}
        aria-label="Filtering allele frequency FAF95"
      />
    </div>
  );
}

const ARCHITECTURE: { key: keyof PopulationFields; label: string; name: string }[] = [
  { key: 'prevalence', label: 'Prevalence', name: 'Disease prevalence' },
  { key: 'penetrance', label: 'Penetrance', name: 'Disease penetrance' },
  { key: 'allelic', label: 'Share of cases from one variant (allelic)', name: 'Allelic contribution' },
  { key: 'genetic', label: 'Share of cases from this gene (genetic)', name: 'Genetic contribution' },
  { key: 'geneBa1', label: 'BA1 limit for this gene', name: 'Gene-specific BA1 limit' },
  { key: 'geneBs1', label: 'BS1 limit for this gene', name: 'Gene-specific BS1 limit' },
  { key: 'genePm2', label: 'PM2 limit for this gene', name: 'Gene-specific PM2 limit' },
];

const INHERITANCE: { value: Inheritance; label: string }[] = [
  { value: 'unknown', label: 'Inheritance unknown' },
  { value: 'autosomal_dominant', label: 'Autosomal dominant' },
  { value: 'semidominant', label: 'Semidominant' },
  { value: 'autosomal_recessive', label: 'Autosomal recessive' },
  { value: 'x_linked', label: 'X-linked' },
  { value: 'mitochondrial', label: 'Mitochondrial' },
];

export function ArchitectureFields({
  fields,
  onField,
  inheritance,
  onInheritance,
}: FieldsProps & { inheritance: Inheritance; onInheritance: (next: Inheritance) => void }) {
  return (
    <details>
      <summary className="t-caption clickable">BS1 disease architecture &amp; gene-specific limits</summary>
      <div className="form-grid">
        <label className="field-stack">
          <span className="t-label">Inheritance</span>
          <select
            id="helper-pop-inheritance"
            className="select"
            value={inheritance}
            onChange={(e) => onInheritance(e.target.value as Inheritance)}
            aria-label="Inheritance for population frequency"
          >
            {INHERITANCE.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {ARCHITECTURE.map(({ key, label, name }) => (
          <TextField key={key} label={label} aria-label={name} value={fields[key]} onValue={(v) => onField(key, v)} />
        ))}
      </div>
    </details>
  );
}
