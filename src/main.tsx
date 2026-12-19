import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initInstallCapture } from './lib/install';
import { betaRedirectTarget, CHANNEL } from './lib/channel';
import './index.css';

// Installationsangebot des Browsers früh abfangen (kommt oft vor dem ersten Rendern)
initInstallCapture();

if (CHANNEL === 'beta') document.title = 'Book Manager Beta';

// Wer die Beta gewählt hat, landet beim Öffnen der stabilen Version direkt in der Beta
void betaRedirectTarget().then((target) => {
  if (target) {
    window.location.replace(target);
    return;
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
