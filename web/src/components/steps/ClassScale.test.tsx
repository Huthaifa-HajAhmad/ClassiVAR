import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Assessment } from '../../lib/types';
import { ClassScale } from './ClassScale';

const THRESHOLDS = { likelyBenign: -6, vus: 0, likelyPathogenic: 6, pathogenic: 10 };

function assessed(points: number, classification: string | null): Assessment {
  return {
    status: 'UNVERIFIED rules',
    points,
    classification,
    reasons: [],
    items: [],
    warnings: [],
    classMinPoints: THRESHOLDS,
  };
}

describe('ClassScale', () => {
  it('lists the five classes with the limit the engine gives for each', () => {
    render(<ClassScale assessment={assessed(12, 'Pathogenic')} />);
    const scale = screen.getByRole('list', { name: 'Class limits' });
    const items = within(scale).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[3]).toHaveTextContent('Likely pathogenic from +6');
    expect(items[4]).toHaveTextContent('Pathogenic from +10');
    expect(items[0]).toHaveTextContent('Benign below −6');
  });

  it('marks the current class in words and with aria-current', () => {
    render(<ClassScale assessment={assessed(7, 'Likely pathogenic')} />);
    const items = screen.getAllByRole('listitem');
    expect(items[3]).toHaveAttribute('aria-current', 'true');
    expect(items[3]).toHaveTextContent('Current class');
    expect(items.filter((item) => item.hasAttribute('aria-current'))).toHaveLength(1);
  });

  it('says how many points reach the next class up and the next class down, in whole points', () => {
    render(<ClassScale assessment={assessed(4, 'Uncertain significance (VUS)')} />);
    expect(screen.getByText('2 more points would give Likely pathogenic.')).toBeInTheDocument();
    expect(screen.getByText('5 fewer points would give Likely benign.')).toBeInTheDocument();
  });

  it('shows no distance above the top class', () => {
    render(<ClassScale assessment={assessed(12, 'Pathogenic')} />);
    expect(screen.queryByText(/more points? would give/)).not.toBeInTheDocument();
  });

  it('marks where the points reach when a doubtful gene link holds the class lower, and gives no distance', () => {
    render(<ClassScale assessment={assessed(12, 'Uncertain significance (VUS)')} />);
    const items = screen.getAllByRole('listitem');
    expect(items[2]).toHaveTextContent('Current class');
    expect(items[4]).toHaveTextContent('Points reach here');
    expect(screen.getByText('The points alone would give Pathogenic.')).toBeInTheDocument();
    expect(screen.queryByText(/points? would give Likely/)).not.toBeInTheDocument();
  });

  it('is absent when there is no class to place on the scale', () => {
    render(<ClassScale assessment={assessed(0, null)} />);
    expect(screen.queryByRole('list', { name: 'Class limits' })).not.toBeInTheDocument();
  });
});
