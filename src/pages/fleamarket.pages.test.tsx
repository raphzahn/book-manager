// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook } from '../db/books';
import { addToSeries, createSeries } from '../db/series';
import type { BookInput } from '../domain/bookForm';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, '../lookup/fixtures', name), 'utf8');
const main = () => within(screen.getByRole('main'));

const book = (title: string, owned = true, isbn: string | null = null): BookInput => ({
  title, authors: ['Brandon Sanderson'], year: null, isbn, publisher: '', format: '', owned, notes: '',
});

/** DNB- und Open-Library-Antwort für das Nachschlagen festlegen */
function stubLookup(dnb: string | number, ol: string = '{}') {
  const fetch = vi.fn(async (url: string) => {
    const reply = String(url).includes('dnb.de') ? dnb : ol;
    return typeof reply === 'number' ? new Response('', { status: reply }) : new Response(reply);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
}

let nebelId: string;
let waxId: string;

/** Die Nebelgeborenen (6 Bände): Bd. 1 vorhanden, Bd. 2 gesucht, Bd. 4 vorhanden; Wax und Wayne: Bd. 1 */
async function sandersonCollection() {
  nebelId = await createSeries({ name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: 6, status: 'completed', notes: '' });
  waxId = await createSeries({ name: 'Wax und Wayne', authors: ['Brandon Sanderson'], totalVolumes: 4, status: 'completed', notes: '' });
  await addToSeries(nebelId, await createBook(book('Kinder des Nebels', true, '9780000000019')), '1');
  await addToSeries(nebelId, await createBook(book('Krieger des Feuers', false)), '2');
  const hueter = await createBook(book('Hüter des Gesetzes'));
  await addToSeries(nebelId, hueter, '4');
  await addToSeries(waxId, hueter, '1');
}

beforeEach(async () => {
  await resetDb();
  setOnline(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setOnline(true);
});

describe('Treffer mit Serie', () => {
  it('zeigt Serie, Band, Bandleiste und fehlende Bände', async () => {
    await sandersonCollection();
    renderApp('/?q=kinder');
    const seriesLink = await main().findByRole('link', { name: 'Die Nebelgeborenen · Bd. 1' });
    expect(seriesLink).toHaveAttribute('href', `/serien/${nebelId}`);
    const strip = main().getByRole('list', { name: 'Bände der Serie' });
    expect(within(strip).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual([
      'Bd. 1: vorhanden (dieses Buch)',
      'Bd. 2: fehlt',
      'Bd. 3: unbekannt',
      'Bd. 4: vorhanden',
      'Bd. 5: unbekannt',
      'Bd. 6: unbekannt',
    ]);
    expect(within(strip).getByLabelText('Bd. 1: vorhanden (dieses Buch)')).toHaveAttribute('aria-current', 'true');
    expect(main().getByText('2/6 vorhanden · Es fehlen: 2, 3, 5, 6')).toBeInTheDocument();
    expect(main().queryByText(/Gesucht/)).not.toBeInTheDocument();
  });

  it('hebt einen gesuchten Band hervor (erfasst, aber nicht vorhanden)', async () => {
    await sandersonCollection();
    renderApp('/?q=krieger');
    expect(await main().findByText('★ Gesucht – dieser Band fehlt dir noch')).toBeInTheDocument();
    expect(main().getByText('✗ nicht vorhanden')).toBeInTheDocument();
  });

  it('zeigt alle Serien eines Buchs', async () => {
    await sandersonCollection();
    renderApp('/?q=hüter');
    expect(await main().findByRole('link', { name: 'Die Nebelgeborenen · Bd. 4' })).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Wax und Wayne · Bd. 1' })).toBeInTheDocument();
    expect(main().getByText('1/4 vorhanden · Es fehlen: 2, 3, 4')).toBeInTheDocument();
  });

  it('meldet eine vollständige Serie', async () => {
    const id = await createSeries({ name: 'Zweiteiler', authors: [], totalVolumes: 2, status: 'completed', notes: '' });
    await addToSeries(id, await createBook(book('Teil Eins')), '1');
    await addToSeries(id, await createBook(book('Teil Zwei')), '2');
    renderApp('/?q=teil eins');
    expect(await main().findByText('2/2 vorhanden · Serie vollständig ✓')).toBeInTheDocument();
  });

  it('zeigt Bände ohne Nummer mit Strich in der Bandleiste', async () => {
    const id = await createSeries({ name: 'Begleitbände', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    await addToSeries(id, await createBook(book('Der Atlas')), '');
    renderApp('/?q=atlas');
    const strip = await main().findByRole('list', { name: 'Bände der Serie' });
    expect(within(strip).getByLabelText('ohne Nr.: vorhanden (dieses Buch)')).toHaveTextContent('–✓');
  });

  it('zeigt bei Büchern ohne Serie keine Bandleiste und kein «Gesucht»', async () => {
    await createBook(book('Der Marsianer', false));
    renderApp('/?q=marsianer');
    expect(await main().findByText('Der Marsianer')).toBeInTheDocument();
    expect(main().queryByRole('list', { name: 'Bände der Serie' })).not.toBeInTheDocument();
    expect(main().queryByText(/Gesucht/)).not.toBeInTheDocument();
  });
});

describe('Serien in der Suche', () => {
  it('findet Serien mit Fortschritt und fehlenden Bänden', async () => {
    await sandersonCollection();
    renderApp('/?q=wax');
    const section = await main().findByRole('region', { name: 'Serien' });
    expect(within(section).getByRole('link', { name: 'Wax und Wayne' })).toHaveAttribute('href', `/serien/${waxId}`);
    expect(within(section).getByRole('progressbar', { name: 'Fortschritt Wax und Wayne' })).toHaveAttribute('aria-valuenow', '1');
    expect(within(section).getByText('Es fehlen: 2, 3, 4')).toBeInTheDocument();
    // Eine passende Serie zählt als Treffer: keine «Nicht in deiner Sammlung»-Meldung
    expect(main().queryByText('✗ Nicht in deiner Sammlung')).not.toBeInTheDocument();
  });

  it('zeigt Bücher und Serien gemeinsam', async () => {
    await sandersonCollection();
    renderApp('/?q=nebel');
    expect(await main().findByRole('region', { name: 'Bücher' })).toHaveTextContent('Kinder des Nebels');
    expect(main().getByRole('region', { name: 'Serien' })).toHaveTextContent('Die Nebelgeborenen');
  });

  it('meldet vollständige und leere Serien', async () => {
    const full = await createSeries({ name: 'Fertige Reihe', authors: [], totalVolumes: 1, status: 'completed', notes: '' });
    await addToSeries(full, await createBook(book('Einzig')), '1');
    await createSeries({ name: 'Leere Reihe', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    renderApp('/?q=reihe');
    const section = await main().findByRole('region', { name: 'Serien' });
    expect(within(section).getByText('Serie vollständig ✓')).toBeInTheDocument();
    expect(within(section).getByText('Noch keine Bände erfasst')).toBeInTheDocument();
  });
});

describe('Unbekannte ISBN nachschlagen', () => {
  it('meldet einen fehlenden Band deiner Serie – auch in der Unterserie', async () => {
    await sandersonCollection();
    stubLookup(fixture('dnb-9783492704359.xml'));
    renderApp('/?q=9783492704359');
    expect(await main().findByText('★ Bd. 5 deiner Serie «Die Nebelgeborenen» – fehlt dir noch!')).toBeInTheDocument();
    expect(main().getByText('★ Bd. 2 deiner Serie «Wax und Wayne» – fehlt dir noch!')).toBeInTheDocument();
    expect(main().getByText('Schatten über Elantel')).toBeInTheDocument();
    expect(main().getByText('✗ Nicht in deiner Sammlung')).toBeInTheDocument();
  });

  it('erkennt, dass du den Band schon hast (andere Ausgabe)', async () => {
    await sandersonCollection();
    stubLookup(fixture('dnb-9783492704793.xml'));
    renderApp('/?q=978-3-492-70479-3');
    expect(await main().findByText('✓ Bd. 1 von «Die Nebelgeborenen» hast du schon (in einer anderen Ausgabe).')).toBeInTheDocument();
  });

  it('nennt Serien, die du nicht sammelst', async () => {
    stubLookup(fixture('dnb-9783407814104.xml'));
    renderApp('/?q=9783407814104');
    expect(await main().findByText('Teil der Serie «Ein sternenloser Clan» (Bd. 1).')).toBeInTheDocument();
    expect(main().getByText('Teil der Serie «Warrior cats» (Staffel 8).')).toBeInTheDocument();
  });

  it('erkennt die eigene Serie auch ohne Bandnummer', async () => {
    await sandersonCollection();
    stubLookup(fixture('dnb-notfound.xml'), fixture('ol-9783492704793.json'));
    renderApp('/?q=9783492704793');
    expect(await main().findByText('Gehört zu deiner Serie «Die Nebelgeborenen».')).toBeInTheDocument();
  });

  it('nennt bei der eigenen Serie eine Bandangabe ohne Nummer im Wortlaut', async () => {
    await createSeries({ name: 'Warrior Cats', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    stubLookup(fixture('dnb-9783407814104.xml'));
    renderApp('/?q=9783407814104');
    expect(await main().findByText('Gehört zu deiner Serie «Warrior Cats» (Staffel 8).')).toBeInTheDocument();
  });

  it('nennt fremde Serien auch ohne Bandangabe', async () => {
    stubLookup(fixture('dnb-notfound.xml'), fixture('ol-9783492704793.json'));
    renderApp('/?q=9783492704793');
    expect(await main().findByText('Teil der Serie «Die Nebelgeborenen».')).toBeInTheDocument();
  });

  it('zeigt «Unbekannter Titel», wenn die Quelle keinen Titel kennt', async () => {
    stubLookup(fixture('dnb-notfound.xml'), JSON.stringify({ 'ISBN:9783492704793': { details: { series: ['Andere Reihe, Band 2'] } } }));
    renderApp('/?q=9783492704793');
    expect(await main().findByText('Unbekannter Titel')).toBeInTheDocument();
    expect(main().getByText('Teil der Serie «Andere Reihe» (Bd. 2).')).toBeInTheDocument();
  });

  it('zeigt einen Ladezustand', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    renderApp('/?q=9783492704793');
    expect(await main().findByText('Suche Buchdaten zu dieser ISBN …')).toBeInTheDocument();
  });

  it.each([
    ['nichts gefunden', () => stubLookup(fixture('dnb-notfound.xml')), 'Zu dieser ISBN wurden keine Buchdaten gefunden.'],
    ['Serverfehler', () => stubLookup(500, 500 as unknown as string), 'Die Buchdatenbanken sind gerade nicht erreichbar.'],
    ['offline', () => setOnline(false), 'Offline – die Buchdaten können gerade nicht nachgeschlagen werden.'],
  ])('meldet verständlich: %s', async (_, setup, message) => {
    setup();
    renderApp('/?q=9783492704793');
    expect(await main().findByText(message)).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Als neues Buch erfassen' })).toBeInTheDocument();
  });

  it('schlägt nicht nach, wenn das Buch schon erfasst ist oder die Suche keine ISBN ist', async () => {
    const fetch = stubLookup(fixture('dnb-9783492704793.xml'));
    await createBook(book('Kinder des Nebels', true, '9783492704793'));
    renderApp('/?q=9783492704793');
    expect(await main().findByText('✓ vorhanden')).toBeInTheDocument();
    renderApp('/?q=unbekannter titel');
    expect(await screen.findAllByText('✗ Nicht in deiner Sammlung')).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalled();
  });
});
