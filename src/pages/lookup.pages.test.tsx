// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router';
import { AppRoutes } from '../App';
import { renderApp, resetDb } from '../test/render';
import { db } from '../db/db';
import { createBook, listBooks } from '../db/books';
import { createSeries, listSeries } from '../db/series';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, '../lookup/fixtures', name), 'utf8');
const main = () => within(screen.getByRole('main'));
const lookupStatus = () => screen.findByRole('status', { name: 'Nachschlagen' });

type Reply = string | Error | number | Promise<Response>;
/** Ersetzt fetch: DNB- und Open-Library-Anfragen bekommen die angegebene Antwort */
function stubFetch(dnb: Reply, ol: Reply = '{}') {
  const fetch = vi.fn(async (url: string) => {
    const reply = String(url).includes('dnb.de') ? dnb : ol;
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
  setOnline(true);
});

describe('ISBN nachschlagen beim Erfassen', () => {
  it('ist erst mit einer gültigen ISBN möglich', async () => {
    stubFetch(fixture('dnb-notfound.xml'));
    const { user } = renderApp('/buecher/neu');
    const button = main().getByRole('button', { name: 'Nachschlagen' });
    expect(button).toBeDisabled();
    await user.type(main().getByLabelText('ISBN'), '978-3-492-70479-4');
    expect(button).toBeDisabled();
    await user.clear(main().getByLabelText('ISBN'));
    await user.type(main().getByLabelText('ISBN'), '978-3-492-70479-3');
    expect(button).toBeEnabled();
  });

  it('füllt das Formular, schlägt die Serie vor und ordnet beim Speichern zu', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));

    expect(await lookupStatus()).toHaveTextContent(
      '✓ Gefunden bei der Deutschen Nationalbibliothek. Übernommen: Titel, Autor(en), Jahr, Format, Verlag.',
    );
    expect(main().getByLabelText(/Titel/)).toHaveValue('Kinder des Nebels');
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Brandon Sanderson');
    expect(main().getByLabelText('Jahr')).toHaveValue('2018');
    expect(main().getByLabelText('Format')).toHaveValue('Broschur');
    expect(main().getByLabelText('Verlag')).toHaveValue('Piper');
    const suggestion = main().getByRole('checkbox', { name: /Zur Serie «Die Nebelgeborenen» hinzufügen · Bd\. 1/ });
    expect(suggestion).toBeChecked();

    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(await main().findByRole('link', { name: 'Die Nebelgeborenen · Bd. 1' })).toBeInTheDocument();
    expect((await db.editions.toArray())[0]!.source).toBe('dnb');
    const [series] = await listSeries();
    expect(series).toMatchObject({ name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'] });
  });

  it('überschreibt bereits Eingetipptes nicht', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'Mein eigener Titel');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent('Übernommen: Autor(en), Jahr, Format, Verlag.');
    expect(main().getByLabelText(/Titel/)).toHaveValue('Mein eigener Titel');
  });

  it('meldet, wenn alle Felder schon ausgefüllt waren', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'T');
    await user.type(main().getByLabelText('Autor(en)'), 'A');
    await user.type(main().getByLabelText('Jahr'), '2000');
    await user.selectOptions(main().getByLabelText('Format'), 'Hardcover');
    await user.type(main().getByLabelText('Verlag'), 'V');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent('Alle Felder waren schon ausgefüllt.');
  });

  it('entfernt Fehlermeldungen bei Feldern, die das Nachschlagen füllt', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('Jahr'), '1');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(main().getByText('Bitte einen Titel eingeben.')).toBeInTheDocument();
    await user.clear(main().getByLabelText('Jahr'));
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    expect(main().queryByText('Bitte einen Titel eingeben.')).not.toBeInTheDocument();
  });

  it('entfernt auch eine Jahr-Fehlermeldung, wenn das Jahr gefüllt wird', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText(/Titel/), 'X');
    await user.type(main().getByLabelText('Jahr'), '12');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(main().getByLabelText('Jahr')).toHaveAttribute('aria-invalid', 'true');
    await user.clear(main().getByLabelText('Jahr'));
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    // Jahr-Fehler ist nach dem Leeren schon weg; erneut auslösen und dann nachschlagen
    await user.type(main().getByLabelText('Jahr'), '1');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await user.clear(main().getByLabelText('Jahr'));
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    expect(main().getByLabelText('Jahr')).toHaveValue('2018');
    expect(main().getByLabelText('Jahr')).not.toHaveAttribute('aria-invalid');
  });

  it('ordnet nicht zu, wenn der Serienvorschlag abgewählt wird', async () => {
    stubFetch(fixture('dnb-9783492706643.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492706643');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    // Zwei Vorschläge: Wax und Wayne (Bd. 1) und Die Nebelgeborenen (Bd. 4); nur den zweiten behalten
    await user.click(main().getByRole('checkbox', { name: /Wax und Wayne/ }));
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(await main().findByRole('link', { name: 'Die Nebelgeborenen · Bd. 4' })).toBeInTheDocument();
    expect(main().queryByRole('link', { name: /Wax und Wayne/ })).not.toBeInTheDocument();
    expect((await listSeries()).map((s) => s.name)).toEqual(['Die Nebelgeborenen']);
  });

  it('nutzt eine bestehende Serie gleichen Namens statt eine neue anzulegen', async () => {
    const id = await createSeries({ name: 'die nebelgeborenen', authors: [], totalVolumes: 7, status: 'completed', notes: '' });
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(await main().findByRole('link', { name: 'die nebelgeborenen · Bd. 1' })).toHaveAttribute('href', `/serien/${id}`);
    expect(await listSeries()).toHaveLength(1);
  });

  it('kombiniert die Quellen (Harry Potter: Serie von Open Library)', async () => {
    stubFetch(fixture('dnb-9783551551672.xml'), fixture('ol-9783551551672.json'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '3-551-55167-7');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent('Gefunden bei der Deutschen Nationalbibliothek und Open Library.');
    expect(main().getByRole('checkbox', { name: /«Harry Potter» hinzufügen · Bd\. 1/ })).toBeChecked();
  });

  it('zeigt Vorschläge ohne Bandnummer im Wortlaut bzw. als «ohne Band»', async () => {
    stubFetch(fixture('dnb-9783407814104.xml'));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783407814104');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    expect(main().getByRole('checkbox', { name: /«Warrior cats» hinzufügen · Staffel 8/ })).toBeInTheDocument();
    vi.unstubAllGlobals();
    stubFetch(fixture('dnb-notfound.xml'), fixture('ol-9783492704793.json'));
    await user.clear(main().getByLabelText('ISBN'));
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await main().findByRole('checkbox', { name: /«Die Nebelgeborenen» hinzufügen · ohne Band/ })).toBeInTheDocument();
  });

  it('lässt das Jahr leer, wenn die Quelle keines kennt', async () => {
    stubFetch(fixture('dnb-notfound.xml'), JSON.stringify({ 'ISBN:9783492704793': { details: { title: 'Ohne Jahr' } } }));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent('Gefunden bei Open Library. Übernommen: Titel.');
    expect(main().getByLabelText('Jahr')).toHaveValue('');
  });

  it('zeigt einen Ladezustand und sperrt den Knopf während der Suche', async () => {
    let answer!: (r: Response) => void;
    stubFetch(new Promise<Response>((r) => (answer = r)));
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent('Suche bei der Deutschen Nationalbibliothek und Open Library …');
    expect(main().getByRole('button', { name: 'Nachschlagen' })).toBeDisabled();
    await act(async () => answer(new Response(fixture('dnb-notfound.xml'))));
    expect(await lookupStatus()).toHaveTextContent('Zu dieser ISBN wurde nichts gefunden.');
  });

  it.each([
    ['nichts gefunden', () => stubFetch(fixture('dnb-notfound.xml'), '{}'), 'Zu dieser ISBN wurde nichts gefunden. Tipp: Titel oder Autor eintragen und «Online nach Titel und Autor suchen» tippen'],
    ['keine Verbindung', () => stubFetch(new TypeError('Failed to fetch'), new TypeError('Failed to fetch')), 'Keine Internetverbindung. Bitte die Angaben von Hand eintragen.'],
    ['Serverfehler', () => stubFetch(500, 500), 'Die Buchdatenbanken sind gerade nicht erreichbar. Bitte später erneut versuchen oder von Hand eintragen.'],
  ])('meldet verständlich: %s', async (_, setup, message) => {
    setup();
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    expect(await lookupStatus()).toHaveTextContent(message);
    expect(main().queryByRole('group', { name: 'Serienvorschläge' })).not.toBeInTheDocument();
  });

  it('sperrt das Nachschlagen offline und gibt es wieder frei, sobald das Netz zurück ist', async () => {
    stubFetch(fixture('dnb-9783492704793.xml'));
    setOnline(false);
    const { user } = renderApp('/buecher/neu');
    await user.type(main().getByLabelText('ISBN'), '9783492704793');
    expect(main().getByRole('button', { name: 'Nachschlagen' })).toBeDisabled();
    expect(main().getByText('Offline: Nachschlagen braucht eine Internetverbindung.')).toBeInTheDocument();
    act(() => setOnline(true));
    expect(main().getByRole('button', { name: 'Nachschlagen' })).toBeEnabled();
    expect(main().queryByText(/Offline:/)).not.toBeInTheDocument();
  });

  it('schlägt automatisch nach, wenn eine ISBN aus der Flohmarkt-Suche übernommen wird', async () => {
    const fetch = stubFetch(fixture('dnb-9783453316911.xml'));
    renderApp('/buecher/neu?q=978-3-453-31691-1');
    expect(await main().findByText('✓ Gefunden')).toBeInTheDocument();
    expect(main().getByLabelText(/Titel/)).toHaveValue('Der Marsianer');
    expect(main().getByLabelText('Format')).toHaveValue('Taschenbuch');
    expect(fetch).toHaveBeenCalledTimes(2); // DNB und Open Library je einmal
  });

  it('beginnt neu, wenn die Adresse direkt von einer Erfassen-Seite zur nächsten wechselt', async () => {
    const seriesId = await createSeries({ name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: null, status: 'unknown', notes: '' });
    stubFetch(fixture('dnb-9783453316911.xml'));
    const user = userEvent.setup();
    // Verlauf mit zwei Erfassen-Adressen; «Vor» springt ohne Umweg von der einen zur anderen
    function Forward() {
      const navigate = useNavigate();
      return <button onClick={() => navigate(1)}>Vor</button>;
    }
    render(
      <MemoryRouter initialEntries={[`/buecher/neu?serie=${seriesId}&band=1`, '/buecher/neu?q=9783453316911']} initialIndex={0}>
        <AppRoutes />
        <Forward />
      </MemoryRouter>,
    );
    expect(await main().findByText(/Wird der Serie/)).toBeInTheDocument();
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Brandon Sanderson');

    await user.click(screen.getByRole('button', { name: 'Vor' }));
    expect(await main().findByText('✓ Gefunden')).toBeInTheDocument();
    expect(main().getByLabelText('ISBN')).toHaveValue('9783453316911');
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Andy Weir');
    expect(main().queryByText(/Wird der Serie/)).not.toBeInTheDocument();
  });

  it('schlägt bei Text aus der Suche nicht automatisch nach', () => {
    const fetch = stubFetch('');
    renderApp('/buecher/neu?q=Der%20Marsianer');
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Nachschlagen' })).not.toBeInTheDocument();
  });

  it('bietet keine Serienvorschläge an, wenn das Buch aus einer Serie heraus erfasst wird', async () => {
    const seriesId = await createSeries({ name: 'Meine Serie', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    stubFetch(fixture('dnb-9783492704793.xml'));
    const { user } = renderApp(`/buecher/neu?serie=${seriesId}&band=1`);
    await user.type(await main().findByLabelText('ISBN'), '9783492704793');
    await user.click(main().getByRole('button', { name: 'Nachschlagen' }));
    await lookupStatus();
    expect(main().queryByRole('group', { name: 'Serienvorschläge' })).not.toBeInTheDocument();
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'Meine Serie' });
    expect((await listSeries()).map((s) => s.name)).toEqual(['Meine Serie']);
  });

  it('bietet das Nachschlagen beim Bearbeiten nicht an', async () => {
    const id = await createBook({ title: 'X', authors: [], year: null, isbn: '9783492704793', publisher: '', format: '', owned: true, notes: '' });
    renderApp(`/buecher/${id}/bearbeiten`);
    await main().findByLabelText(/Titel/);
    expect(main().queryByRole('button', { name: 'Nachschlagen' })).not.toBeInTheDocument();
    expect(await listBooks()).toHaveLength(1);
  });
});
