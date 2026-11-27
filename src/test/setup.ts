// Gemeinsames Test-Setup
import 'fake-indexeddb/auto'; // IndexedDB für Dexie in Node und jsdom
import '@testing-library/jest-dom/vitest'; // Matcher wie toBeInTheDocument()
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

// jsdom kennt kein Scrollen; als Platzhalter, den Tests beobachten können
if (typeof window !== 'undefined') {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
}
