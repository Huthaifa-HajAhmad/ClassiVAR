import { useState, type ChangeEvent } from 'react';
import { useCustomRules } from '../../hooks/useCustomRules';
import { readFileText } from '../../lib/fileIo';
import type { CaseFile } from '../../lib/types';
import type { RuleMeta, RulesBundle } from '../../reviewEngine';

interface CustomRulesPanelProps {
  meta: RuleMeta | null;
  caseFile: CaseFile;
  onLoaded: (bundle: RulesBundle) => string | null;
}

function ActiveRules({ meta, open, onReset, onToggle }: {
  meta: RuleMeta;
  open: boolean;
  onReset: () => void;
  onToggle: () => void;
}) {
  return (
    <div className="split">
      <div className="stack-1">
        <strong className="t-label">
          Active rules: {meta.id} v{meta.version}
          {meta.isCustom ? ' (custom)' : ' (built-in)'}
        </strong>
        <span className="t-caption">{meta.statusLabel}</span>
      </div>
      <div className="row">
        {meta.isCustom ? (
          <button id="btn-reset-rules" type="button" className="btn quiet sm" onClick={onReset}>
            Reset built-in
          </button>
        ) : null}
        <button id="btn-toggle-custom-rules" type="button" className="btn quiet sm" aria-expanded={open} onClick={onToggle}>
          {open ? 'Hide rules loader' : 'Custom rules…'}
        </button>
      </div>
    </div>
  );
}

function RuleFileInput({ onText }: { onText: (text: string) => void }) {
  async function readChosenFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    onText(await readFileText(file));
    // Emptied, so that choosing the same file again is a change.
    e.target.value = '';
  }

  return (
    <div className="field">
      <label htmlFor="custom-rules-file" className="t-label">
        Rule file (.toml)
      </label>
      <input
        id="custom-rules-file"
        type="file"
        accept=".toml,text/plain"
        aria-label="Upload custom rule TOML file"
        onChange={(e) => void readChosenFile(e)}
      />
    </div>
  );
}

function TomlField({ id, label, name, placeholder, value, onChange }: {
  id: string;
  label: string;
  name: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field field-top">
      <label htmlFor={id} className="t-label">
        {label}
      </label>
      <textarea id={id} className="textarea" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={name} />
    </div>
  );
}

function LoaderResult({ result }: Pick<ReturnType<typeof useCustomRules>, 'result'>) {
  if (!result) return null;
  return (
    <div className={result.ok ? 'notice' : 'notice warning'} role={result.ok ? 'status' : 'alert'}>
      {result.text}
    </div>
  );
}

function RulesLoader({ rules }: { rules: ReturnType<typeof useCustomRules> }) {
  const nothingTyped = !rules.rulesText.trim();
  return (
    <div className="stack">
      <p className="t-caption">
        Load a TOML rule file validated by the Rust engine against the current case before
        switching. Files marked reviewed require complete human sign-offs matching SHA-256.
      </p>
      <RuleFileInput onText={rules.setRulesText} />
      <TomlField
        id="custom-rules-toml"
        label="Or paste TOML"
        name="Custom rule TOML content"
        placeholder="[meta] …"
        value={rules.rulesText}
        onChange={rules.setRulesText}
      />
      <TomlField
        id="custom-signoffs-toml"
        label="Sign-offs (optional)"
        name="Optional rule sign-offs TOML content"
        placeholder={'Only needed if the rule file sets status = "reviewed".'}
        value={rules.signoffsText}
        onChange={rules.setSignoffsText}
      />
      <LoaderResult result={rules.result} />
      <div className="row end">
        <button id="btn-validate-custom-rules" type="button" className="btn secondary sm" disabled={nothingTyped} onClick={rules.validate}>
          Validate
        </button>
        <button id="btn-load-custom-rules" type="button" className="btn secondary sm" disabled={nothingTyped} onClick={rules.load}>
          Load rules
        </button>
      </div>
    </div>
  );
}

export function CustomRulesPanel({ meta, caseFile, onLoaded }: CustomRulesPanelProps) {
  const [open, setOpen] = useState(false);
  const rules = useCustomRules(caseFile, onLoaded);
  if (!meta) return null;
  return (
    <section className="cv-card" aria-label="Custom rule file loader">
      <ActiveRules meta={meta} open={open} onReset={rules.reset} onToggle={() => setOpen((prev) => !prev)} />
      {open ? <RulesLoader rules={rules} /> : null}
    </section>
  );
}
