import type { ReactNode } from 'react';
import { useMenu } from '../hooks/useMenu';
import type { ThemeMode } from '../lib/types';
import { IconDownload, IconFolderOpen, IconMoon, IconPlus, IconSun } from './Icons';
import { RuleStatusPill } from './RuleStatusPill';

interface TopBarProps {
  hasCase: boolean;
  dirty: boolean;
  status: string;
  theme: ThemeMode;
  caseTools?: ReactNode;
  onHome: () => void;
  onNewCase: () => void;
  onOpen: () => void;
  onSave: () => void;
  onToggleTheme: () => void;
}

function BrandMark() {
  return (
    <>
      <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true">
        <path d="M2 10 A8 8 0 0 1 18 10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <line x1="10" y1="10" x2="15" y2="5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>ClassiVAR</span>
    </>
  );
}

function Brand({ hasCase, dirty, onHome }: Pick<TopBarProps, 'hasCase' | 'dirty' | 'onHome'>) {
  if (!hasCase) {
    return (
      <div className="brand">
        <BrandMark />
      </div>
    );
  }
  return (
    <div className="brand">
      <button id="btn-brand-home" type="button" className="brand brand-home" aria-label="ClassiVAR, back to start" onClick={onHome}>
        <BrandMark />
      </button>
      {dirty ? (
        <span className="code-chip words neutral unsaved-chip" aria-live="polite">
          Unsaved
        </span>
      ) : null}
    </div>
  );
}

function ThemeButton({ theme, onToggleTheme }: Pick<TopBarProps, 'theme' | 'onToggleTheme'>) {
  return (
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
  );
}

/** Save, and the button that unfolds the rest of the header on a narrow screen. */
function SaveAndMenu({ menu, onSave }: Pick<TopBarProps, 'onSave'> & { menu: ReturnType<typeof useMenu> }) {
  return (
    <>
      <button id="btn-save-case" type="button" className="btn secondary sm topbar-save" onClick={onSave}>
        <IconDownload size={14} />
        Save
      </button>
      <button
        id="btn-topbar-menu"
        ref={menu.buttonRef}
        type="button"
        className="btn secondary sm topbar-menu-btn"
        aria-expanded={menu.open}
        aria-controls="topbar-menu"
        onClick={menu.toggle}
      >
        Menu
      </button>
    </>
  );
}

export function TopBar(props: TopBarProps) {
  const { hasCase, status, caseTools, onNewCase, onOpen, onSave } = props;
  const menu = useMenu();

  function choose(action: () => void) {
    menu.close();
    action();
  }

  return (
    <header ref={menu.areaRef} className="topbar">
      <Brand hasCase={hasCase} dirty={props.dirty} onHome={props.onHome} />

      {/* On a narrow screen with a case open, these fold behind the Menu button. */}
      <div id="topbar-menu" className={`topbar-menu${hasCase ? ' folds' : ''}${menu.open ? ' is-open' : ''}`}>
        {hasCase ? (
          <button id="btn-new-case" type="button" className="btn quiet sm" onClick={() => choose(onNewCase)}>
            <IconPlus size={14} />
            New case
          </button>
        ) : null}
        {caseTools}
        <span className="grow" />
        {!hasCase ? <RuleStatusPill status={status} /> : null}
        <button id="btn-open-case" type="button" className="btn secondary sm" onClick={() => choose(onOpen)}>
          <IconFolderOpen size={14} />
          Open
        </button>
        <ThemeButton theme={props.theme} onToggleTheme={props.onToggleTheme} />
      </div>

      {hasCase ? <SaveAndMenu menu={menu} onSave={onSave} /> : null}
    </header>
  );
}
