import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as prefetch from '../lib/prefetch';
import type { Assessment } from '../lib/types';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { ResultPanel } from './ResultPanel';

const NOTHING_COUNTED: Assessment = {
  status: 'UNVERIFIED rules v0.19.0-draft',
  points: 0,
  classification: null,
  reasons: [],
  items: [],
  warnings: [],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

function showWith(readyCount: number, failedCount: number) {
  vi.spyOn(prefetch, 'readCachedStepContext').mockReturnValue({
    ...prefetch.readCachedStepContext(REAL_RYR1_CASE),
    readyCount,
    failedCount,
    loadingCount: 0,
    totalEligible: 9,
  });
  render(<ResultPanel caseFile={REAL_RYR1_CASE} assessment={NOTHING_COUNTED} pictureMode="dial" onOpenResult={vi.fn()} />);
}

describe('ResultPanel readiness list', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ticks only what is ready and names failures', () => {
    showWith(4, 2);
    const sources = screen.getByText('4 of 9 public sources checked · 2 failed');
    expect(sources).not.toHaveClass('ready');
    expect(sources.querySelector('[data-mark="open"]')).not.toBeNull();
    expect(screen.getByText(/^Identity:/).querySelector('[data-mark="done"]')).not.toBeNull();
  });

  it('ticks the sources once every one is checked', () => {
    showWith(9, 0);
    expect(screen.getByText('9 of 9 public sources checked')).toHaveClass('ready');
  });
});
