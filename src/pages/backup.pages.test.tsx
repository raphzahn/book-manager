// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { db } from '../db/db';
import { exportAllData } from '../db/backup';
import { createBook, listBooks } from '../db/books';
import { addToSeries, createSeries } from '../db/series';
import { createBackup, parseBackup, serializeBackup } from '../domain/backup';

const book = (title: string) => ({ title, authors: [], year: null, isbn: null, publisher: '', format: '', owned: true, notes: '' });
const main = () => within(screen.getByRole('main'));
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Fängt den Download ab und liefert die gespeicherte Datei */
let downloaded: File | null;

beforeEach(async () => {
  await resetDb();
  localStorage.clear();
  downloaded = null;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    downloaded = blob as File;
    return 'blob:backup';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
});

/** Ein Backup mit zwei Büchern in einer Serie als Datei */
async function backupFileWithTwoBooks() {
  const id = await createSeries({ name: 'Die Nebelgeborenen', authors: [], totalVolumes: 7, status: 'completed', notes: '' });
  await addToSeries(id, await createBook(book('Kinder des Nebels')), '1');
  await addToSeries(id, await createBook(book('Krieger des Feuers')), '2');
  const backup = createBackup(await exportAllData(), '1.0.0', new Date('2026-11-28T10:00:00.000Z'));
  await Promise.all(db.tables.map((t) => t.clear()));
  return new File([serializeBackup(backup)], 'buecher-2026-11-28.bookbackup', { type: 'application/json' });
}

describe('Backup speichern', () => {
  it('speichert alle Daten als .bookbackup-Datei und merkt sich das Datum', async () => {
    await createBook(book('Der Hobbit'));
    const { user } = renderApp('/einstellungen');
    expect(await main().findByText('Noch kein Backup auf diesem Gerät gespeichert.')).toBeInTheDocument();

    await user.click(main().getByRole('button', { name: 'Als Datei speichern' }));

    expect(downloaded!.name).toMatch(/^buecher-\d{4}-\d{2}-\d{2}\.bookbackup$/);
    const parsed = parseBackup(await downloaded!.text());
    expect(parsed.ok && parsed.backup.data.works.map((w) => w.title)).toEqual(['Der Hobbit']);
    expect(await main().findByRole('status')).toHaveTextContent(`✓ Backup gespeichert: ${downloaded!.name}`);
    expect(main().getByText(`Letztes Backup: ${formatDate(new Date().toISOString())}`)).toBeInTheDocument();
  });

  it('erinnert an ein neues Backup nach 30 Tagen', async () => {
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    localStorage.setItem('last-backup-at', old);
    renderApp('/einstellungen');
    expect(await main().findByText(`Letztes Backup: ${formatDate(old)} – Zeit für ein neues Backup.`)).toBeInTheDocument();
  });

  it('erinnert nicht bei einem aktuellen Backup', async () => {
    const recent = new Date(Date.now() - 2 * 86_400_000).toISOString();
    localStorage.setItem('last-backup-at', recent);
    renderApp('/einstellungen');
    expect(await main().findByText(`Letztes Backup: ${formatDate(recent)}`)).toBeInTheDocument();
  });
});

