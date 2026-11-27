import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { lookupOpenLibrary, openLibraryFormat, openLibraryToBook, openLibraryUrl } from './openLibrary';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');
const respond = (body: string, status = 200) => vi.fn().mockResolvedValue(new Response(body, { status }));
const lookup = (isbn: string) => lookupOpenLibrary(isbn, { fetch: respond(fixture(`ol-${isbn}.json`)) });

describe('openLibraryFormat', () => {
  it.each([
    ['Taschenbuch', 'Taschenbuch'],
    ['Paperback', 'Paperback'],
    ['Hardcover', 'Hardcover'],
    ['hardback', 'Hardcover'],
    ['Gebunden', 'Hardcover'],
    ['ebook', 'E-Book'],
    ['E-Book', 'E-Book'],
    ['Electronic resource', 'E-Book'],
    ['Kindle Edition', 'E-Book'],
    ['Audio CD', 'Hörbuch'],
    ['Hörbuch', 'Hörbuch'],
    ['Mass Market Paperback', ''],
    ['', ''],
    [undefined, ''],
  ])('«%s» → «%s»', (input, expected) => {
    expect(openLibraryFormat(input)).toBe(expected);
  });
});

describe('lookupOpenLibrary – echte Antworten', () => {
  it('Harry Potter: Serie aus «Harry Potter, Band 1»', async () => {
    expect(await lookup('9783551551672')).toEqual({
      source: 'openlibrary',
      title: 'Harry Potter und der Stein der Weisen',
      authors: [],
      year: 2000,
      publisher: 'Carlsen',
      format: 'Paperback',
      series: [{ name: 'Harry Potter', volumeLabel: 'Band 1' }],
    });
  });

  it('Der Zeitdieb: Verlagsreihe «Goldmann -- 45739» wird aussortiert', async () => {
    expect(await lookup('9783442457397')).toMatchObject({ authors: ['Terry Pratchett'], format: 'Taschenbuch', series: [] });
  });

  it('Der Marsianer: Verlagsreihe «Heyne TB 31691» wird aussortiert, Jahr aus «2015 October»', async () => {
    expect(await lookup('9783453316911')).toMatchObject({ year: 2015, publisher: 'Wilhelm Heyne Verlag', series: [] });
  });

  it('Kinder des Nebels: Serie ohne Band, Jahr aus «01.03.2018»', async () => {
    expect(await lookup('9783492704793')).toMatchObject({ year: 2018, series: [{ name: 'Die Nebelgeborenen', volumeLabel: '' }] });
  });

  it('liefert null, wenn Open Library das Buch nicht kennt', async () => {
    expect(await lookupOpenLibrary('9780000000002', { fetch: respond(fixture('ol-notfound.json')) })).toBeNull();
  });

  it('fragt die richtige Adresse ab', async () => {
    const fetch = respond('{}');
    await lookupOpenLibrary('9783492704793', { fetch });
    expect(fetch).toHaveBeenCalledWith(openLibraryUrl('9783492704793'), { signal: undefined });
    expect(openLibraryUrl('9783492704793')).toBe('https://openlibrary.org/api/books?bibkeys=ISBN:9783492704793&format=json&jscmd=details');
  });

  it('meldet Serverfehler', async () => {
    await expect(lookupOpenLibrary('9783492704793', { fetch: respond('', 500) })).rejects.toThrow('Open Library antwortet mit HTTP 500');
  });

  it('nutzt ohne Angabe das globale fetch', async () => {
    const fetch = respond('{}');
    vi.stubGlobal('fetch', fetch);
    await lookupOpenLibrary('9780000000002');
    expect(fetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

describe('openLibraryToBook – Grenzfälle', () => {
  it('kommt mit leeren Angaben zurecht', () => {
    expect(openLibraryToBook({})).toEqual({ source: 'openlibrary', title: '', authors: [], year: null, publisher: '', format: '', series: [] });
  });

  it('wandelt zerlegte Umlaute in die übliche Form um', () => {
    expect(openLibraryToBook({ title: 'Hu\u0308ter', series: ['Die Nebelgebo\u0308renen'] })).toMatchObject({
      title: 'Hüter',
      series: [{ name: 'Die Nebelgebörenen', volumeLabel: '' }],
    });
  });

  it('überspringt Autoren ohne Namen', () => {
    expect(openLibraryToBook({ authors: [{ name: ' Andy Weir ' }, {}] }).authors).toEqual(['Andy Weir']);
  });
});
