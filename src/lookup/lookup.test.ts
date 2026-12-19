import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupIsbn, mergeBookData } from './lookup';
import type { BookData } from './types';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');

/** Simuliert beide Quellen: DNB-Antwort und Open-Library-Antwort je als Text, Fehler oder Statuscode */
type Reply = string | Error | number;
function fakeFetch(dnb: Reply, ol: Reply, google: Reply = '{}') {
  return vi.fn(async (url: string | URL | Request) => {
    const address = String(url);
    const reply = address.includes('dnb.de') ? dnb : address.includes('googleapis.com') ? google : ol;
    if (reply instanceof Error) throw reply;
    if (typeof reply === 'number') return new Response('', { status: reply });
    return new Response(reply, { status: 200 });
  }) as unknown as typeof fetch;
}

const data = (overrides: Partial<BookData>): BookData => ({
  source: 'dnb', title: '', authors: [], year: null, publisher: '', format: '', series: [], ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('mergeBookData mit drei Quellen', () => {
  it('füllt Lücken aus der dritten Quelle und nennt nur verwendete Quellen', () => {
    const dnb = data({ title: 'Titel DNB' });
    const ol = data({ source: 'openlibrary', title: 'Titel OL' });
    const google = data({ source: 'google', title: 'Titel Google', authors: ['pirateaba'], year: 2017 });
    expect(mergeBookData(dnb, ol, google)).toEqual({
      data: { ...dnb, authors: ['pirateaba'], year: 2017 },
      sources: ['dnb', 'google'],
    });
  });

  it('nimmt Google allein, wenn die anderen nichts haben', () => {
    const google = data({ source: 'google', title: 'X' });
    expect(mergeBookData(null, null, google)).toEqual({ data: google, sources: ['google'] });
  });
});

describe('mergeBookData', () => {
  it('liefert null ohne Daten', () => {
    expect(mergeBookData(null, null)).toBeNull();
  });

  it('nimmt eine einzelne Quelle unverändert', () => {
    const ol = data({ source: 'openlibrary', title: 'X' });
    expect(mergeBookData(null, ol)).toEqual({ data: ol, sources: ['openlibrary'] });
    const dnb = data({ title: 'Y' });
    expect(mergeBookData(dnb, null)).toEqual({ data: dnb, sources: ['dnb'] });
  });

  it('bevorzugt die erste Quelle und meldet die zweite nicht, wenn sie nichts beiträgt', () => {
    const dnb = data({ title: 'A', authors: ['X'], year: 2000, publisher: 'P', format: 'Hardcover', series: [{ name: 'S', volumeLabel: '1' }] });
    const ol = data({ source: 'openlibrary', title: 'B', authors: ['Y'], year: 2001, publisher: 'Q', format: 'Paperback', series: [{ name: 'T', volumeLabel: '' }] });
    expect(mergeBookData(dnb, ol)).toEqual({ data: dnb, sources: ['dnb'] });
  });

  it.each([
    ['title', { title: '' }, { title: 'B' }],
    ['authors', { authors: [] }, { authors: ['Y'] }],
    ['year', { year: null }, { year: 2001 }],
    ['publisher', { publisher: '' }, { publisher: 'Q' }],
    ['format', { format: '' }, { format: 'Paperback' }],
    ['series', { series: [] }, { series: [{ name: 'T', volumeLabel: '' }] }],
  ] as [keyof BookData, Partial<BookData>, Partial<BookData>][])('füllt fehlendes Feld «%s» aus der zweiten Quelle', (field, missing, present) => {
    const full = { title: 'A', authors: ['X'], year: 2000, publisher: 'P', format: 'Hardcover', series: [{ name: 'S', volumeLabel: '1' }] };
    const merged = mergeBookData(data({ ...full, ...missing }), data({ source: 'openlibrary', ...full, ...present }))!;
    expect(merged.data[field]).toEqual(present[field]);
    expect(merged.sources).toEqual(['dnb', 'openlibrary']);
  });
});

describe('lookupIsbn', () => {
  it('kombiniert DNB und Open Library (Harry Potter: Serie nur bei Open Library)', async () => {
    const result = await lookupIsbn('9783551551672', {
      online: true,
      fetch: fakeFetch(fixture('dnb-9783551551672.xml'), fixture('ol-9783551551672.json')),
    });
    expect(result).toEqual({
      status: 'found',
      sources: ['dnb', 'openlibrary'],
      data: {
        source: 'dnb',
        title: 'Harry Potter und der Stein der Weisen',
        authors: ['J. K. Rowling'],
        year: 1998,
        publisher: 'Carlsen',
        format: 'Hardcover',
        series: [{ name: 'Harry Potter', volumeLabel: 'Band 1' }],
      },
    });
  });

  it('nutzt nur die DNB, wenn Open Library nichts beiträgt', async () => {
    const result = await lookupIsbn('9783492704793', {
      online: true,
      fetch: fakeFetch(fixture('dnb-9783492704793.xml'), fixture('ol-notfound.json')),
    });
    expect(result).toMatchObject({ status: 'found', sources: ['dnb'], data: { title: 'Kinder des Nebels' } });
  });

  it('greift auf Open Library zurück, wenn die DNB ausfällt', async () => {
    const result = await lookupIsbn('9783453316911', { online: true, fetch: fakeFetch(503, fixture('ol-9783453316911.json')) });
    expect(result).toMatchObject({ status: 'found', sources: ['openlibrary'], data: { title: 'Der Marsianer' } });
  });

  it('meldet «nicht gefunden», wenn keine Quelle das Buch kennt', async () => {
    const result = await lookupIsbn('9780000000002', { online: true, fetch: fakeFetch(fixture('dnb-notfound.xml'), '{}') });
    expect(result).toEqual({ status: 'not-found' });
  });

  it('meldet «offline» ohne Anfrage, wenn das Gerät offline ist', async () => {
    const fetch = fakeFetch('', '');
    expect(await lookupIsbn('9783492704793', { online: false, fetch })).toEqual({ status: 'offline' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('liest den Online-Status aus dem Browser, wenn nichts angegeben ist', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(await lookupIsbn('9783492704793')).toEqual({ status: 'offline' });
  });

  it('meldet «offline», wenn beide Quellen nicht erreichbar sind (Netzwerkfehler)', async () => {
    const result = await lookupIsbn('9783492704793', { online: true, fetch: fakeFetch(new TypeError('Failed to fetch'), new TypeError('Failed to fetch')) });
    expect(result).toEqual({ status: 'offline' });
  });

  it('meldet einen Fehler, wenn eine Quelle fehlschlägt und die andere nichts findet', async () => {
    const result = await lookupIsbn('9783492704793', { online: true, fetch: fakeFetch(500, '{}') });
    expect(result).toEqual({ status: 'error', message: 'Nichts gefunden. DNB antwortet gerade nicht.' });
  });

  it('meldet nicht «offline», wenn nur eine Quelle wegen des Netzwerks ausfällt', async () => {
    const result = await lookupIsbn('9783492704793', { online: true, fetch: fakeFetch(fixture('dnb-notfound.xml'), new TypeError('Failed to fetch')) });
    expect(result).toEqual({ status: 'error', message: 'Nichts gefunden. Open Library antwortet gerade nicht.' });
  });

  it('meldet einen Fehler, wenn alle Quellen mit Serverfehlern antworten', async () => {
    const result = await lookupIsbn('9783492704793', { online: true, fetch: fakeFetch(500, 503) });
    expect(result).toEqual({ status: 'error', message: 'Die Buchdatenbanken sind gerade nicht erreichbar.' });
  });

  it('bricht nach der Zeitgrenze ab und meldet eine Zeitüberschreitung', async () => {
    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Abgebrochen', 'AbortError')));
        }),
    ) as unknown as typeof fetch;
    const result = await lookupIsbn('9783492704793', { online: true, fetch: hanging, timeoutMs: 20 });
    expect(result).toEqual({ status: 'error', message: 'Zeitüberschreitung – die Buchdatenbanken antworten nicht.' });
  });

  it('nutzt ohne Angabe eine Zeitgrenze von 10 Sekunden', async () => {
    vi.useFakeTimers();
    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Abgebrochen', 'AbortError')));
        }),
    ) as unknown as typeof fetch;
    const pending = lookupIsbn('9783492704793', { online: true, fetch: hanging });
    await vi.advanceTimersByTimeAsync(9_999);
    let settled = false;
    void pending.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).status).toBe('error');
  });
});

