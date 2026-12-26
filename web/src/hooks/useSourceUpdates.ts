import { useEffect, useState } from 'react';
import { subscribeLookupCache } from '../lib/api';
import { subscribePrefetchState } from '../lib/prefetch';

/** Draw again when a public source answers, fails or starts to be checked. */
export function useSourceUpdates() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const u1 = subscribeLookupCache(bump);
    const u2 = subscribePrefetchState(bump);
    return () => {
      u1();
      u2();
    };
  }, []);
}
