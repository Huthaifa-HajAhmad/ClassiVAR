import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from './TopBar';

function setup() {
  render(
    <>
      <TopBar
        hasCase
        dirty={false}
        status="UNVERIFIED rules"
        theme="light"
        onHome={vi.fn()}
        onNewCase={vi.fn()}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        onToggleTheme={vi.fn()}
      />
      <main>The page</main>
    </>,
  );
  return userEvent.setup();
}

describe('the menu of the narrow header', () => {
  it('closes when the user presses the page beside it', async () => {
    const user = setup();
    const menu = screen.getByRole('button', { name: 'Menu' });
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByText('The page'));
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  it('stays open while the user works inside it, and closes with Escape', async () => {
    const user = setup();
    const menu = screen.getByRole('button', { name: 'Menu' });
    await user.click(menu);
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });
});
