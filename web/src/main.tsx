import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/research.css';
import './styles/controls.css';
import './styles/workspace.css';
import './styles/interpretation.css';
import './styles/criteria-result.css';
import './styles/intake.css';
import './styles/evidence.css';
import './styles/helpers.css';
import './styles/result.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
