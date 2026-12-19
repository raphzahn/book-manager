// @vitest-environment jsdom
// Beta-Version: Diese Datei läuft so, als wäre die App als Beta gebaut (eigene Datenbank «book-manager-beta»).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../lib/channel', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/channel')>()), CHANNEL: 'beta' }));

import { BetaBadge, BetaWelcome, COPY_OFFERED_KEY, ChannelSection } from './ChannelSection';
import { BETA_DB_NAME, CHANNEL_PREFERENCE_KEY, STABLE_DB_NAME } from '../lib/channel';
import { BookDatabase, createEntity, db } from '../db/db';
import { rememberBackup } from '../lib/backupFile';
import { initInstallCapture, resetInstallState } from '../lib/install';
import { InstallHint } from './InstallApp';
import { renderApp, resetDb } from '../test/render';
import type { Series, Work } from '../db/types';

const stable = new BookDatabase(STABLE_DB_NAME);
const work = (title: string) => createEntity<Work>({ title, authors: [], year: null, notes: '' });
const series = (name: string) => createEntity<Series>({ name, authors: [], totalVolumes: null, status: 'ongoing', notes: '' });
const titles = async (database: BookDatabase) => (await database.works.toArray()).map((w) => w.title).sort();

beforeEach(async () => {
  await resetDb();
  await Promise.all(stable.tables.map((t) => t.clear()));
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Löscht die stabile Datenbank ganz (danach mit restoreStable() wieder öffnen) */
async function deleteStable() {
  stable.close();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(STABLE_DB_NAME);
    request.onsuccess = () => resolve();
  });
}
const restoreStable = () => stable.open();

async function stableHas(books: string[], seriesNames: string[] = []) {
  await stable.works.bulkAdd(books.map(work));
  await stable.series.bulkAdd(seriesNames.map(series));
}

describe('Beta-Build', () => {
  it('nutzt eine eigene Datenbank', () => {
    expect(db.name).toBe(BETA_DB_NAME);
  });

  it('merkt sich das letzte Backup und den Installationshinweis getrennt von der stabilen Version', async () => {
    rememberBackup(new Date('2026-12-19T10:00:00.000Z'));
    expect(localStorage.getItem('beta:last-backup-at')).toBe('2026-12-19T10:00:00.000Z');
    expect(localStorage.getItem('last-backup-at')).toBeNull();

    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    const stop = initInstallCapture();
    const user = userEvent.setup();
    render(<InstallHint />);
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(),
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    act(() => {
      window.dispatchEvent(offer);
    });
    await user.click(await screen.findByRole('button', { name: 'Hinweis ausblenden' }));
    stop();
    resetInstallState();
    expect(localStorage.getItem('beta:install-hint-dismissed')).toBe('1');
    expect(localStorage.getItem('install-hint-dismissed')).toBeNull();
  });
});

