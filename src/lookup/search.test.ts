import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dnbSearchUrl, hasSearchTerms, openLibrarySearchUrl, searchBooks, searchDnb, searchOpenLibrary, words } from './search';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');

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

const DNB_HITS = fixture('dnb-search-kinder-des-nebels.xml');
const OL_HITS = fixture('ol-search-curse-breaker.json');
const DNB_NONE = fixture('dnb-notfound.xml');
const OL_NONE = fixture('ol-search-notfound.json');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('Suchbegriffe', () => {
  it.each([
    ['Kinder des Nebels', ['Kinder', 'des', 'Nebels']],
    ['  "Hüter" der Flamme?! ', ['Hüter', 'der', 'Flamme']],
    ['Band 2: Fallout', ['Band', '2', 'Fallout']],
    ['', []],
    [' – … ', []],
  ])('«%s» → %j', (text, expected) => {
    expect(words(text)).toEqual(expected);
  });

  it('braucht mindestens ein Wort in Titel oder Autor', () => {
    expect(hasSearchTerms({ title: '', author: '' })).toBe(false);
    expect(hasSearchTerms({ title: ' ?! ', author: ' ' })).toBe(false);
    expect(hasSearchTerms({ title: 'Momo', author: '' })).toBe(true);
    expect(hasSearchTerms({ title: '', author: 'Ende' })).toBe(true);
  });
});

describe('Adressen', () => {
  it('fragt die DNB wortweise nach Titel und Person', () => {
    const query = new URL(dnbSearchUrl({ title: 'Kinder des «Nebels»', author: 'Sanderson' })).searchParams;
    expect(query.get('query')).toBe('tit=Kinder and tit=des and tit=Nebels and per=Sanderson');
    expect(query.get('maximumRecords')).toBe('20');
    expect(query.get('recordSchema')).toBe('MARC21-xml');
  });

  it('fragt die DNB nur nach dem Autor, wenn kein Titel da ist', () => {
    expect(new URL(dnbSearchUrl({ title: '', author: 'Melinda Kucsera' })).searchParams.get('query')).toBe('per=Melinda and per=Kucsera');
  });

  it('fragt Open Library nur mit den ausgefüllten Feldern', () => {
    const both = new URL(openLibrarySearchUrl({ title: ' Curse Breaker ', author: 'Kucsera' })).searchParams;
    expect(both.get('title')).toBe('Curse Breaker');
    expect(both.get('author')).toBe('Kucsera');
    expect(both.get('limit')).toBe('20');
    const titleOnly = new URL(openLibrarySearchUrl({ title: 'Momo', author: '  ' })).searchParams;
    expect(titleOnly.has('author')).toBe(false);
    const authorOnly = new URL(openLibrarySearchUrl({ title: '', author: 'Ende' })).searchParams;
    expect(authorOnly.has('title')).toBe(false);
  });
});

describe('searchDnb (echte Antwort)', () => {
  it('liefert alle Ausgaben mit Titel, Autor, Format und ISBN', async () => {
    const hits = await searchDnb({ title: 'kinder des nebels', author: 'sanderson' }, { fetch: fakeFetch(DNB_HITS, '') });
    expect(hits).toHaveLength(8);
    for (const hit of hits) {
      expect(hit.source).toBe('dnb');
      expect(hit.authors).toContain('Brandon Sanderson');
    }
    expect(hits.filter((h) => h.title === 'Kinder des Nebels').length).toBeGreaterThan(3);
    expect(hits.some((h) => h.isbn13 === '9783492704793')).toBe(true);
    expect(new Set(hits.map((h) => h.format)).size).toBeGreaterThan(1);
  });

  it('liefert eine leere Liste ohne Treffer', async () => {
    expect(await searchDnb({ title: 'x', author: '' }, { fetch: fakeFetch(DNB_NONE, '') })).toEqual([]);
  });

  it('meldet HTTP-Fehler', async () => {
    await expect(searchDnb({ title: 'x', author: '' }, { fetch: fakeFetch(503, '') })).rejects.toThrow('DNB antwortet mit HTTP 503');
  });
});

