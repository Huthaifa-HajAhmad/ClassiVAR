import { useRef, useState } from 'react';
import type { CaseFile } from '../../lib/types';
import {
  resetCustomRules,
  resetCustomRulesForCase,
  setCustomRules,
  setCustomRulesForCase,
  validateCustomRules,
  type RuleMeta,
  type RulesBundle,
} from '../../reviewEngine';

interface CustomRulesPanelProps {
  meta: RuleMeta | null;
  caseFile: CaseFile;
  onLoaded: (bundle: RulesBundle) => string | null;
}

export function CustomRulesPanel({ meta, caseFile, onLoaded }: CustomRulesPanelProps) {
  const [open, setOpen] = useState(false);
  const [rulesText, setRulesText] = useState('');
  const [signoffsText, setSignoffsText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeCustomRef = useRef<{ rulesToml: string; signoffsToml: string | null } | null>(null);

  if (!meta) return null;

  async function readTomlFile(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (value: string) => void,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text =
      typeof file.text === 'function'
        ? await file.text()
        : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(reader.error ?? new Error('Unable to read rule file.'));
            reader.readAsText(file);
          });
    setter(text);
    e.target.value = '';
  }

  function handleValidate() {
    try {
      const checked = validateCustomRules(rulesText, signoffsText.trim() || null);
      setError(null);
      setMessage(
        `Valid rule file: ${checked.meta.id} v${checked.meta.version} (${checked.criteria.length} criteria, ${checked.meta.statusLabel}).`,
      );
    } catch (err) {
      setMessage(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function rollbackRules(previous: { rulesToml: string; signoffsToml: string | null } | null) {
    try {
      if (previous) setCustomRules(previous.rulesToml, previous.signoffsToml);
      else resetCustomRules();
    } catch {
      // Best-effort rollback; keep the original apply error visible.
    }
  }

  function handleLoad() {
    const prev = activeCustomRef.current;
    const signoffs = signoffsText.trim() || null;
    try {
      const loaded = setCustomRulesForCase(rulesText, signoffs, caseFile);
      const applyErr = onLoaded(loaded);
      if (applyErr) {
        rollbackRules(prev);
        setMessage(null);
        setError(applyErr);
        return;
      }
      activeCustomRef.current = { rulesToml: rulesText, signoffsToml: signoffs };
      setError(null);
      setMessage(`Loaded custom rules: ${loaded.meta.id} v${loaded.meta.version}.`);
    } catch (err) {
      setMessage(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleReset() {
    const prev = activeCustomRef.current;
    try {
      const builtin = resetCustomRulesForCase(caseFile);
      const applyErr = onLoaded(builtin);
      if (applyErr) {
        rollbackRules(prev);
        setMessage(null);
        setError(applyErr);
        return;
      }
      activeCustomRef.current = null;
      setError(null);
      setMessage(`Restored built-in rules: ${builtin.meta.id} v${builtin.meta.version}.`);
    } catch (err) {
      setMessage(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <section
      className="cv-card"
      style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 14px' }}
      aria-label="Custom rule file loader"
    >
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong className="t-label">
            Active rules: {meta.id} v{meta.version}
            {meta.isCustom ? ' (custom)' : ' (built-in)'}
          </strong>
          <span className="t-caption">{meta.statusLabel}</span>
        </div>
        <div className="row" style={{ gap: '6px' }}>
          {meta.isCustom ? (
            <button
              id="btn-reset-rules"
              type="button"
              className="btn quiet sm"
              onClick={handleReset}
            >
              Reset built-in
            </button>
          ) : null}
          <button
            id="btn-toggle-custom-rules"
            type="button"
            className="btn quiet sm"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            {open ? 'Hide rules loader' : 'Custom rules…'}
          </button>
        </div>
      </div>

      {open ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p className="t-caption">
            Load a TOML rule file validated by the Rust engine against the current case before
            switching. Files marked reviewed require complete human sign-offs matching SHA-256.
          </p>
          <div className="field">
            <label htmlFor="custom-rules-file" className="t-label">
              Rule file (.toml)
            </label>
            <input
              id="custom-rules-file"
              type="file"
              accept=".toml,text/plain"
              aria-label="Upload custom rule TOML file"
              onChange={(e) => void readTomlFile(e, setRulesText)}
            />
          </div>
          <div className="field field-top">
            <label htmlFor="custom-rules-toml" className="t-label">
              Or paste TOML
            </label>
            <textarea
              id="custom-rules-toml"
              className="textarea"
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              placeholder="[meta] …"
              aria-label="Custom rule TOML content"
            />
          </div>
          <div className="field field-top">
            <label htmlFor="custom-signoffs-toml" className="t-label">
              Sign-offs (optional)
            </label>
            <textarea
              id="custom-signoffs-toml"
              className="textarea"
              value={signoffsText}
              onChange={(e) => setSignoffsText(e.target.value)}
              placeholder={'Only needed if the rule file sets status = "reviewed".'}
              aria-label="Optional rule sign-offs TOML content"
            />
          </div>
          {error ? (
            <div className="notice warning" role="alert">
              {error}
            </div>
          ) : null}
          {message ? (
            <div className="notice" role="status">
              {message}
            </div>
          ) : null}
          <div className="row" style={{ justifyContent: 'flex-end', gap: '8px' }}>
            <button
              id="btn-validate-custom-rules"
              type="button"
              className="btn secondary sm"
              disabled={!rulesText.trim()}
              onClick={handleValidate}
            >
              Validate
            </button>
            <button
              id="btn-load-custom-rules"
              type="button"
              className="btn primary sm"
              disabled={!rulesText.trim()}
              onClick={handleLoad}
            >
              Load rules
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
