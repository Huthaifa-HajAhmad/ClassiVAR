import { useEffect, useRef, useState } from 'react';
import { CaseTools } from './components/CaseTools';
import { ConfirmDialog } from './components/ConfirmDialog';
import { StartScreen } from './components/StartScreen';
import { StepBar } from './components/StepBar';
import { TopBar } from './components/TopBar';
import { WorkspaceBody } from './components/WorkspaceBody';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import { useCaseSession } from './hooks/useCaseSession';
import {
  readStoredCriteriaView,
  readStoredPicture,
  readStoredTheme,
  writeStoredCriteriaView,
  writeStoredPicture,
  writeStoredTheme,
} from './lib/fileIo';
import type { CriteriaViewMode, PictureMode, ThemeMode } from './lib/types';

export function App() {
  const {
    generation, undo, redo, restore,
    engineReady,
    engineError,
    criteriaList,
    emptyStatus,
    session,
    step,
    setStep,
    dirty,
    notice,
    setNotice,
    facts,
    commitCase,
    startNewCase,
    openCaseFile,
    saveCurrentCase,
  } = useCaseSession();

  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [pictureMode, setPictureMode] = useState<PictureMode>(readStoredPicture);
  const [criteriaView, setCriteriaView] = useState<CriteriaViewMode>(readStoredCriteriaView);
  const [pendingAction, setPendingAction] = useState<'new' | 'open' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => writeStoredTheme(theme), [theme]);
  useEffect(() => writeStoredPicture(pictureMode), [pictureMode]);
  useEffect(() => writeStoredCriteriaView(criteriaView), [criteriaView]);

  function requestNewCase() {
    if (dirty && session) setPendingAction('new');
    else startNewCase('');
  }

  function requestOpenFile() {
    if (dirty && session) setPendingAction('open');
    else fileInputRef.current?.click();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await openCaseFile(file);
  }

  function confirmDiscard() {
    const action = pendingAction;
    setPendingAction(null);
    if (action === 'new') startNewCase('');
    else if (action === 'open') fileInputRef.current?.click();
  }

  const currentStatus = session?.assessment.status ?? emptyStatus;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <input
        ref={fileInputRef}
        id="case-file-input"
        type="file"
        accept=".json,application/json"
        className="sr-only"
        aria-label="Open ClassiVAR case JSON file"
        onChange={handleFileSelected}
      />

      <TopBar
        hasCase={Boolean(session)}
        dirty={dirty}
        status={currentStatus}
        theme={theme}
        caseTools={
          engineReady && session ? (
            <CaseTools session={session} undo={undo} redo={redo} restore={restore} variant="inline" />
          ) : null
        }
        onNewCase={requestNewCase}
        onOpen={requestOpenFile}
        onSave={saveCurrentCase}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      {engineReady && !session ? (
        <CaseTools session={null} restore={restore} variant="banner" />
      ) : null}

      {notice ? (
        <div
          className={`notice ${notice.kind}`}
          role={notice.kind === 'warning' ? 'alert' : 'status'}
        >
          <div className="notice-row">
            <span>{notice.text}</span>
            <button
              id="btn-dismiss-notice"
              type="button"
              className="btn quiet sm"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {engineError ? (
        <main id="main-content" className="cv-panel" style={{ padding: '24px' }}>
          <div className="notice warning" role="alert">
            <strong>ClassiVAR engine failed to start</strong>
            <span>{engineError}</span>
          </div>
        </main>
      ) : !engineReady ? (
        <main id="main-content" className="cv-panel" style={{ padding: '24px' }} aria-busy="true">
          <p className="t-body">Loading ClassiVAR rules engine…</p>
        </main>
      ) : !session ? (
        <StartScreen
          criteriaView={criteriaView}
          criteriaCount={criteriaList.length || 28}
          onChangeCriteriaView={setCriteriaView}
          onStartNew={startNewCase}
          onOpenFile={requestOpenFile}
        />
      ) : (
        <>
          <StepBar activeStep={step} facts={facts} onSelectStep={setStep} />
          <WorkspaceErrorBoundary key={generation}>
            <WorkspaceBody
              step={step}
              caseFile={session.caseFile}
              assessment={session.assessment}
              criteriaList={criteriaList}
              pictureMode={pictureMode}
              criteriaView={criteriaView}
              onChangeCriteriaView={setCriteriaView}
              onChangePictureMode={setPictureMode}
              onTryChange={commitCase}
              onSave={saveCurrentCase}
              onGoTo={setStep}
            />
          </WorkspaceErrorBoundary>
        </>
      )}

      <ConfirmDialog
        open={pendingAction !== null}
        title="Discard unsaved changes?"
        body="This case has unsaved edits. Continuing will replace the current case in memory."
        confirmLabel={pendingAction === 'open' ? 'Discard and open' : 'Discard and start new'}
        onConfirm={confirmDiscard}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}

export default App;
