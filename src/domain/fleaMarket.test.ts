import { describe, expect, it } from 'vitest';
import { filterSeries, matchOwnSeries, seriesContextByBook, seriesKey, type OwnSeries } from './fleaMarket';
import { computeSeriesStatus, type SeriesVolume } from './seriesStatus';

let n = 0;
const vol = (volumeNumber: number | null, bookId: string, owned: boolean): SeriesVolume => ({
  entryId: `e${++n}`,
  volumeNumber,
  volumeLabel: volumeNumber === null ? '' : String(volumeNumber),
  book: { id: bookId, title: bookId, owned },
});

const series = (id: string, name: string, total: number | null, volumes: SeriesVolume[], authors: string[] = []): OwnSeries => ({
  id,
  name,
  authors,
  progress: computeSeriesStatus(total, volumes),
});

const nebel = series('s1', 'Die Nebelgeborenen', 6, [vol(1, 'kinder', true), vol(2, 'krieger', false), vol(4, 'hueter', true)], ['Brandon Sanderson']);
const wax = series('s2', 'Wax und Wayne', 4, [vol(1, 'hueter', true)], ['Brandon Sanderson']);

describe('seriesKey', () => {
  it('ignoriert Gross-/Kleinschreibung, Leerzeichen und die Umlaut-Form', () => {
    expect(seriesKey('  Die   Nebelgeborenen ')).toBe(seriesKey('die nebelgeborenen'));
    expect(seriesKey('Hüter')).toBe(seriesKey('HÜTER'));
  });
});

describe('seriesContextByBook', () => {
  it('ordnet jedem Buch seine Serien mit Band und Zustand zu', () => {
    const context = seriesContextByBook([nebel, wax]);
    expect(context.get('hueter')!.map((c) => [c.series.name, c.slotLabel, c.slotState])).toEqual([
      ['Die Nebelgeborenen', 'Bd. 4', 'owned'],
      ['Wax und Wayne', 'Bd. 1', 'owned'],
    ]);
    expect(context.get('krieger')!.map((c) => [c.slotLabel, c.slotState])).toEqual([['Bd. 2', 'missing']]);
    expect(context.has('unbekannt')).toBe(false);
  });

  it('liefert für keine Serien eine leere Zuordnung', () => {
    expect(seriesContextByBook([]).size).toBe(0);
  });
});

describe('filterSeries', () => {
  it('findet Serien über Name oder Autor, tolerant bei Umlauten und Wortteilen', () => {
    expect(filterSeries([nebel, wax], 'nebel').map((s) => s.id)).toEqual(['s1']);
    expect(filterSeries([nebel, wax], 'sanderson').map((s) => s.id)).toEqual(['s1', 's2']);
    expect(filterSeries([nebel, wax], 'tolkien')).toEqual([]);
  });

  it('findet bei einer ISBN-Suche keine Serien', () => {
    expect(filterSeries([nebel], '9783492704793')).toEqual([]);
  });
});

describe('matchOwnSeries', () => {
  it('meldet einen fehlenden Band, wenn er in der eigenen Serie unbekannt ist', () => {
    expect(matchOwnSeries([nebel], [{ name: 'Die Nebelgeborenen', volumeLabel: '3' }])).toEqual([
      { kind: 'missing', seriesName: 'Die Nebelgeborenen', volumeText: 'Bd. 3', series: nebel },
    ]);
  });

  it('meldet einen fehlenden Band, wenn er erfasst, aber nicht vorhanden ist (gesucht)', () => {
    expect(matchOwnSeries([nebel], [{ name: 'die nebelgeborenen', volumeLabel: 'Band 2' }])[0]).toMatchObject({ kind: 'missing', volumeText: 'Bd. 2' });
  });

  it('meldet einen neuen Band jenseits der bekannten als fehlend', () => {
    expect(matchOwnSeries([nebel], [{ name: 'Die Nebelgeborenen', volumeLabel: '7' }])[0]!.kind).toBe('missing');
  });

  it('meldet einen Band, den man schon hat (z. B. andere Ausgabe)', () => {
    expect(matchOwnSeries([nebel], [{ name: 'Die Nebelgeborenen', volumeLabel: '1' }])[0]).toMatchObject({ kind: 'owned', volumeText: 'Bd. 1' });
  });

  it('erkennt die eigene Serie auch ohne Bandnummer', () => {
    expect(matchOwnSeries([nebel], [{ name: 'Die Nebelgeborenen', volumeLabel: '' }])[0]).toMatchObject({ kind: 'unknown-volume', volumeText: '' });
    expect(matchOwnSeries([nebel], [{ name: 'Die Nebelgeborenen', volumeLabel: 'Staffel 8' }])[0]).toMatchObject({
      kind: 'unknown-volume',
      volumeText: 'Staffel 8',
    });
  });

  it('meldet fremde Serien und sortiert eigene Treffer nach vorne', () => {
    const matches = matchOwnSeries(
      [nebel, wax],
      [
        { name: 'Cosmere', volumeLabel: '' },
        { name: 'Wax und Wayne', volumeLabel: '1' },
        { name: 'Die Nebelgeborenen', volumeLabel: '5' },
      ],
    );
    expect(matches.map((m) => [m.kind, m.seriesName])).toEqual([
      ['missing', 'Die Nebelgeborenen'],
      ['owned', 'Wax und Wayne'],
      ['foreign', 'Cosmere'],
    ]);
    expect(matches[2]!.series).toBeUndefined();
  });

  it('liefert ohne Vorschläge nichts', () => {
    expect(matchOwnSeries([nebel], [])).toEqual([]);
  });
});
