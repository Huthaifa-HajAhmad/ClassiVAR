import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/research.css';
import './styles/controls.css';
import './styles/workspace.css';
import './styles/interpretation.css';
import './styles/criteria-result.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