describe('Backup teilen', () => {
  const enableShare = (share: () => Promise<void>) => {
    Object.defineProperty(navigator, 'share', { value: vi.fn(share), configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: vi.fn(() => true), configurable: true });
  };

  it('bietet Teilen nur an, wenn das Gerät Dateien teilen kann', async () => {
    renderApp('/einstellungen');
    await main().findByRole('button', { name: 'Als Datei speichern' });
    expect(main().queryByRole('button', { name: /Teilen/ })).not.toBeInTheDocument();
  });

  it('teilt die Backup-Datei und merkt sich das Datum', async () => {
    enableShare(async () => {});
    const { user } = renderApp('/einstellungen');
    await user.click(await main().findByRole('button', { name: 'Teilen … (z. B. Google Drive)' }));
    const [[shared]] = vi.mocked(navigator.share).mock.calls as [[ShareData]];
    expect(shared.files![0]!.name).toMatch(/\.bookbackup$/);
    expect(await main().findByRole('status')).toHaveTextContent('✓ Backup gespeichert');
    expect(localStorage.getItem('last-backup-at')).not.toBeNull();
  });

  it('meldet nichts, wenn das Teilen abgebrochen wird', async () => {
    enableShare(async () => {
      throw new DOMException('abgebrochen', 'AbortError');
    });
    const { user } = renderApp('/einstellungen');
    await user.click(await main().findByRole('button', { name: /Teilen/ }));
    expect(main().queryByRole('status')).not.toBeInTheDocument();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
    expect(localStorage.getItem('last-backup-at')).toBeNull();
  });

  it('empfiehlt das Speichern als Datei, wenn das Teilen scheitert', async () => {
    enableShare(async () => {
      throw new DOMException('nein', 'NotAllowedError');
    });
    const { user } = renderApp('/einstellungen');
    await user.click(await main().findByRole('button', { name: /Teilen/ }));
    expect(await main().findByRole('alert')).toHaveTextContent('Das Teilen hat nicht geklappt. Speichere das Backup stattdessen als Datei.');
  });
});

describe('Backup wiederherstellen', () => {
  it('ersetzt den Stand nach Bestätigung im Popup', async () => {
    const file = await backupFileWithTwoBooks();
    await createBook(book('Neues Buch'));
    const { user } = renderApp('/einstellungen');
    await user.upload(await main().findByLabelText('Backup-Datei wählen'), file);

    const dialog = await screen.findByRole('alertdialog', { name: 'Backup wiederherstellen?' });
    expect(dialog).toHaveAccessibleDescription(
      `Der aktuelle Stand (1 Buch, 0 Serien) wird durch das Backup vom ${formatDate('2026-11-28T10:00:00.000Z')} (2 Bücher, 1 Serie) ersetzt. Das kann nicht rückgängig gemacht werden.`,
    );
    expect(await listBooks()).toHaveLength(1); // noch nichts ersetzt

    await user.click(within(dialog).getByRole('button', { name: 'Wiederherstellen' }));
    expect(await main().findByRole('status')).toHaveTextContent(
      `✓ Backup vom ${formatDate('2026-11-28T10:00:00.000Z')} wiederhergestellt: 2 Bücher, 1 Serie.`,
    );
    expect((await listBooks()).map((b) => b.title)).toEqual(['Kinder des Nebels', 'Krieger des Feuers']);
  });

  it('ändert nichts, wenn abgebrochen wird', async () => {
    const file = await backupFileWithTwoBooks();
    await createBook(book('Bleibt'));
    const { user } = renderApp('/einstellungen');
    await user.upload(await main().findByLabelText('Backup-Datei wählen'), file);
    await user.click(await screen.findByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect((await listBooks()).map((b) => b.title)).toEqual(['Bleibt']);
  });

  it('öffnet die Dateiauswahl über den Knopf', async () => {
    const { user } = renderApp('/einstellungen');
    const input = (await main().findByLabelText('Backup-Datei wählen')) as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await user.click(main().getByRole('button', { name: 'Backup wiederherstellen …' }));
    expect(click).toHaveBeenCalledOnce();
    expect(input.accept).toBe('.bookbackup,.json,application/json');
  });

  it.each([
    ['eine fremde Datei', 'Hallo Welt', 'Die Datei ist kein Backup dieser App (kein gültiges Format).'],
    ['ein Backup einer neueren App', JSON.stringify({ format: 'book-manager-backup', version: 99 }), 'Das Backup stammt aus einer neueren Version der App.'],
  ])('lehnt %s ab, ohne etwas zu ändern', async (_, content, message) => {
    await createBook(book('Bleibt'));
    const { user } = renderApp('/einstellungen');
    await user.upload(await main().findByLabelText('Backup-Datei wählen'), new File([content], 'x.bookbackup'));
    expect(await main().findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await listBooks()).toHaveLength(1);
  });

  it('tut nichts, wenn keine Datei gewählt wurde', async () => {
    renderApp('/einstellungen');
    const input = await main().findByLabelText('Backup-Datei wählen');
    fireEvent.change(input, { target: { files: [] } });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });
});
