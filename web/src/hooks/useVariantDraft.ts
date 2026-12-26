import { useEffect, useRef, useState } from 'react';
import type { CaseFile, GenomeBuild, LookupItem, VariantIdentity } from '../lib/types';

/** A change that waits for the curator's yes, because it removes something from the case. */
export interface PendingSwitch {
  kind: 'switch' | 'clear_identity';
  variant: string;
  identity: VariantIdentity | null;
  build?: GenomeBuild;
  label: string;
}

interface RetrievedSet {
  source: string;
  fetchedOn: string;
  items: LookupItem[];
}

const variantOf = (file: CaseFile) => ({ variant: file.variant, allele: file.identity?.allele_id ?? null });

/** What the variant page holds beside the case: the text being typed, the build, and what a lookup returned. */
export function useVariantDraft(caseFile: CaseFile) {
  const [text, setText] = useState(caseFile.variant);
  const [build, setBuild] = useState<GenomeBuild | undefined>(undefined);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [retrieved, setRetrieved] = useState<RetrievedSet | null>(null);
  const [pending, setPending] = useState<PendingSwitch | null>(null);
  /** The variant this page itself put in the case. Any other change came from outside and resets the page. */
  const own = useRef(variantOf(caseFile));
  const { variant, allele } = variantOf(caseFile);

  useEffect(() => {
    if (variant === own.current.variant && allele === own.current.allele) return;
    own.current = { variant, allele };
    setText(variant);
    setRetrieved(null);
    setPending(null);
  }, [variant, allele]);

  return {
    text, setText,
    build, setBuild,
    feedback, setFeedback,
    retrieved, setRetrieved,
    pending, setPending,
    markOwnChange: (file: CaseFile) => {
      own.current = variantOf(file);
    },
  };
}
