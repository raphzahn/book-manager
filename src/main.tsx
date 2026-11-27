import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initInstallCapture } from './lib/install';
import './index.css';

// Installationsangebot des Browsers früh abfangen (kommt oft vor dem ersten Rendern)
initInstallCapture();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
