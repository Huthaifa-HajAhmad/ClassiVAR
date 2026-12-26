import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecentInputsControl } from './RecentInputsControl';

describe('RecentInputsControl', () => {
  it('says what is stored, where, and that it is off until chosen', () => {
    render(<RecentInputsControl idPrefix="variant" enabled={false} hasItems={false} onToggle={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(
      /off by default.*variant, gene and condition names.*in this browser on this device.*nothing is sent/i,
    );
  });
});
