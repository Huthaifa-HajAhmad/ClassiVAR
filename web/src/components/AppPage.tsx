import type { useCaseSession } from '../hooks/useCaseSession';
import { useStepNavigation } from '../hooks/usePageStart';
import type { usePreferences } from '../hooks/usePreferences';
import { StartScreen } from './StartScreen';
import { StepBar } from './StepBar';
import { WorkspaceBody } from './WorkspaceBody';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';

interface AppPageProps {
  app: ReturnType<typeof useCaseSession>;
  preferences: ReturnType<typeof usePreferences>;
  onOpenFile: () => void;
}

function EngineFailure({ message }: { message: string }) {
  return (
    <main id="main-content" className="cv-panel page-body">
      <div className="notice warning" role="alert">
        <strong>ClassiVAR engine failed to start</strong>
        <span>{message}</span>
      </div>
    </main>
  );
}

function EngineLoading() {
  return (
    <main id="main-content" className="cv-panel page-body" aria-busy="true">
      <p className="t-body">Loading ClassiVAR rules engine…</p>
    </main>
  );
}

/** What fills the window below the header: a message about the engine, the start screen or the open case. */
export function AppPage({ app, preferences, onOpenFile }: AppPageProps) {
  const { session, step } = app;
  const goTo = useStepNavigation(step, app.setStep);

  if (app.engineError) return <EngineFailure message={app.engineError} />;
  if (!app.engineReady) return <EngineLoading />;
  if (!session) return <StartScreen onStartNew={app.startNewCase} onOpenFile={onOpenFile} />;
  return (
    <>
      <StepBar activeStep={step} facts={app.facts} onSelectStep={goTo} />
      <WorkspaceErrorBoundary key={app.generation}>
        <WorkspaceBody
          step={step}
          caseFile={session.caseFile}
          assessment={session.assessment}
          criteriaList={app.criteriaList}
          pictureMode={preferences.pictureMode}
          criteriaView={preferences.criteriaView}
          onChangeCriteriaView={preferences.setCriteriaView}
          onChangePictureMode={preferences.setPictureMode}
          onTryChange={app.commitCase}
          onSave={app.saveCurrentCase}
          onGoTo={goTo}
        />
      </WorkspaceErrorBoundary>
    </>
  );
}
