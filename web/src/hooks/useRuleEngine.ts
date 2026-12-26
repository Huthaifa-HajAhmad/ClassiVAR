import { useEffect, useState } from 'react';
import { assess, criteria, initEngine, newCase } from '../engine';
import { errorText } from '../lib/caseSession';
import type { Criterion } from '../lib/types';

/** Starts the compiled rule engine once, and holds the criteria of the rules it uses. */
export function useRuleEngine() {
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [criteriaList, setCriteriaList] = useState<Criterion[]>([]);
  const [emptyStatus, setEmptyStatus] = useState('UNVERIFIED rules');

  useEffect(() => {
    let active = true;
    initEngine()
      .then(() => {
        if (!active) return;
        const loadedCriteria = criteria();
        const freshAssessment = assess(newCase());
        setCriteriaList(loadedCriteria);
        setEmptyStatus(freshAssessment.status);
        setEngineReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setEngineError(errorText(err, 'The ClassiVAR rule engine failed to initialize.'));
      });
    return () => {
      active = false;
    };
  }, []);

  return { engineReady, engineError, criteriaList, emptyStatus, reloadCriteria: () => setCriteriaList(criteria()) };
}
