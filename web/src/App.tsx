import { useRef, type ChangeEvent, type RefObject } from 'react';
import { AppNotice } from './components/AppNotice';
import { AppPage } from './components/AppPage';
import { CaseTools } from './components/CaseTools';
import { ConfirmDialog } from './components/ConfirmDialog';
import { TopBar } from './components/TopBar';
import { useCaseSession } from './hooks/useCaseSession';
import { useDiscardGuard } from './hooks/useDiscardGuard';
import { usePreferences } from './hooks/usePreferences';

const DISCARD_LABELS = {
  new: 'Discard and start new',
  open: 'Discard and open',
  start: 'Discard and go to start',
};

/** The hidden file box behind every Open button. */
function CaseFileInput({ inputRef, onSelect }: {
  inputRef: RefObject<HTMLInputElement | null>;
  onSelect: (file: File) => Promise<void>;
}) {
  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await onSelect(file);
  }

  return (
    <input
      ref={inputRef}
      id="case-file-input"
      type="file"
      accept=".json,application/json"
      className="sr-only"
      aria-label="Open ClassiVAR case JSON file"
      onChange={handleFileSelected}
    />
  );
}

export function App() {
  const app = useCaseSession();
  const preferences = usePreferences();
  const { session, dirty, engineReady, undo, redo, restore } = app;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const guard = useDiscardGuard(dirty && Boolean(session), {
    new: () => app.startNewCase(''),
    open: () => fileInputRef.current?.click(),
    start: app.closeCase,
  });

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <CaseFileInput inputRef={fileInputRef} onSelect={app.openCaseFile} />
      <TopBar
        hasCase={Boolean(session)}
        dirty={dirty}
        status={session?.assessment.status ?? app.emptyStatus}
        theme={preferences.theme}
        caseTools={
          engineReady && session ? (
            <CaseTools session={session} undo={undo} redo={redo} restore={restore} variant="inline" />
          ) : null
        }
        onHome={() => guard.request('start')}
        onNewCase={() => guard.request('new')}
        onOpen={() => guard.request('open')}
        onSave={app.saveCurrentCase}
        onToggleTheme={preferences.toggleTheme}
      />
      {engineReady && !session ? <CaseTools session={null} restore={restore} variant="banner" /> : null}
      {app.notice ? <AppNotice notice={app.notice} onDismiss={() => app.setNotice(null)} /> : null}
      <AppPage app={app} preferences={preferences} onOpenFile={() => guard.request('open')} />
      <ConfirmDialog
        open={guard.pending !== null}
        title="Discard unsaved changes?"
        body="This case has unsaved edits. Continuing will replace the current case in memory."
        confirmLabel={guard.pending ? DISCARD_LABELS[guard.pending] : ''}
        onConfirm={guard.confirm}
        onCancel={guard.cancel}
      />
    </div>
  );
}
