import { Component, type ErrorInfo, type ReactNode } from 'react';

interface WorkspaceErrorBoundaryProps {
  children: ReactNode;
}

interface WorkspaceErrorBoundaryState {
  message: string | null;
}

export class WorkspaceErrorBoundary extends Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  state: WorkspaceErrorBoundaryState = { message: null };

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return { message: error.message || 'An unexpected rendering error occurred.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is surfaced in the fallback UI; avoid logging case content.
  }

  render() {
    if (this.state.message) {
      return (
        <main id="main-content" className="cv-panel" style={{ padding: '24px' }}>
          <div className="notice warning" role="alert">
            <strong>This view hit an unexpected error</strong>
            <span>{this.state.message}</span>
            <div className="row">
              <button
                id="btn-reset-error-boundary"
                type="button"
                className="btn secondary sm"
                onClick={() => this.setState({ message: null })}
              >
                Try rendering again
              </button>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
