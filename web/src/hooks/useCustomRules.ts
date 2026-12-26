import { useRef, useState } from 'react';
import { errorText } from '../lib/caseSession';
import type { CaseFile } from '../lib/types';
import {
  resetCustomRules,
  resetCustomRulesForCase,
  setCustomRules,
  setCustomRulesForCase,
  validateCustomRules,
  type RulesBundle,
} from '../reviewEngine';

interface RuleFile {
  rulesToml: string;
  signoffsToml: string | null;
}

/** Best effort: the reason for going back stays on screen, also when this fails. */
function returnTo(previous: RuleFile | null) {
  try {
    if (previous) setCustomRules(previous.rulesToml, previous.signoffsToml);
    else resetCustomRules();
  } catch {
    // The engine keeps the rules it has.
  }
}

const nameOf = ({ meta }: RulesBundle) => `${meta.id} v${meta.version}`;

/** The rule file being typed, and switching the engine to it. `onLoaded` returns a text when the case refuses it. */
export function useCustomRules(caseFile: CaseFile, onLoaded: (bundle: RulesBundle) => string | null) {
  const [rulesText, setRulesText] = useState('');
  const [signoffsText, setSignoffsText] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  /** The custom rules in use; null while the built-in ones are. */
  const inUse = useRef<RuleFile | null>(null);
  const typedFile = (): RuleFile => ({ rulesToml: rulesText, signoffsToml: signoffsText.trim() || null });

  /** Shows the text that `action` returns, or the text of its error. */
  function report(action: () => string) {
    try {
      setResult({ ok: true, text: action() });
    } catch (err) {
      setResult({ ok: false, text: errorText(err, String(err)) });
    }
  }

  function switchTo(next: RuleFile | null): RulesBundle {
    const bundle = next
      ? setCustomRulesForCase(next.rulesToml, next.signoffsToml, caseFile)
      : resetCustomRulesForCase(caseFile);
    const refused = onLoaded(bundle);
    if (refused) {
      returnTo(inUse.current);
      throw new Error(refused);
    }
    inUse.current = next;
    return bundle;
  }

  return {
    rulesText,
    setRulesText,
    signoffsText,
    setSignoffsText,
    result,
    validate: () =>
      report(() => {
        const { rulesToml, signoffsToml } = typedFile();
        const checked = validateCustomRules(rulesToml, signoffsToml);
        return `Valid rule file: ${nameOf(checked)} (${checked.criteria.length} criteria, ${checked.meta.statusLabel}).`;
      }),
    load: () => report(() => `Loaded custom rules: ${nameOf(switchTo(typedFile()))}.`),
    reset: () => report(() => `Restored built-in rules: ${nameOf(switchTo(null))}.`),
  };
}
