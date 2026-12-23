import type { ReactNode } from 'react';
import type { ThemeMode } from '../lib/types';
import { IconDownload, IconFolderOpen, IconMoon, IconPlus, IconSun } from './Icons';
import { RuleStatusPill } from './RuleStatusPill';

interface TopBarProps {
  hasCase: boolean;
  dirty: boolean;
  status: string;
  theme: ThemeMode;
  caseTools?: ReactNode;
  onNewCase: () => void;
  onOpen: () => void;
  onSave: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  hasCase,
  dirty,
  status,
  theme,
  caseTools,
  onNewCase,
  onOpen,
  onSave,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true">
          <path
            d="M2 10 A8 8 0 0 1 18 10"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <line x1="10" y1="10" x2="15" y2="5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span>ClassiVAR</span>
        {hasCase && dirty ? (
          <span className="code-chip neutral unsaved-chip" aria-live="polite">
            Unsaved
          </span>
        ) : null}
      </div>

      {hasCase ? (
        <button id="btn-new-case" type="button" className="btn quiet sm" onClick={onNewCase}>
          <IconPlus size={14} />
          New case
        </button>
      ) : null}

      {caseTools}

      <span className="grow" />

      {!hasCase ? <RuleStatusPill status={status} /> : null}

      <button id="btn-open-case" type="button" className="btn secondary sm" onClick={onOpen}>
        <IconFolderOpen size={14} />
        Open
      </button>

      {hasCase ? (
        <button id="btn-save-case" type="button" className="btn secondary sm" onClick={onSave}>
          <IconDownload size={14} />
          Save
        </button>
      ) : null}

      <button
        id="btn-theme-toggle"
        type="button"
        className="btn quiet sm"
        onClick={onToggleTheme}
        aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
      >
        {theme === 'light' ? <IconMoon size={14} /> : <IconSun size={14} />}
        {theme === 'light' ? 'Dark' : 'Light'}
      </button>
    </header>
  );
}
