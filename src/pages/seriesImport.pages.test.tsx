// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook } from '../db/books';
import { addToSeries, createSeries, getSeries } from '../db/series';
import { db } from '../db/db';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, '../lookup/fixtures', name), 'utf8');
const main = () => within(screen.getByRole('main'));
const dialog = () => within(screen.getByRole('dialog', { name: 'Bände online suchen' }));

type Reply = string | Error;
/** fetch mit aufgezeichneten Antworten von Inventaire (Nebelgeborene) und Wikidata */
function stubFetch(search: Reply = fixture('inventaire-search-nebelgeborene.json'), parts: Reply = fixture('inventaire-parts-Q268100.json')) {
  const fetch = vi.fn(async (url: string) => {
    const reply =
      url.includes('/search?') ? search
      : url.includes('serie-parts') ? parts
      : url.includes('by-uris') ? fixture('inventaire-labels-Q268100.json')
      : fixture('wikidata-ordinals-Q268100.json');
    if (reply instanceof Error) throw reply;
    return new Response(reply);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

async function seriesWithFirstVolume() {
  const id = await createSeries({ name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: null, status: 'unknown', notes: '' });
  await addToSeries(id, await createBook({ title: 'Kinder des Nebels', authors: ['Brandon Sanderson'], year: 2006, isbn: null, publisher: '', format: '', owned: true, notes: '' }), '1');
  return id;
}

async function openPreview(id: string) {
  renderApp(`/serien/${id}`);
  fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
  fireEvent.click(await dialog().findByRole('button', { name: /Mistborn-Reihe/ }));
  await dialog().findByRole('list', { name: 'Bände aus Inventaire' });
}

const rows = () =>
  within(dialog().getByRole('list', { name: 'Bände aus Inventaire' }))
    .getAllByRole('checkbox')
    .map((box) => `${(box as HTMLInputElement).checked ? '☑' : '☐'}${(box as HTMLInputElement).disabled ? '🔒' : ''} ${box.closest('label')!.textContent}`);

beforeEach(async () => {
  await resetDb();
  setOnline(true);
});
afterEach(() => vi.unstubAllGlobals());

describe('Bände online suchen', () => {
  it('sucht mit dem Seriennamen und zeigt die gefundenen Serien', async () => {
    const fetch = stubFetch();
    const id = await seriesWithFirstVolume();
    renderApp(`/serien/${id}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));

    expect(dialog().getByLabelText('Serie bei Inventaire suchen')).toHaveValue('Die Nebelgeborenen');
    expect(await dialog().findByRole('button', { name: /Mistborn-Reihe.*Brandon Sanderson/ })).toBeInTheDocument();
    expect(new URL(String(fetch.mock.calls[0]![0])).searchParams.get('search')).toBe('Die Nebelgeborenen');
    expect(dialog().getByRole('button', { name: 'Schliessen' })).toHaveFocus();
  });

  it('zeigt die Vorschau: erfasste Bände gesperrt, erschienene nummerierte vorausgewählt', async () => {
    stubFetch();
    await openPreview(await seriesWithFirstVolume());
    expect(rows()).toEqual([
      '☐🔒 Bd. 1 Kinder des Nebels (2006)schon erfasst',
      '☑ Bd. 2 Krieger des Feuers (2007)',
      '☑ Bd. 3 Herrscher des Lichts (2008)',
      '☑ Bd. 4 Jäger der Macht (2011)',
      '☑ Bd. 5 Schatten über Elantel (2015)',
      '☑ Bd. 6 Bänder der Trauer (2016)',
      '☑ Bd. 7 Mistborn: The Lost Metal (2022)',
      '☐ ohne Nr. Mistborn: Secret History (2016)ohne Bandnummer',
    ]);
    expect(dialog().getByText(/Nummern folgen der Originalausgabe/)).toBeInTheDocument();
  });

  it('übernimmt die gewählten Bände als gesuchte Bücher und meldet die Anzahl', async () => {
    stubFetch();
    const id = await seriesWithFirstVolume();
    await openPreview(id);
    fireEvent.click(dialog().getByRole('checkbox', { name: /Mistborn: The Lost Metal/ }));
    fireEvent.click(dialog().getByRole('checkbox', { name: /Secret History/ }));
    fireEvent.click(dialog().getByRole('button', { name: '6 Bände übernehmen' }));

    expect(await main().findByText('6 Bände übernommen.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const slots = (await getSeries(id))!.progress.slots;
    expect(slots.map((s) => `${s.label} ${s.state}`)).toEqual([
      'Bd. 1 owned', 'Bd. 2 missing', 'Bd. 3 missing', 'Bd. 4 missing', 'Bd. 5 missing', 'Bd. 6 missing', 'Bd. ohne Nr. missing',
    ].map((x) => x.replace('Bd. ohne Nr.', 'ohne Nr.')));
    expect(slots[0]!.volumes[0]!.book.title).toBe('Kinder des Nebels');
  });

  it('übernimmt nichts, wenn nichts gewählt ist', async () => {
    stubFetch();
    await openPreview(await seriesWithFirstVolume());
    for (const box of dialog().getAllByRole('checkbox')) if ((box as HTMLInputElement).checked) fireEvent.click(box);
    expect(dialog().getByRole('button', { name: '0 Bände übernehmen' })).toBeDisabled();
    fireEvent.click(dialog().getByRole('checkbox', { name: /Krieger des Feuers/ }));
    expect(dialog().getByRole('button', { name: '1 Band übernehmen' })).toBeEnabled();
  });

  it('sucht mit einem anderen Namen und kehrt mit «Andere Serie» zur Auswahl zurück', async () => {
    const fetch = stubFetch();
    await openPreview(await seriesWithFirstVolume());
    fireEvent.click(dialog().getByRole('button', { name: 'Andere Serie' }));
    await dialog().findByText('Welche Serie ist es?');

    fireEvent.change(dialog().getByLabelText('Serie bei Inventaire suchen'), { target: { value: 'Mistborn' } });
    fireEvent.click(dialog().getByRole('button', { name: 'Suchen' }));
    await dialog().findByText('Welche Serie ist es?');
    const searches = fetch.mock.calls.filter(([u]) => u.includes('/search?')).map(([u]) => new URL(u).searchParams.get('search'));
    expect(searches).toEqual(['Die Nebelgeborenen', 'Die Nebelgeborenen', 'Mistborn']);
  });

  it('sperrt «Suchen» bei leerem Feld', async () => {
    stubFetch();
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    await dialog().findByText('Welche Serie ist es?');
    fireEvent.change(dialog().getByLabelText('Serie bei Inventaire suchen'), { target: { value: '  ' } });
    expect(dialog().getByRole('button', { name: 'Suchen' })).toBeDisabled();
  });

  it('gibt einen Tipp, wenn keine Serie gefunden wird', async () => {
    stubFetch(fixture('inventaire-search-notfound.json'));
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    expect(await dialog().findByText(/Keine Serie gefunden.*Originaltitel/)).toBeInTheDocument();
  });

  it('meldet eine Serie ohne Bände', async () => {
    stubFetch(undefined, JSON.stringify({ parts: [] }));
    await openPreviewOrEmpty();
    expect(await dialog().findByText('Zu «Mistborn-Reihe» kennt Inventaire keine Bände.')).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: '0 Bände übernehmen' })).toBeDisabled();
  });

  it('meldet fehlende Verbindung', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    expect(await dialog().findByText('Keine Verbindung zu Inventaire. Bitte später erneut versuchen.')).toBeInTheDocument();
  });

  it('meldet andere Fehler beim Laden der Bände', async () => {
    stubFetch(undefined, 'kein JSON');
    await openPreviewOrEmpty();
    expect(await dialog().findByText('Inventaire ist gerade nicht erreichbar. Bitte später erneut versuchen.')).toBeInTheDocument();
  });

  it('bricht nach 10 Sekunden ab', async () => {
    // Die 10-Sekunden-Frist sofort ablaufen lassen, alle anderen Timer bleiben echt
    const realSetTimeout = globalThis.setTimeout;
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) =>
      realSetTimeout(fn, ms === 10_000 ? 0 : ms)) as typeof setTimeout);
    try {
      vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('abgebrochen', 'AbortError')));
      })));
      renderApp(`/serien/${await seriesWithFirstVolume()}`);
      fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
      expect(await dialog().findByText(/Zeitüberschreitung/)).toBeInTheDocument();
      expect(spy.mock.calls.some(([, ms]) => ms === 10_000)).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('meldet einen Speicherfehler und legt nichts an', async () => {
    stubFetch();
    const id = await seriesWithFirstVolume();
    await openPreview(id);
    const before = await db.works.count();
    const add = db.seriesEntries.add.bind(db.seriesEntries);
    db.seriesEntries.add = (() => Promise.reject(new Error('voll'))) as unknown as typeof add;
    try {
      fireEvent.click(dialog().getByRole('button', { name: '6 Bände übernehmen' }));
      expect(await dialog().findByText('Die Bände konnten nicht gespeichert werden. Es wurde nichts geändert.')).toBeInTheDocument();
    } finally {
      db.seriesEntries.add = add;
    }
    expect(await db.works.count()).toBe(before);
  });

  it('schliesst mit Esc, ohne etwas zu ändern', async () => {
    stubFetch();
    const id = await seriesWithFirstVolume();
    await openPreview(id);
    main().getByRole('button', { name: 'Fehlende Bände online suchen' }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(main().getByRole('button', { name: 'Fehlende Bände online suchen' })).toHaveFocus();
    expect((await getSeries(id))!.progress.slots).toHaveLength(1);
  });

  it('ist ohne Internet gesperrt und erklärt warum', async () => {
    setOnline(false);
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    expect(await main().findByRole('button', { name: 'Fehlende Bände online suchen' })).toBeDisabled();
    expect(main().getByText('Braucht eine Internetverbindung.')).toBeInTheDocument();
  });

  it('meldet einen einzelnen übernommenen Band in der Einzahl', async () => {
    stubFetch();
    await openPreview(await seriesWithFirstVolume());
    for (const box of dialog().getAllByRole('checkbox')) if ((box as HTMLInputElement).checked) fireEvent.click(box);
    fireEvent.click(dialog().getByRole('checkbox', { name: /Krieger des Feuers/ }));
    fireEvent.click(dialog().getByRole('button', { name: '1 Band übernehmen' }));
    expect(await main().findByText('1 Band übernommen.')).toBeInTheDocument();
  });

  it('sucht beim Absenden mit leerem Feld nicht', async () => {
    const fetch = stubFetch();
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    await dialog().findByText('Welche Serie ist es?');
    const input = dialog().getByLabelText('Serie bei Inventaire suchen');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.submit(input.closest('form')!);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('zeigt nur die Antwort der letzten Suche, auch wenn eine ältere später eintrifft', async () => {
    let answerFirst!: (r: Response) => void;
    const fetch = vi.fn((input: RequestInfo | URL) =>
      new URL(String(input)).searchParams.get('search') === 'Die Nebelgeborenen'
        ? new Promise<Response>((resolve) => (answerFirst = resolve))
        : Promise.resolve(new Response(fixture('inventaire-search-notfound.json'))),
    );
    vi.stubGlobal('fetch', fetch);
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    fireEvent.change(dialog().getByLabelText('Serie bei Inventaire suchen'), { target: { value: 'Mistborn' } });
    // «Suchen» ist während der ersten Suche gesperrt, Enter im Feld schickt trotzdem ab
    fireEvent.submit(dialog().getByLabelText('Serie bei Inventaire suchen').closest('form')!);
    await dialog().findByText(/Keine Serie gefunden/);

    answerFirst(new Response(fixture('inventaire-search-nebelgeborene.json')));
    await new Promise((r) => setTimeout(r, 20));
    expect(dialog().getByText(/Keine Serie gefunden/)).toBeInTheDocument();
    expect(dialog().queryByText('Mistborn-Reihe')).not.toBeInTheDocument();
  });

  async function openPreviewOrEmpty() {
    renderApp(`/serien/${await seriesWithFirstVolume()}`);
    fireEvent.click(await main().findByRole('button', { name: 'Fehlende Bände online suchen' }));
    fireEvent.click(await dialog().findByRole('button', { name: /Mistborn-Reihe/ }));
  }
});
