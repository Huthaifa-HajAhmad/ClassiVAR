import { useEffect, useState } from 'react';
import { getCachedLookup, subscribeLookupCache } from '../lib/api';
import { IconExternalLink } from './Icons';

/**
 * Says that ClinGen has its own rules for this gene (a "criteria specification", CSPEC), once that lookup found some.
 * ClassiVAR does not load them by itself, so the reader must know that the class does not follow them.
 */
export function GeneRulesNote({ gene }: { gene: string }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribeLookupCache(() => setTick((n) => n + 1)), []);

  const symbol = gene.trim().toUpperCase();
  const found = symbol ? getCachedLookup('cspec', symbol)?.response.data ?? [] : [];
  if (found.length === 0) return null;
  const url = found.find((item) => item.url)?.url;

  return (
    <div className="notice" role="note">
      <span>
        <strong>ClinGen has gene-specific rules for {symbol}.</strong> ClassiVAR does not apply them by itself: it scores
        with the rules named on this page. Compare the two before you use the class.
      </span>
      {url ? (
        <a className="inline-link t-caption" href={url} target="_blank" rel="noreferrer">
          Open the ClinGen rules for {symbol}
          <IconExternalLink size={12} />
        </a>
      ) : null}
    </div>
  );
}
