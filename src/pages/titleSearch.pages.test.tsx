// @vitest-environment jsdom
// Buch erfassen: online nach Titel und Autor suchen, Treffer übernehmen
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { listBooks } from '../db/books';
import { db } from '../db/db';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, '../lookup/fixtures', name), 'utf8');
const main = () => within(screen.getByRole('main'));
const searchButton = () => main().getByRole('button', { name: 'Online nach Titel und Autor suchen' });
const results = () => screen.findByRole('dialog', { name: 'Suchergebnisse' });

type User = ReturnType<typeof renderApp>['user'];
type Reply = string | Error | number | Promise<Response>;
function stubFetch(dnb: Reply, ol: Reply, google: Reply = '{}') {
  const fetch = vi.fn(async (url: string) => {
    const reply = String(url).includes('dnb.de') ? dnb : String(url).includes('googleapis.com') ? google : ol;
    if (reply instanceof Promise) return reply;
    if (reply instanceof Error) throw reply;
    if (typeof reply === 'number') return new Response('', { status: reply });
    return new Response(reply);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

beforeEach(async () => {
  await resetDb();
  setOnline(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setOnline(true);
});

describe('Online nach Titel und Autor suchen', () => {
  it('ist erst mit einem Suchbegriff und nur online möglich', async () => {
    const { user } = renderApp('/buecher/neu');
    expect(searchButton()).toBeDisabled();
    await user.type(main().getByLabelText('Autor(en)'), 'Kucsera');
    expect(searchButton()).toBeEnabled();
    act(() => setOnline(false));
    expect(searchButton()).toBeDisabled();
  });

  it('zeigt Treffer beider Quellen und übernimmt den gewählten ins Formular', async () => {
    const fetch = stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse breaker');
    await user.type(main().getByLabelText('Autor(en)'), 'kucsera');
    await user.click(searchButton());

    const list = within(await results());
    expect(list.getByText('6 Treffer – tippe auf das passende Buch')).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => String(url)).some((u) => u.includes('title=curse+breaker') && u.includes('author=kucsera'))).toBe(true);

    await user.click(list.getByRole('button', { name: /Curse Breaker Darkens/ }));
    expect(screen.queryByRole('dialog', { name: 'Suchergebnisse' })).not.toBeInTheDocument();
    expect(main().getByLabelText(/Titel/)).toHaveValue('Curse Breaker Darkens');
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Melinda Kucsera');
    expect(main().getByLabelText('ISBN')).toHaveValue('9781949145281');
    expect(screen.getByRole('status', { name: 'Nachschlagen' })).toHaveTextContent('✓ Gefunden bei Open Library. Übernommen: Titel, Autor(en), Jahr, Verlag, ISBN.');

    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'Curse Breaker Darkens' });
    const [book] = await listBooks();
    expect(book).toMatchObject({ title: 'Curse Breaker Darkens', isbns: ['9781949145281'] });
    expect((await db.editions.toArray())[0]!.source).toBe('openlibrary');
  });

  it('übernimmt bei DNB-Treffern auch Format und Serienvorschläge', async () => {
    stubFetch(fixture('dnb-search-kinder-des-nebels.xml'), fixture('ol-search-notfound.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'kinder des nebels');
    await user.click(searchButton());
    const list = within(await results());
    await user.click(list.getByRole('button', { name: /9783492704793/ }));
    expect(main().getByLabelText(/Titel/)).toHaveValue('Kinder des Nebels');
    expect(main().getByLabelText('Format')).not.toHaveValue('');
    expect(main().getByRole('group', { name: 'Serienvorschläge' })).toBeInTheDocument();
  });

  it('behält eine schon eingetragene ISBN und eigene Angaben, ersetzt aber Titel und Autor', async () => {
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse');
    await user.type(main().getByLabelText('Autor(en)'), 'kucsera');
    await user.type(main().getByLabelText('Jahr'), '2024');
    await user.type(main().getByLabelText('ISBN'), '9781949145045');
    await user.click(searchButton());
    await user.click(within(await results()).getByRole('button', { name: /Curse Breaker Fallout/ }));
    expect(main().getByLabelText(/Titel/)).toHaveValue('Curse Breaker Fallout');
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Melinda Kucsera');
    expect(main().getByLabelText('Jahr')).toHaveValue('2024');
    expect(main().getByLabelText('ISBN')).toHaveValue('9781949145045');
  });

  it('entfernt die Fehlermeldung beim Titel, wenn ein Treffer übernommen wird', async () => {
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(main().getByText('Bitte einen Titel eingeben.')).toBeInTheDocument();
    await user.type(main().getByLabelText('Autor(en)'), 'kucsera');
    await user.click(searchButton());
    await user.click(within(await results()).getAllByRole('button', { name: /Curse Breaker/ })[0]!);
    expect(main().queryByText('Bitte einen Titel eingeben.')).not.toBeInTheDocument();
  });

  it('zeigt Treffer ohne weitere Angaben und ohne ISBN verständlich an', async () => {
    stubFetch(fixture('dnb-notfound.xml'), JSON.stringify({ docs: [{ title: 'The Wandering Inn' }] }));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'wandering inn');
    await user.click(searchButton());
    const list = within(await results());
    expect(list.getByText('1 Treffer – tippe auf das passende Buch')).toBeInTheDocument();
    expect(list.getByText('keine weiteren Angaben')).toBeInTheDocument();
    expect(list.getByText('ohne ISBN · Open Library')).toBeInTheDocument();
  });

  it('zeigt während der Suche «Suche …» und sperrt den Knopf', async () => {
    let answer!: (r: Response) => void;
    stubFetch(new Promise<Response>((r) => (answer = r)), fixture('ol-search-notfound.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'momo');
    await user.click(searchButton());
    expect(main().getByRole('button', { name: 'Suche …' })).toBeDisabled();
    await act(async () => answer(new Response(fixture('dnb-notfound.xml'))));
    expect(within(await results()).getByText(/Nichts gefunden/)).toBeInTheDocument();
  });

  it.each([
    ['nichts gefunden', () => stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-notfound.json')), 'Nichts gefunden. Weniger Wörter oder nur den Nachnamen versuchen'],
    ['offline', () => stubFetch(new TypeError('x'), new TypeError('x')), 'Keine Internetverbindung.'],
    ['Fehler', () => stubFetch(500, 500), 'Die Buchdatenbanken sind gerade nicht erreichbar. Bitte später erneut versuchen.'],
  ])('meldet verständlich: %s', async (_, stub, message) => {
    stub();
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'xyz');
    await user.click(searchButton());
    expect(await results()).toHaveTextContent(message);
  });

  it.each([
    ['einer Quelle', 403 as Reply, 'Google Books antwortet gerade nicht. Es können Treffer fehlen.', fixture('dnb-notfound.xml') as Reply],
    ['zwei Quellen', 403 as Reply, 'DNB und Google Books antworten gerade nicht. Es können Treffer fehlen.', 503 as Reply],
  ])('zeigt die übrigen Treffer mit Hinweis beim Ausfall von %s', async (_, google, message, dnb) => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    stubFetch(dnb, fixture('ol-search-curse-breaker.json'), google);
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse breaker');
    await user.click(searchButton());
    const list = within(await results());
    expect(list.getByText(message)).toBeInTheDocument();
    expect(list.getAllByRole('listitem')).toHaveLength(6);
  });

  it('zeigt keinen Hinweis, wenn alle Quellen antworten', async () => {
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse breaker');
    await user.click(searchButton());
    expect(within(await results()).queryByText(/gerade nicht/)).not.toBeInTheDocument();
  });

  it.each([
    ['«Schliessen»', async (user: User, dialog: HTMLElement) => user.click(within(dialog).getByRole('button', { name: 'Schliessen' }))],
    ['Esc', async (user: User) => user.keyboard('{Escape}')],
    ['Klick neben das Popup', async (user: User, dialog: HTMLElement) => user.click(dialog.parentElement!)],
  ])('schliesst das Popup mit %s, ohne etwas zu ändern', async (_, close) => {
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse breaker');
    await user.click(searchButton());
    await close(user, await results());
    expect(searchButton()).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Suchergebnisse' })).not.toBeInTheDocument();
    expect(main().getByLabelText(/Titel/)).toHaveValue('curse breaker');
  });

  it('liegt als Popup über der Seite, hält den Fokus im Popup und bleibt bei Klicks hinein offen', async () => {
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-curse-breaker.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'curse breaker');
    await user.click(searchButton());
    const dialog = await results();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('main')).not.toContainElement(dialog);
    const close = within(dialog).getByRole('button', { name: 'Schliessen' });
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialog).getAllByRole('button').at(-1)).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.click(within(dialog).getByText(/6 Treffer/));
    expect(dialog).toBeInTheDocument();
  });

  it('findet mit Schlüssel «The Wandering Inn» bei Google Books, mit Serie, und speichert die Quelle', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-search-notfound.json'), fixture('google-search-wandering-inn.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'wandering inn');
    await user.click(searchButton());
    const list = within(await results());
    expect(list.getByText('ISBN 9780008836245 · Google Books')).toBeInTheDocument();
    await user.click(list.getByRole('button', { name: /9780008836245/ }));
    expect(screen.getByRole('status', { name: 'Nachschlagen' })).toHaveTextContent('✓ Gefunden bei Google Books.');
    expect(main().getByLabelText(/Titel/)).toHaveValue('The Wandering Inn');
    expect(main().getByRole('group', { name: 'Serienvorschläge' })).toHaveTextContent('Zur Serie «The Wandering Inn» hinzufügen · Bd. 1');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'The Wandering Inn' });
    expect((await db.editions.toArray())[0]!.source).toBe('google');
    expect((await db.series.toArray()).map((x) => x.name)).toEqual(['The Wandering Inn']);
  });

  it('gibt es beim Bearbeiten nicht', async () => {
    renderApp('/buecher/neu');
    expect(searchButton()).toBeInTheDocument();
    const { createBook } = await import('../db/books');
    const id = await createBook({ title: 'Momo', authors: [], year: null, isbn: null, publisher: '', format: '', owned: true, notes: '' });
    renderApp(`/buecher/${id}/bearbeiten`);
    await screen.findAllByDisplayValue('Momo');
    expect(screen.getAllByRole('button', { name: 'Online nach Titel und Autor suchen' })).toHaveLength(1);
  });
});
