import { useState } from 'react';
import { promptInstall, useInstall } from '../lib/install';
import { buttonClass } from './ui';
import { CHANNEL, storageKey } from '../lib/channel';

const DISMISS_KEY = storageKey('install-hint-dismissed', CHANNEL);

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // Ohne Speicher erscheint der Hinweis beim nächsten Start wieder – kein Problem
  }
}

/** Hinweis auf der Startseite: nur, wenn der Browser die Installation anbietet */
export function InstallHint() {
  const { canInstall, installed } = useInstall();
  const [dismissed, setDismissed] = useState(readDismissed);

  if (!canInstall || installed || dismissed) return null;

  return (
    <aside aria-label="App installieren" className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">Als App installieren</p>
        <p className="text-stone-600 dark:text-stone-400">Eigenes Icon auf dem Startbildschirm, auch offline.</p>
      </div>
      <button type="button" onClick={() => void promptInstall()} className={`${buttonClass.primary} shrink-0`}>
        Installieren
      </button>
      <button
        type="button"
        onClick={() => {
          writeDismissed();
          setDismissed(true);
        }}
        aria-label="Hinweis ausblenden"
        className="shrink-0 rounded-lg px-2 py-1 text-stone-500 hover:bg-amber-100 dark:hover:bg-amber-900"
      >
        ✕
      </button>
    </aside>
  );
}

/** Bereich in den Einstellungen: Knopf, Erfolgsmeldung oder Anleitung je nach Browser */
export function InstallSection() {
  const { canInstall, installed } = useInstall();

  if (installed) {
    return <p className="text-sm">✓ Die App ist installiert.</p>;
  }

  if (canInstall) {
    return (
      <>
        <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
          Legt die App mit eigenem Icon auf den Startbildschirm. Sie startet dann wie eine normale App, auch offline.
        </p>
        <button type="button" onClick={() => void promptInstall()} className={`${buttonClass.primary} w-full`}>
          App installieren
        </button>
      </>
    );
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="text-stone-500 dark:text-stone-400">Dein Browser bietet keinen Installations-Knopf an. So geht es von Hand:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Chrome (Android):</strong> Menü ⋮ → «App installieren» bzw. «Zum Startbildschirm hinzufügen» → «Installieren»</li>
        <li><strong>Samsung Internet:</strong> Menü ≡ → «Seite hinzufügen zu» → «Startbildschirm»</li>
        <li><strong>Firefox (Android):</strong> Menü ⋮ → «Installieren»</li>
        <li><strong>Safari (iPhone):</strong> Teilen-Symbol → «Zum Home-Bildschirm»</li>
      </ul>
    </div>
  );
}