describe('lookupIsbn mit Google Books', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('findet mit Schlüssel die E-Book-ISBN von «Curse Breaker», die nur Google kennt', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const result = await lookupIsbn('9781949145281', {
      online: true,
      fetch: fakeFetch(fixture('dnb-notfound.xml'), '{}', fixture('google-isbn-9781949145281.json')),
    });
    expect(result).toMatchObject({ status: 'found', sources: ['google'], data: { title: 'Curse Breaker', authors: ['Melinda Kucsera'], year: 2026 } });
  });

  it('nennt Google, wenn nur Google ausfällt (z. B. Schlüssel abgelehnt)', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    expect(await lookupIsbn('9781949145281', { online: true, fetch: fakeFetch(fixture('dnb-notfound.xml'), '{}', 403) })).toEqual({
      status: 'error',
      message: 'Nichts gefunden. Google Books antwortet gerade nicht.',
    });
  });

  it('meldet mit Schlüssel «offline» nur, wenn alle drei Quellen nicht erreichbar sind', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const down = new TypeError('Failed to fetch');
    expect(await lookupIsbn('9781949145281', { online: true, fetch: fakeFetch(down, down, down) })).toEqual({ status: 'offline' });
    expect(await lookupIsbn('9781949145281', { online: true, fetch: fakeFetch(down, down, '{}') })).toEqual({
      status: 'error',
      message: 'Nichts gefunden. DNB und Open Library antworten gerade nicht.',
    });
  });

  it('meldet «nichts gefunden», wenn auch Google nichts kennt', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    expect(await lookupIsbn('9781949145281', { online: true, fetch: fakeFetch(fixture('dnb-notfound.xml'), '{}', '{"totalItems":0}') })).toEqual({
      status: 'not-found',
    });
  });
});
