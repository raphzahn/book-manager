import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../App';
import { db } from '../db/db';

/** Rendert die ganze App auf der angegebenen Route (z. B. «/buecher») */
export function renderApp(route = '/') {
  const user = userEvent.setup();
  const result = render(
    <MemoryRouter initialEntries={[route]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  return { user, ...result };
}

/** Leert alle Tabellen der App-Datenbank (zwischen Tests aufrufen) */
export async function resetDb() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

/** Setzt navigator.storage für einen Test (jsdom kennt die API nicht) */
export function setNavigatorStorage(storage: Partial<StorageManager> | undefined) {
  Object.defineProperty(window.navigator, 'storage', { value: storage, configurable: true });
}
