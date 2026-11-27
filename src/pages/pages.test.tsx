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
