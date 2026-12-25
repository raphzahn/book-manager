// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp, resetDb, setNavigatorStorage } from '../test/render';
import { createEntity, db } from '../db/db';
import type { Copy, Edition, Series, Work } from '../db/types';

const work = (title: string, authors: string[] = []) =>
  createEntity<Work>({ title, authors, year: null, notes: '' });

const series = (name: string) =>
  createEntity<Series>({ name, authors: [], totalVolumes: null, status: 'unknown', notes: '' });

beforeEach(resetDb);
afterEach(() => setNavigatorStorage(undefined));

describe('Serien-Seite', () => {
  it('zeigt einen Hinweis, solange keine Serien angelegt sind', async () => {
    renderApp('/serien');
    expect(await screen.findByText(/Noch keine Serien/)).toBeInTheDocument();
    expect(screen.getByText('0 Serien')).toBeInTheDocument();
  });

  it('listet Serien alphabetisch und ohne gelöschte', async () => {
    const deleted = series('Alte Serie');
    deleted.deletedAt = new Date().toISOString();
    await db.series.bulkAdd([series('Wax und Wayne'), series('Die Nebelgeborenen'), deleted]);
    renderApp('/serien');
    expect(await screen.findByText('2 Serien')).toBeInTheDocument();
    const names = within(within(screen.getByRole('main')).getByRole('list')).getAllByRole('listitem').map((li) => li.querySelector('a span')?.textContent);
    expect(names).toEqual(['Die Nebelgeborenen', 'Wax und Wayne']);
  });
});

describe('Einstellungen-Seite', () => {
  it('zeigt die Anzahl Einträge pro Tabelle', async () => {
    const w = work('Kinder des Nebels');
    const edition = createEntity<Edition>({
      workId: w.id, isbn13: '9783492704793', publisher: 'Piper', year: 2018, format: '', coverUrl: null, source: 'dnb',
    });
    const copy = createEntity<Copy>({ editionId: edition.id, acquiredAt: null, price: null, condition: '', notes: '' });
    await db.works.add(w);
    await db.series.add(series('Die Nebelgeborenen'));
    await db.editions.add(edition);
    await db.copies.add(copy);

    renderApp('/einstellungen');
    const row = (label: string) => within(screen.getByRole('main')).getByText(label).closest('div')!;
    expect(await within(row('Bücher')).findByText('1')).toBeInTheDocument();
    expect(within(row('Serien')).getByText('1')).toBeInTheDocument();
    expect(within(row('Ausgaben')).getByText('1')).toBeInTheDocument();
    expect(within(row('Exemplare')).getByText('1')).toBeInTheDocument();
  });

  it('zählt gelöschte Einträge nicht mit (gleiche Zahlen wie auf den anderen Seiten)', async () => {
    const gone = work('Gelöscht');
    gone.deletedAt = new Date().toISOString();
    const goneSeries = series('Gelöschte Serie');
    goneSeries.deletedAt = gone.deletedAt;
    await db.works.bulkAdd([gone, work('Bleibt')]);
    await db.series.add(goneSeries);
    renderApp('/einstellungen');
    const row = (label: string) => within(screen.getByRole('main')).getByText(label).closest('div')!;
    expect(await within(row('Bücher')).findByText('1')).toBeInTheDocument();
    expect(within(row('Serien')).getByText('0')).toBeInTheDocument();
  });

  it('meldet, wenn der Browser keine Speicherinformationen liefert', async () => {
    setNavigatorStorage(undefined);
    renderApp('/einstellungen');
    expect(await screen.findByText(/keine Speicherinformationen/)).toBeInTheDocument();
  });

  it('zeigt Belegung und Kontingent und keinen Knopf, wenn der Speicher dauerhaft ist', async () => {
    setNavigatorStorage({
      persisted: vi.fn().mockResolvedValue(true),
      estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1024 ** 3 }),
    });
    renderApp('/einstellungen');
    const row = (label: string) => within(screen.getByRole('main')).getByText(label).closest('div')!;
    expect(await within(await screen.findByText('Dauerhaft gespeichert').then((el) => el.closest('div')!)).findByText('Ja')).toBeInTheDocument();
    expect(within(row('Belegt')).getByText('2.0 KB')).toBeInTheDocument();
    expect(within(row('Verfügbar')).getByText('1.0 GB')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dauerhaften Speicher anfordern' })).not.toBeInTheDocument();
  });

  it('fordert dauerhaften Speicher per Knopf an und zeigt danach «Ja»', async () => {
    let persisted = false;
    const persist = vi.fn(async () => {
      persisted = true;
      return true;
    });
    setNavigatorStorage({
      persisted: vi.fn(async () => persisted),
      estimate: vi.fn().mockResolvedValue({ usage: 0, quota: 1000 }),
      persist,
    });
    const { user } = renderApp('/einstellungen');
    const button = await screen.findByRole('button', { name: 'Dauerhaften Speicher anfordern' });
    await user.click(button);
    expect(persist).toHaveBeenCalledOnce();
    expect(await screen.findByText('Ja')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dauerhaften Speicher anfordern' })).not.toBeInTheDocument();
  });

  it('lässt den Knopf stehen, wenn der Browser ablehnt', async () => {
    setNavigatorStorage({
      persisted: vi.fn().mockResolvedValue(false),
      estimate: vi.fn().mockResolvedValue({}),
      persist: vi.fn().mockResolvedValue(false),
    });
    const { user } = renderApp('/einstellungen');
    await user.click(await screen.findByRole('button', { name: 'Dauerhaften Speicher anfordern' }));
    expect(screen.getByRole('button', { name: 'Dauerhaften Speicher anfordern' })).toBeInTheDocument();
    expect(screen.getByText('Nein')).toBeInTheDocument();
  });

  it('zeigt die App-Version', () => {
    renderApp('/einstellungen');
    expect(screen.getByText('Version')).toBeInTheDocument();
  });
});

