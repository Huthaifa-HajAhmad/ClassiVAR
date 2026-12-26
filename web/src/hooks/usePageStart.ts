import { useEffect, useRef } from 'react';
import type { StepId } from '../lib/types';

/** Show a page from its top, with the focus on its title, so a new page is read from the start. */
export function goToPageStart(titleId: string): void {
  window.scrollTo(0, 0);
  const title = document.getElementById(titleId);
  if (!title) return;
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}

/** Move to another step and start it at its top. Editing the current step moves nothing. */
export function useStepNavigation(step: StepId, setStep: (next: StepId) => void) {
  const arriving = useRef(false);

  useEffect(() => {
    if (!arriving.current) return;
    arriving.current = false;
    goToPageStart(`page-title-${step}`);
  }, [step]);

  return (next: StepId) => {
    if (next === step) return;
    arriving.current = true;
    setStep(next);
  };
}
