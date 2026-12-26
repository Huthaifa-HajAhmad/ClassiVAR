import { useEffect, useRef, useState } from 'react';
import { AppNotice } from './components/AppNotice';
import { CaseTools } from './components/CaseTools';
import { ConfirmDialog } from './components/ConfirmDialog';
import { StartScreen } from './components/StartScreen';
import { StepBar } from './components/StepBar';
import { TopBar } from './components/TopBar';
import { WorkspaceBody } from './components/WorkspaceBody';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import { useCaseSession } from './hooks/useCaseSession';
import { useDiscardGuard } from './hooks/useDiscardGuard';
import { useStepNavigation } from './hooks/usePageStart';
import {
  readStoredCriteriaView,
  readStoredPicture,
  readStoredTheme,
  writeStoredCriteriaView,
  writeStoredPicture,
  writeStoredTheme,
} from './lib/fileIo';
import type { CriteriaViewMode, PictureMode, ThemeMode } from './lib/types';

const DISCARD_LABELS = {
  new: 'Discard and start new',
  open: 'Discard and open',
  start: 'Discard and go to start',
};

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
    closeCase,
    openCaseFile,
    saveCurrentCase,
  } = useCaseSession();

  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [pictureMode, setPictureMode] = useState<PictureMode>(readStoredPicture);
  const [criteriaView, setCriteriaView] = useState<CriteriaViewMode>(readStoredCriteriaView);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => writeStoredTheme(theme), [theme]);
  useEffect(() => writeStoredPicture(pictureMode), [pictureMode]);
  useEffect(() => writeStoredCriteriaView(criteriaView), [criteriaView]);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await openCaseFile(file);
  }

  const guard = useDiscardGuard(dirty && Boolean(session), {
    new: () => startNewCase(''),
    open: () => fileInputRef.current?.click(),
    start: closeCase,
  });
  const goTo = useStepNavigation(step, setStep);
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
        onHome={() => guard.request('start')}
        onNewCase={() => guard.request('new')}
        onOpen={() => guard.request('open')}
        onSave={saveCurrentCase}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      {engineReady && !session ? (
        <CaseTools session={null} restore={restore} variant="banner" />
      ) : null}

      {notice ? <AppNotice notice={notice} onDismiss={() => setNotice(null)} /> : null}

      {engineError ? (
        <main id="main-content" className="cv-panel page-body">
          <div className="notice warning" role="alert">
            <strong>ClassiVAR engine failed to start</strong>
            <span>{engineError}</span>
          </div>
        </main>
      ) : !engineReady ? (
        <main id="main-content" className="cv-panel page-body" aria-busy="true">
          <p className="t-body">Loading ClassiVAR rules engine…</p>
        </main>
      ) : !session ? (
        <StartScreen onStartNew={startNewCase} onOpenFile={() => guard.request('open')} />
      ) : (
        <>
          <StepBar activeStep={step} facts={facts} onSelectStep={goTo} />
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
              onGoTo={goTo}
            />
          </WorkspaceErrorBoundary>
        </>
      )}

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
