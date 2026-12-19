import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleBooksKey, googleBooksUrl, googleSearchQuery, googleVolumeToHit, lookupGoogleBooks, searchGoogleBooks, splitGoogleTitle } from './googleBooks';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');
// Echte Antworten von Google Books (aufgezeichnet am 19.12.2026)
const WANDERING_INN = fixture('google-search-wandering-inn.json');
const CURSE_BREAKER_ISBN = fixture('google-isbn-9781949145281.json');

const reply = (body: string | number) =>
  vi.fn(async () => (typeof body === 'number' ? new Response('', { status: body }) : new Response(body))) as unknown as typeof fetch;

beforeEach(() => vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key'));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Schlüssel', () => {
  it('liest den Schlüssel aus der Umgebung und entfernt Leerzeichen', () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', '  abc  ');
    expect(googleBooksKey()).toBe('abc');
  });

  it('ist ohne Angabe leer', () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', undefined as unknown as string);
    expect(googleBooksKey()).toBe('');
  });

  it('fragt ohne Schlüssel gar nicht erst', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', '');
    const fetchFn = reply(WANDERING_INN);
    expect(await lookupGoogleBooks('9781949145281', { fetch: fetchFn })).toBeNull();
    expect(await searchGoogleBooks({ title: 'x', author: '' }, { fetch: fetchFn })).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('Adressen', () => {
  it('hängt Abfrage, Anzahl, Buchtyp und Schlüssel an', () => {
    const url = new URL(googleBooksUrl('isbn:9780000000002', 'k'));
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/books/v1/volumes');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'isbn:9780000000002', maxResults: '10', printType: 'books', key: 'k' });
  });

  it('sucht Titel- und Autorwörter einzeln', () => {
    expect(googleSearchQuery({ title: 'The «Wandering» Inn', author: 'pirateaba' })).toBe('intitle:The intitle:Wandering intitle:Inn inauthor:pirateaba');
    expect(googleSearchQuery({ title: '', author: 'Melinda Kucsera' })).toBe('inauthor:Melinda inauthor:Kucsera');
  });
});

describe('Treffer auswerten', () => {
  it('übernimmt Titel, Autor, Jahr, Verlag und bevorzugt die ISBN-13', () => {
    expect(
      googleVolumeToHit({
        title: ' The Wandering Inn ',
        authors: ['pirateaba', ' '],
        publisher: 'Independently Published',
        publishedDate: '2017-07-27',
        industryIdentifiers: [
          { type: 'ISBN_10', identifier: '3608939776' },
          { type: 'ISBN_13', identifier: '9780000000002' },
        ],
      }),
    ).toEqual({
      source: 'google',
      title: 'The Wandering Inn',
      authors: ['pirateaba'],
      year: 2017,
      publisher: 'Independently Published',
      format: '',
      series: [],
      isbn13: '9780000000002',
    });
  });

  it('wandelt eine ISBN-10 um und kommt ohne Angaben aus', () => {
    expect(googleVolumeToHit({ title: 'X', industryIdentifiers: [{ type: 'ISBN_10', identifier: '3608939776' }] }).isbn13).toBe('9783608939774');
    expect(googleVolumeToHit({})).toMatchObject({ title: '', authors: [], year: null, publisher: '', isbn13: null });
    expect(googleVolumeToHit({ industryIdentifiers: [{ type: 'ISBN_13', identifier: 'kaputt' }, { type: 'ISBN_13' }, {}] }).isbn13).toBeNull();
    expect(googleVolumeToHit({ publishedDate: 'unbekannt' }).year).toBeNull();
  });
});

describe('Serie im Titel', () => {
  it.each([
    ['Fae and Fare (The Wandering Inn Series, Book 3)', 'Fae and Fare', 'The Wandering Inn', '3'],
    ['Der Weg (Die Sturmlicht-Chroniken, Band 1)', 'Der Weg', 'Die Sturmlicht-Chroniken', '1'],
    ['Zwischenband (Reihe X, Vol. 2.5)', 'Zwischenband', 'Reihe X', '2.5'],
  ])('«%s» → «%s», Serie «%s» Bd. %s', (raw, title, name, volume) => {
    expect(splitGoogleTitle(raw)).toEqual({ title, series: [{ name, volumeLabel: volume }] });
  });

  it.each(['The Wandering Inn', 'Kinder des Nebels: Roman', 'Buch (Sonderausgabe)', 'The Wandering Inn 1'])('lässt «%s» unverändert', (raw) => {
    expect(splitGoogleTitle(raw)).toEqual({ title: raw, series: [] });
  });
});

describe('searchGoogleBooks (echte Antwort)', () => {
  it('findet «The Wandering Inn» mit ISBN und Serie; Bände ohne Titel fallen weg', async () => {
    const body = JSON.stringify({ items: [...JSON.parse(WANDERING_INN).items, { volumeInfo: {} }, {}] });
    const hits = await searchGoogleBooks({ title: 'wandering inn', author: '' }, { fetch: reply(body) });
    expect(hits).toHaveLength(10);
    expect(hits[0]).toMatchObject({ title: 'The Wandering Inn', authors: ['pirateaba'], isbn13: '9780063516359' });
    expect(hits[1]).toMatchObject({
      title: 'The Wandering Inn',
      isbn13: '9780008836245',
      series: [{ name: 'The Wandering Inn', volumeLabel: '1' }],
    });
    expect(hits.find((h) => h.title === 'Fae and Fare' && h.series.length > 0)!.series).toEqual([{ name: 'The Wandering Inn', volumeLabel: '3' }]);
  });

  it('nimmt Treffer ohne ISBN und ohne gültiges Jahr (Google kennt z. B. «101-01-01»)', async () => {
    const hits = await searchGoogleBooks({ title: 'curse breaker', author: 'kucsera' }, { fetch: reply(fixture('google-search-curse-breaker.json')) });
    expect(hits).toHaveLength(10);
    expect(hits.every((h) => h.authors.includes('Melinda Kucsera'))).toBe(true);
    expect(hits.find((h) => h.title === "Curse Breaker's Companion Books 1-4")).toMatchObject({ year: null, isbn13: null });
  });

  it('liefert eine leere Liste ohne Treffer', async () => {
    expect(await searchGoogleBooks({ title: 'x', author: '' }, { fetch: reply('{"totalItems":0}') })).toEqual([]);
  });

  it('meldet HTTP-Fehler, z. B. ein aufgebrauchtes Tageskontingent', async () => {
    await expect(searchGoogleBooks({ title: 'x', author: '' }, { fetch: reply(429) })).rejects.toThrow('Google Books antwortet mit HTTP 429');
  });

  it('nutzt ohne Angabe das fetch des Browsers', async () => {
    vi.stubGlobal('fetch', reply(WANDERING_INN));
    expect(await searchGoogleBooks({ title: 'x', author: '' })).toHaveLength(10);
  });
});

describe('lookupGoogleBooks (echte Antwort)', () => {
  it('kennt die E-Book-ISBN von «Curse Breaker», die DNB und Open Library nicht haben', async () => {
    const fetchFn = reply(CURSE_BREAKER_ISBN);
    expect(await lookupGoogleBooks('9781949145281', { fetch: fetchFn })).toEqual({
      source: 'google',
      title: 'Curse Breaker',
      authors: ['Melinda Kucsera'],
      year: 2026,
      publisher: '',
      format: '',
      series: [],
    });
    expect(new URL(String((fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0])).searchParams.get('q')).toBe('isbn:9781949145281');
  });

  it('liefert null ohne Treffer', async () => {
    expect(await lookupGoogleBooks('9781949145281', { fetch: reply('{"totalItems":0}') })).toBeNull();
  });
});
