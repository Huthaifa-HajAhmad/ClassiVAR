import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Assessment } from '../../lib/types';
import { ResultHero } from './ResultHero';

const THRESHOLDS = { likelyBenign: -6, vus: 0, likelyPathogenic: 6, pathogenic: 10 };
const STATUS = 'UNVERIFIED rules v0.19.0-draft';

function assessed(overrides: Partial<Assessment>): Assessment {
  return {
    status: STATUS,
    points: 0,
    classification: null,
    reasons: [],
    items: [],
    warnings: [],
    classMinPoints: THRESHOLDS,
    ...overrides,
  };
}

function hero(assessment: Assessment, geneDecision: 'established' | 'not_established' | 'not_decided' = 'established') {
  return render(
    <ResultHero assessment={assessment} pictureMode="column" geneDecision={geneDecision} onGoTo={vi.fn()} />,
  );
}

describe('ResultHero', () => {
  it('shows the class as the heading, the points and the rule status together', () => {
    hero(assessed({ points: 12, classification: 'Pathogenic' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Pathogenic' })).toBeInTheDocument();
    expect(document.querySelector('.result-hero-side .score')).toHaveTextContent('+12');
    expect(screen.getByText(STATUS)).toBeInTheDocument();
  });

  it('says the gene link is doubtful when that holds a pathogenic-side result at VUS', () => {
    hero(assessed({ points: 6, classification: 'Uncertain significance (VUS)' }), 'not_established');
    expect(
      screen.getByText(
        'Held at VUS because the gene–condition link is marked doubtful. The points are unchanged.',
      ),
    ).toBeInTheDocument();
  });

  it('does not blame the gene link for a VUS whose points are below the pathogenic side', () => {
    hero(assessed({ points: 2, classification: 'Uncertain significance (VUS)' }), 'not_established');
    expect(screen.queryByText(/Held at VUS/)).not.toBeInTheDocument();
  });

  it('does not mention the gene link when the link is established', () => {
    hero(assessed({ points: 6, classification: 'Uncertain significance (VUS)' }), 'established');
    expect(screen.queryByText(/Held at VUS/)).not.toBeInTheDocument();
  });

  it('states a withheld class with its reasons as an alert, and invents no class', () => {
    hero(assessed({ items: [{ code: 'PM2', points: 1, counted: true }], reasons: ['Two limits conflict.'] }));
    expect(screen.getByRole('heading', { level: 2, name: 'Class withheld' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Two limits conflict.');
    expect(screen.queryByText(/^points$/)).not.toBeInTheDocument();
  });

  it('says no class yet and points to the criteria step when nothing counts', () => {
    hero(assessed({}));
    expect(screen.getByRole('heading', { level: 2, name: 'No class yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Step 4 · Criteria' })).toBeInTheDocument();
  });
});
