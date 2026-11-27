// App-Installation (PWA): Chrome/Edge/Samsung Internet melden mit «beforeinstallprompt», dass die App
// installiert werden kann. Das Ereignis kommt früh beim Laden, deshalb wird es hier sofort beim Start
// abgefangen und aufbewahrt, bis der Benutzer auf «App installieren» tippt.

import { useEffect, useState } from 'react';

/** Das (nicht standardisierte) Installationsereignis von Chromium-Browsern */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

/** Läuft die App bereits als installierte App (eigenes Fenster statt Browser-Tab)? */
export function isRunningInstalled(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** Fängt die Installationsereignisse ab; in main.tsx einmal beim Start aufrufen */
export function initInstallCapture(target: Window = window): () => void {
  const onPrompt = (event: Event) => {
    event.preventDefault(); // eigenes Angebot statt Browser-Leiste
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  };
  const onInstalled = () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  };
  target.addEventListener('beforeinstallprompt', onPrompt);
  target.addEventListener('appinstalled', onInstalled);
  return () => {
    target.removeEventListener('beforeinstallprompt', onPrompt);
    target.removeEventListener('appinstalled', onInstalled);
  };
}

/** Öffnet den Installationsdialog des Browsers. Gibt true zurück, wenn installiert wurde. */
export async function promptInstall(): Promise<boolean> {
  const event = deferredPrompt;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  // Ein Ereignis kann nur einmal verwendet werden
  deferredPrompt = null;
  if (outcome === 'accepted') installedNow = true;
  notify();
  return outcome === 'accepted';
}

/** Nur für Tests: Zustand zurücksetzen */
export function resetInstallState(): void {
  deferredPrompt = null;
  installedNow = false;
  notify();
}

export interface InstallState {
  /** Der Browser bietet die Installation an (eigener Knopf möglich) */
  canInstall: boolean;
  /** Die App ist installiert oder läuft bereits als App */
  installed: boolean;
}

export function useInstall(): InstallState {
  const read = (): InstallState => ({
    canInstall: deferredPrompt !== null,
    installed: installedNow || isRunningInstalled(),
  });
  const [state, setState] = useState(read);
  useEffect(() => {
    const update = () => setState(read());
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
