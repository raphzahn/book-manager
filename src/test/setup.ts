// Gemeinsames Test-Setup
import 'fake-indexeddb/auto'; // IndexedDB für Dexie in Node und jsdom
import '@testing-library/jest-dom/vitest'; // Matcher wie toBeInTheDocument()
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
