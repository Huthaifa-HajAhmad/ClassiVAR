import { useState } from 'react';

export type DiscardingAction = 'new' | 'open' | 'start';

/** Actions that replace the case ask first when it has unsaved edits. */
export function useDiscardGuard(unsaved: boolean, actions: Record<DiscardingAction, () => void>) {
  const [pending, setPending] = useState<DiscardingAction | null>(null);

  return {
    pending,
    request: (action: DiscardingAction) => {
      if (unsaved) setPending(action);
      else actions[action]();
    },
    confirm: () => {
      setPending(null);
      if (pending) actions[pending]();
    },
    cancel: () => setPending(null),
  };
}