describe('Erster Start der Beta', () => {
  it('bietet an, die Sammlung der stabilen Version zu übernehmen, und kopiert sie', async () => {
    await stableHas(['Kinder des Nebels', 'Der Hobbit'], ['Die Nebelgeborenen']);
    const user = userEvent.setup();
    render(<BetaWelcome />);

    const dialog = await screen.findByRole('alertdialog', { name: 'Sammlung übernehmen?' });
    expect(dialog).toHaveAccessibleDescription(
      'Willkommen in der Beta-Version! Sie hat eigene Daten. Soll deine Sammlung aus der stabilen Version (2 Bücher, 1 Serie) hierher kopiert werden? Was du in der Beta änderst, wirkt sich nicht auf die stabile Version aus.',
    );
    expect(within(dialog).getByRole('button', { name: 'Leer starten' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('✓ Sammlung übernommen: 2 Bücher, 1 Serie.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await titles(db)).toEqual(['Der Hobbit', 'Kinder des Nebels']);
    expect(localStorage.getItem(COPY_OFFERED_KEY)).toBe('1');

    await user.click(screen.getByRole('button', { name: 'Schliessen' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('startet leer, wenn man ablehnt, und fragt danach nicht mehr', async () => {
    await stableHas(['Der Hobbit']);
    const user = userEvent.setup();
    const { unmount } = render(<BetaWelcome />);
    await user.click(await screen.findByRole('button', { name: 'Leer starten' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await db.works.count()).toBe(0);
    expect(localStorage.getItem(COPY_OFFERED_KEY)).toBe('1');

    unmount();
    render(<BetaWelcome />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('fragt nicht, wenn die Beta schon Daten hat', async () => {
    await stableHas(['Der Hobbit']);
    await db.works.add(work('Schon da'));
    render(<BetaWelcome />);
    await waitFor(() => expect(localStorage.getItem(COPY_OFFERED_KEY)).toBe('1'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('fragt nicht, wenn die stabile Version leer ist', async () => {
    render(<BetaWelcome />);
    await waitFor(() => expect(localStorage.getItem(COPY_OFFERED_KEY)).toBe('1'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('meldet eine gescheiterte Übernahme und lässt die Beta leer', async () => {
    await stable.works.add({ ...work('x'), title: undefined } as unknown as Work);
    const user = userEvent.setup();
    render(<BetaWelcome />);
    await user.click(await screen.findByRole('button', { name: 'Übernehmen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Die Übernahme ist fehlgeschlagen. Du kannst es in den Einstellungen erneut versuchen.',
    );
    expect(await db.works.count()).toBe(0);
  });

  it('schliesst das Popup still, wenn die stabile Version inzwischen verschwunden ist', async () => {
    await stableHas(['Der Hobbit']);
    const user = userEvent.setup();
    render(<BetaWelcome />);
    const accept = await screen.findByRole('button', { name: 'Übernehmen' });
    await deleteStable();
    await user.click(accept);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await restoreStable();
  });

  it('funktioniert ohne Speicher und fragt dann bei jedem Start erneut', async () => {
    await stableHas(['Der Hobbit']);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    const user = userEvent.setup();
    render(<BetaWelcome />);
    await user.click(await screen.findByRole('button', { name: 'Leer starten' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('zeigt nichts mehr an, wenn die Seite vor dem Ergebnis verlassen wird', async () => {
    await stableHas(['Der Hobbit']);
    const errors = vi.spyOn(console, 'error');
    const { unmount } = render(<BetaWelcome />);
    unmount();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });

  it('startet still leer, wenn die stabile Version nicht lesbar ist', async () => {
    await stableHas(['Der Hobbit']);
    vi.spyOn(db.works, 'filter').mockImplementation(() => {
      throw new Error('kaputt');
    });
    render(<BetaWelcome />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

function renderSection(currentBooks = 0, currentSeries = 0) {
  const navigate = vi.fn();
  const user = userEvent.setup();
  render(<ChannelSection currentBooks={currentBooks} currentSeries={currentSeries} base="/book-manager/beta/" navigate={navigate} />);
  return { navigate, user };
}

describe('Einstellungen der Beta', () => {
  it('weist vor dem Zurückwechseln darauf hin, dass Änderungen in der Beta bleiben', () => {
    renderSection();
    expect(screen.getByText(/bleibt beim Zurückwechseln hier/)).toHaveTextContent(/Backup speichern und es in der stabilen Version wiederherstellen/);
  });

  it('wechselt zurück zur stabilen Version und vergisst die Wahl der Beta', async () => {
    localStorage.setItem(CHANNEL_PREFERENCE_KEY, 'beta');
    const { navigate, user } = renderSection();
    expect(screen.getByText(/Du nutzt die Beta-Version mit eigenen Daten/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Zurück zur stabilen Version' }));
    expect(navigate).toHaveBeenCalledWith('/book-manager/');
    expect(localStorage.getItem(CHANNEL_PREFERENCE_KEY)).toBeNull();
  });

  it('ersetzt die Beta-Daten erst nach Bestätigung im Popup', async () => {
    await stableHas(['Aus Stabil 1', 'Aus Stabil 2']);
    await db.works.add(work('Nur Beta'));
    const { user } = renderSection(1, 0);

    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Daten der Beta ersetzen?' });
    expect(dialog).toHaveAccessibleDescription(
      'Die Daten der Beta (1 Buch, 0 Serien) werden durch die Sammlung der stabilen Version (2 Bücher, 0 Serien) ersetzt. Das kann nicht rückgängig gemacht werden.',
    );
    expect(await titles(db)).toEqual(['Nur Beta']);

    await user.click(within(dialog).getByRole('button', { name: 'Ersetzen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('✓ Sammlung übernommen: 2 Bücher, 0 Serien.');
    expect(await titles(db)).toEqual(['Aus Stabil 1', 'Aus Stabil 2']);
  });

  it('ändert nichts, wenn abgebrochen wird', async () => {
    await stableHas(['Aus Stabil']);
    await db.works.add(work('Nur Beta'));
    const { user } = renderSection(1, 0);
    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    await user.click(await screen.findByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await titles(db)).toEqual(['Nur Beta']);
  });

  it('meldet, wenn die stabile Version nichts zum Übernehmen hat', async () => {
    const { user } = renderSection();
    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die stabile Version hat keine Bücher und Serien');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('meldet, wenn die stabile Version nicht gelesen werden kann', async () => {
    await deleteStable();
    await new Promise<void>((resolve) => {
      const request = indexedDB.open(STABLE_DB_NAME, 10);
      request.onupgradeneeded = () => request.result.createObjectStore('works', { keyPath: 'id' });
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
    const { user } = renderSection();
    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Daten der stabilen Version konnten nicht gelesen werden.');
    await deleteStable();
    await restoreStable();
  });

  it('schliesst das Popup still, wenn die stabile Version vor dem Ersetzen verschwindet', async () => {
    await stableHas(['Aus Stabil']);
    await db.works.add(work('Nur Beta'));
    const { user } = renderSection(1, 0);
    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    const replace = await screen.findByRole('button', { name: 'Ersetzen' });
    await deleteStable();
    await user.click(replace);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(await titles(db)).toEqual(['Nur Beta']);
    await restoreStable();
  });

  it('meldet eine gescheiterte Übernahme und lässt die Beta unverändert', async () => {
    await stable.works.add({ ...work('x'), title: undefined } as unknown as Work);
    await db.works.add(work('Nur Beta'));
    const { user } = renderSection(1, 0);
    await user.click(screen.getByRole('button', { name: 'Sammlung erneut übernehmen …' }));
    await user.click(await screen.findByRole('button', { name: 'Ersetzen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Übernahme ist fehlgeschlagen. Die Daten der Beta sind unverändert.');
    expect(await titles(db)).toEqual(['Nur Beta']);
  });
});

describe('Beta in der App', () => {
  it('zeigt über jeder Seite ein BETA-Schild mit Version', () => {
    renderApp('/');
    expect(screen.getByText('BETA')).toHaveTextContent(`BETA · Version ${__APP_VERSION__}`);
  });

  it('zeigt in den Einstellungen die Version mit «(Beta)» und die Steuerung der Beta', async () => {
    renderApp('/einstellungen');
    expect(screen.getByText(`${__APP_VERSION__} (Beta)`)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Zurück zur stabilen Version' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zur Beta-Version wechseln' })).not.toBeInTheDocument();
  });

  it('bietet beim ersten Start die Übernahme an', async () => {
    await stableHas(['Der Hobbit']);
    renderApp('/');
    expect(await screen.findByRole('alertdialog', { name: 'Sammlung übernehmen?' })).toBeInTheDocument();
  });

  it('BetaBadge zeigt ohne Beta nichts', () => {
    const { container } = render(<BetaBadge channel="stable" />);
    expect(container).toBeEmptyDOMElement();
  });
});
