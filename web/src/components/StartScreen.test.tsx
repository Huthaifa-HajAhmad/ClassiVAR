import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StartScreen } from './StartScreen';

describe('StartScreen', () => {
  it('names the accepted ways to write a variant beside the box', () => {
    render(<StartScreen onStartNew={vi.fn()} onOpenFile={vi.fn()} />);
    const box = screen.getByLabelText(/variant coordinate/i);
    expect(box).toHaveAttribute('placeholder', 'e.g. NM_000540.3:c.7354C>T');
    expect(box).toHaveAccessibleDescription(
      /HGVS.*position.*SPDI.*ClinVar variation \(VCV…\).*rsID.*ClinGen CA id/,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByText(/prefetch|cached|rule-file/i)).toBeNull();
  });
});