describe('searchOpenLibrary (echte Antwort)', () => {
  it('findet die Indie-Reihe «Curse Breaker» mit ISBN-13', async () => {
    const hits = await searchOpenLibrary({ title: 'curse breaker', author: 'kucsera' }, { fetch: fakeFetch('', OL_HITS) });
    expect(hits.map((h) => h.title)).toContain('Curse Breaker Darkens');
    expect(hits[0]).toEqual({
      source: 'openlibrary',
      title: 'Curse Breaker',
      authors: ['Melinda Kucsera'],
      year: 2017,
      publisher: 'Melinda Kucsera',
      format: '',
      series: [],
      isbn13: '9780997214147',
    });
  });

  it('nimmt eine ISBN-10 als ISBN-13 und kommt mit fehlenden Angaben zurecht', async () => {
    const body = JSON.stringify({ docs: [{ title: 'Nur Titel', isbn: ['nix', '3608939776'] }, { title: '  ' }, { title: 'Ohne ISBN' }] });
    const hits = await searchOpenLibrary({ title: 'x', author: '' }, { fetch: fakeFetch('', body) });
    expect(hits).toEqual([
      { source: 'openlibrary', title: 'Nur Titel', authors: [], year: null, publisher: '', format: '', series: [], isbn13: '9783608939774' },
      { source: 'openlibrary', title: 'Ohne ISBN', authors: [], year: null, publisher: '', format: '', series: [], isbn13: null },
    ]);
  });

  it('liefert eine leere Liste ohne Treffer oder ohne «docs»', async () => {
    expect(await searchOpenLibrary({ title: 'x', author: '' }, { fetch: fakeFetch('', OL_NONE) })).toEqual([]);
    expect(await searchOpenLibrary({ title: 'x', author: '' }, { fetch: fakeFetch('', '{}') })).toEqual([]);
  });

  it('meldet HTTP-Fehler', async () => {
    await expect(searchOpenLibrary({ title: 'x', author: '' }, { fetch: fakeFetch('', 500) })).rejects.toThrow('Open Library antwortet mit HTTP 500');
  });
});

describe('searchBooks', () => {
  const query = { title: 'x', author: '' };

  it('zeigt die DNB-Treffer zuerst, dann Open Library', async () => {
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(DNB_HITS, OL_HITS) });
    expect(result.status).toBe('found');
    if (result.status !== 'found') return;
    expect(result.hits).toHaveLength(14);
    expect(result.failed).toEqual([]);
    expect(result.hits.slice(0, 8).every((h) => h.source === 'dnb')).toBe(true);
    expect(result.hits.slice(8).every((h) => h.source === 'openlibrary')).toBe(true);
  });

  it('zeigt eine ISBN nur einmal, Treffer ohne ISBN bleiben alle', async () => {
    const ol = JSON.stringify({ docs: [{ title: 'Doppelt', isbn: ['9783492704793'] }, { title: 'A' }, { title: 'B' }] });
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(DNB_HITS, ol) });
    if (result.status !== 'found') throw new Error(result.status);
    expect(result.hits.filter((h) => h.isbn13 === '9783492704793')).toHaveLength(1);
    expect(result.hits.find((h) => h.isbn13 === '9783492704793')!.source).toBe('dnb');
    expect(result.hits.slice(-2).map((h) => h.title)).toEqual(['A', 'B']);
  });

  it('nutzt die Treffer einer Quelle, wenn die andere ausfällt', async () => {
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(new TypeError('Failed to fetch'), OL_HITS) });
    expect(result.status === 'found' && result.hits.length).toBe(6);
    expect(result).toMatchObject({ failed: ['DNB'] });
  });

  it('meldet «nichts gefunden»', async () => {
    expect(await searchBooks(query, { online: true, fetch: fakeFetch(DNB_NONE, OL_NONE) })).toEqual({ status: 'not-found' });
  });

  it('meldet offline ohne Anfrage', async () => {
    const fetchFn = fakeFetch(DNB_HITS, OL_HITS);
    expect(await searchBooks(query, { online: false, fetch: fetchFn })).toEqual({ status: 'offline' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('meldet offline, wenn beide Quellen nicht erreichbar sind', async () => {
    const down = new TypeError('Failed to fetch');
    expect(await searchBooks(query, { online: true, fetch: fakeFetch(down, down) })).toEqual({ status: 'offline' });
  });

  it('meldet einen Fehler, wenn beide Quellen Fehler liefern', async () => {
    expect(await searchBooks(query, { online: true, fetch: fakeFetch(500, 502) })).toEqual({
      status: 'error',
      message: 'Die Buchdatenbanken sind gerade nicht erreichbar.',
    });
  });

  it('bricht nach der Zeitgrenze ab', async () => {
    const hanging = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('abgebrochen', 'AbortError')))),
    ) as unknown as typeof fetch;
    expect(await searchBooks(query, { online: true, fetch: hanging, timeoutMs: 20 })).toEqual({
      status: 'error',
      message: 'Zeitüberschreitung – die Buchdatenbanken antworten nicht.',
    });
  });

  it('nutzt ohne Angabe das fetch des Browsers', async () => {
    vi.stubGlobal('fetch', fakeFetch(DNB_NONE, OL_HITS));
    expect(await searchDnb(query)).toEqual([]);
    expect(await searchOpenLibrary(query)).toHaveLength(6);
    vi.unstubAllGlobals();
  });

  it('nutzt ohne Angabe den Online-Status des Browsers', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(await searchBooks(query)).toEqual({ status: 'offline' });
    vi.unstubAllGlobals();
  });
});