describe('Einstellungen – Genres', () => {
  it('zeigt den Bereich «Genres» mit den Genres der Bücher', async () => {
    await db.works.add(createEntity<Work>({ title: 'Mit Genre', authors: [], year: null, notes: '', genre: 'Fantasy' }));
    renderApp('/einstellungen');
    const card = (await screen.findByRole('heading', { name: 'Genres' })).closest('section')!;
    expect(await within(card).findByText('Fantasy')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: '«Fantasy» umbenennen' })).toBeInTheDocument();
  });
});

describe('Einstellungen – Datenbank leeren', () => {
  const addData = async (books: number, seriesCount: number) => {
    for (let i = 0; i < books; i++) await db.works.add(work(`Buch ${i}`));
    for (let i = 0; i < seriesCount; i++) await db.series.add(series(`Serie ${i}`));
  };
  const clearButton = () => within(screen.getByRole('main')).findByRole('button', { name: 'Datenbank leeren …' });

  it('ist bei leerer Datenbank nicht möglich', async () => {
    renderApp('/einstellungen');
    expect(await screen.findByRole('button', { name: 'Die Datenbank ist leer' })).toBeDisabled();
  });

  it('fragt im Popup nach, nennt die Mengen und löscht erst nach Bestätigung', async () => {
    await addData(2, 1);
    const { user } = renderApp('/einstellungen');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await user.click(await clearButton());

    const dialog = screen.getByRole('alertdialog', { name: 'Wirklich alle Daten löschen?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      '2 Bücher und 1 Serie werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden. Speichere vorher ein Backup, wenn du die Daten behalten möchtest.',
    );
    // Noch nichts gelöscht, solange nur das Popup offen ist
    expect(await db.works.count()).toBe(2);

    await user.click(within(dialog).getByRole('button', { name: 'Alles löschen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('✓ Die Datenbank wurde geleert.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    for (const table of db.tables) expect(await table.count()).toBe(0);
    expect(await screen.findByRole('button', { name: 'Die Datenbank ist leer' })).toBeDisabled();
  });

  it('löscht nichts beim Abbrechen', async () => {
    await addData(1, 0);
    const { user } = renderApp('/einstellungen');
    await user.click(await clearButton());
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^1 Buch und 0 Serien werden/);
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await db.works.count()).toBe(1);
  });

  it('zählt gelöschte Bücher nicht mit', async () => {
    const gone = work('Weg');
    gone.deletedAt = new Date().toISOString();
    await db.works.add(gone);
    await addData(1, 1);
    const { user } = renderApp('/einstellungen');
    await user.click(await clearButton());
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(/^1 Buch und 1 Serie werden/);
  });

  it('blendet die Erfolgsmeldung aus, wenn erneut geleert werden soll', async () => {
    await addData(1, 0);
    const { user } = renderApp('/einstellungen');
    await user.click(await clearButton());
    await user.click(screen.getByRole('button', { name: 'Alles löschen' }));
    await screen.findByRole('status');
    await db.works.add(work('Neu'));
    await user.click(await clearButton());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
