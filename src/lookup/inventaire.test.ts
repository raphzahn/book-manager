import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { labelsUrl, ordinalsQuery, searchSeries, seriesPartsUrl, seriesSearchUrl, seriesVolumes, wikidataOrdinals } from './inventaire';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');

/** fetch, das je nach Adresse eine aufgezeichnete Antwort liefert */
function fakeFetch(series: string, wikidata: string | Error | null = `wikidata-ordinals-${series}.json`) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('query.wikidata.org')) {
      if (wikidata instanceof Error) throw wikidata;
      return new Response(wikidata ? fixture(wikidata) : '{"results":{"bindings":[]}}');
    }
    if (url.includes('serie-parts')) return new Response(fixture(`inventaire-parts-${series}.json`));
    if (url.includes('by-uris')) return new Response(fixture(`inventaire-labels-${series}.json`));
    return new Response('', { status: 404 });
  });
}

describe('Adressen', () => {
  it('sucht Serien auf Deutsch, höchstens 10, ohne Leerraum am Rand', () => {
    const url = new URL(seriesSearchUrl('  Die Nebelgeborenen '));
    expect(url.origin + url.pathname).toBe('https://inventaire.io/api/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ types: 'series', search: 'Die Nebelgeborenen', lang: 'de', limit: '10' });
  });

  it('fragt die Teile einer Serie und die Titel mehrerer Werke ab', () => {
    expect(new URL(seriesPartsUrl('wd:Q268100')).searchParams.get('uri')).toBe('wd:Q268100');
    const labels = new URL(labelsUrl(['wd:Q1', 'wd:Q2'])).searchParams;
    expect(labels.get('uris')).toBe('wd:Q1|wd:Q2');
    expect(labels.get('attributes')).toBe('labels');
  });

  it('baut die Wikidata-Abfrage für die Bandnummern', () => {
    expect(ordinalsQuery('wd:Q268100', ['wd:Q1', 'wd:Q2'])).toBe(
      'SELECT ?w ?o WHERE { VALUES ?w { wd:Q1 wd:Q2 } ?w p:P179 ?s . ?s ps:P179 wd:Q268100 ; pq:P1545 ?o }',
    );
  });
});

describe('searchSeries', () => {
  it('liefert die Serien in der Reihenfolge von Inventaire', async () => {
    const found = await searchSeries('Die Nebelgeborenen', { fetch: vi.fn().mockResolvedValue(new Response(fixture('inventaire-search-nebelgeborene.json'))) });
    expect(found).toHaveLength(10);
    expect(found[0]).toEqual({ uri: 'wd:Q268100', name: 'Mistborn-Reihe', description: 'Fantasy-Romanreihe von Brandon Sanderson' });
  });

  it('liefert eine leere Liste, wenn nichts passt', async () => {
    expect(await searchSeries('xqzvw', { fetch: vi.fn().mockResolvedValue(new Response(fixture('inventaire-search-notfound.json'))) })).toEqual([]);
  });

  it('lässt Treffer ohne Namen weg und ergänzt fehlende Beschreibungen', async () => {
    const body = JSON.stringify({ results: [{ uri: 'wd:Q1' }, { uri: 'wd:Q2', label: 'Zwei' }] });
    expect(await searchSeries('x', { fetch: vi.fn().mockResolvedValue(new Response(body)) })).toEqual([{ uri: 'wd:Q2', name: 'Zwei', description: '' }]);
  });

  it('meldet HTTP-Fehler', async () => {
    await expect(searchSeries('x', { fetch: vi.fn().mockResolvedValue(new Response('', { status: 500 })) })).rejects.toThrow('HTTP 500');
  });

  it('gibt Netzfehler weiter und reicht das Abbruchsignal durch', async () => {
    const signal = new AbortController().signal;
    const fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(searchSeries('x', { fetch, signal })).rejects.toThrow(TypeError);
    expect(fetch.mock.calls[0]![1]).toEqual({ signal });
  });
});

describe('seriesVolumes', () => {
  it('ergänzt Nummern aus Wikidata, sortiert nach Band und lässt Unterserien weg (Nebelgeborene)', async () => {
    const volumes = await seriesVolumes('wd:Q268100', { fetch: fakeFetch('Q268100') });
    expect(volumes.map((v) => `${v.volumeLabel || '–'} ${v.title} ${v.date}`)).toEqual([
      '1 Kinder des Nebels 2006-07-17',
      '2 Krieger des Feuers 2007-08-21',
      '3 Herrscher des Lichts 2008-10-14',
      '4 Jäger der Macht 2011-11-08',
      '5 Schatten über Elantel 2015-10-06',
      '6 Bänder der Trauer 2016-01-26',
      '7 Mistborn: The Lost Metal 2022-11-15',
      '– Mistborn: Secret History 2016-01-30',
    ]);
    expect(volumes[0]).toMatchObject({ uri: 'wd:Q2778373', volumeNumber: 1 });
    expect(volumes[7]!.volumeNumber).toBeNull();
  });

  it('fragt Wikidata nur nach Werken ohne Nummer', async () => {
    const fetch = fakeFetch('Q268100');
    await seriesVolumes('wd:Q268100', { fetch });
    const query = new URL(String(fetch.mock.calls.find(([u]) => String(u).includes('wikidata'))![0])).searchParams.get('query')!;
    expect(query).toContain('wd:Q2778373');
    expect(query).not.toContain('wd:Q16387049');
  });

  it('nutzt ohne Antwort von Wikidata die Nummern von Inventaire', async () => {
    const volumes = await seriesVolumes('wd:Q268100', { fetch: fakeFetch('Q268100', new TypeError('Failed to fetch')) });
    expect(volumes.filter((v) => v.volumeNumber !== null).map((v) => v.volumeLabel)).toEqual(['5', '6']);
    expect(volumes).toHaveLength(8);
  });

  it('behält Bände ohne Datum und nimmt Titel in anderen Sprachen (Eis und Feuer)', async () => {
    const volumes = await seriesVolumes('wd:Q45875', { fetch: fakeFetch('Q45875', null) });
    expect(volumes.slice(0, 7).map((v) => `${v.volumeLabel} ${v.title} ${v.date || '?'}`)).toEqual([
      '1 A Game of Thrones 1996-08-09',
      '2 A Clash of Kings 1998-11-16',
      '3 Sturm der Schwerter 2000-08-08',
      '4 Krähenfest 2005-10-26',
      '5 Ein Tanz mit Drachen 2011-07-12',
      '6 The Winds of Winter ?',
      '7 A Dream of Spring ?',
    ]);
    expect(volumes).toHaveLength(13);
  });

  it('fragt bei Serien ohne Werke nichts weiter ab', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ parts: [{ uri: 'wd:Q9', type: 'serie' }] })));
    expect(await seriesVolumes('wd:Q1', { fetch })).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('lässt Werke ohne Titel weg und ordnet gleiche Nummern nach Datum', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('serie-parts')) {
        return new Response(JSON.stringify({ parts: [
          { uri: 'inv:b', type: 'work', ordinal: '2', date: '2010' },
          { uri: 'inv:a', type: 'work', ordinal: '2', date: '2001' },
          { uri: 'inv:c', type: 'work', ordinal: '1' },
          { uri: 'inv:d', type: 'work', ordinal: '3' },
        ] }));
      }
      return new Response(JSON.stringify({ entities: { 'inv:a': { labels: { fr: 'Deux' } }, 'inv:b': { labels: { de: 'Zwei' } }, 'inv:d': { labels: {} } } }));
    });
    const volumes = await seriesVolumes('inv:x', { fetch });
    expect(volumes.map((v) => v.title)).toEqual(['Deux', 'Zwei']);
    // Inventaire-eigene Serie: keine Wikidata-Abfrage
    expect(fetch.mock.calls.some(([u]) => String(u).includes('wikidata'))).toBe(false);
  });

  it('meldet einen Fehler bei den Titeln', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('serie-parts') ? new Response(fixture('inventaire-parts-Q45875.json')) : new Response('', { status: 503 }),
    );
    await expect(seriesVolumes('wd:Q45875', { fetch })).rejects.toThrow('HTTP 503');
  });
});

describe('wikidataOrdinals', () => {
  it('nimmt pro Werk die erste Nummer', async () => {
    const body = JSON.stringify({ results: { bindings: [
      { w: { value: 'http://www.wikidata.org/entity/Q1' }, o: { value: '3' } },
      { w: { value: 'http://www.wikidata.org/entity/Q1' }, o: { value: '9' } },
    ] } });
    const ordinals = await wikidataOrdinals('wd:Q9', ['wd:Q1', 'inv:x'], { fetch: vi.fn().mockResolvedValue(new Response(body)) });
    expect([...ordinals]).toEqual([['wd:Q1', '3']]);
  });

  it('fragt nicht, wenn keine Wikidata-Werke dabei sind, und schluckt HTTP-Fehler', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 429 }));
    expect((await wikidataOrdinals('wd:Q9', ['inv:x'], { fetch })).size).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
    expect((await wikidataOrdinals('wd:Q9', ['wd:Q1'], { fetch })).size).toBe(0);
  });
});