describe('searchBooks mit Google Books (echte Antworten)', () => {
  const query = { title: 'x', author: '' };

  it('fragt Google nur mit Schlüssel', async () => {
    const without = fakeFetch(DNB_NONE, OL_NONE, fixture('google-search-wandering-inn.json'));
    expect(await searchBooks(query, { online: true, fetch: without })).toEqual({ status: 'not-found' });
    expect(without).toHaveBeenCalledTimes(2);
  });

  it('findet mit Schlüssel «The Wandering Inn», das DNB und Open Library nicht kennen', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(DNB_NONE, OL_NONE, fixture('google-search-wandering-inn.json')) });
    if (result.status !== 'found') throw new Error(result.status);
    expect(result.hits).toHaveLength(10);
    expect(result.hits.every((h) => h.source === 'google')).toBe(true);
  });

  it('hängt Google hinten an und zeigt Ausgaben, die die DNB schon hat, nur einmal', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const result = await searchBooks(query, {
      online: true,
      fetch: fakeFetch(DNB_HITS, OL_NONE, fixture('google-search-kinder-des-nebels.json')),
    });
    if (result.status !== 'found') throw new Error(result.status);
    // 3 der 4 Google-Treffer hat die DNB schon; übrig bleibt «Des Nebels Kinder»
    expect(result.hits).toHaveLength(9);
    expect(result.hits.at(-1)).toMatchObject({ source: 'google', title: 'Des Nebels Kinder', isbn13: '9781477823200' });
  });

  it('ergänzt einen doppelten Treffer um Verlag und Serie aus Google, ohne seine Angaben zu ersetzen', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const ol = JSON.stringify({ docs: [{ title: 'The Wandering Inn', author_name: ['pirateaba'], first_publish_year: 2016, isbn: ['9780008836245'] }] });
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(DNB_NONE, ol, fixture('google-search-wandering-inn.json')) });
    if (result.status !== 'found') throw new Error(result.status);
    expect(result.hits.filter((h) => h.isbn13 === '9780008836245')).toEqual([
      {
        source: 'openlibrary',
        title: 'The Wandering Inn',
        authors: ['pirateaba'],
        year: 2016,
        publisher: 'HarperCollins UK',
        format: '',
        series: [{ name: 'The Wandering Inn', volumeLabel: '1' }],
        isbn13: '9780008836245',
      },
    ]);
  });

  it('nutzt die anderen Quellen, wenn das Google-Kontingent aufgebraucht ist', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key');
    const result = await searchBooks(query, { online: true, fetch: fakeFetch(DNB_HITS, OL_NONE, 429) });
    expect(result.status === 'found' && result.hits.length).toBe(8);
    expect(result).toMatchObject({ failed: ['Google Books'] });
  });
});
