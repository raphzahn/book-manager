import { describe, expect, it } from 'vitest';
import { computeSeriesStatus, formatVolume, parseVolumeNumber, type SeriesVolume } from './seriesStatus';

let counter = 0;
const vol = (volumeNumber: number | null, title: string, owned: boolean): SeriesVolume => ({
  entryId: `e${++counter}`,
  volumeNumber,
  volumeLabel: volumeNumber === null ? '' : String(volumeNumber),
  book: { id: `b-${title}`, title, owned },
});

const summary = (status: ReturnType<typeof computeSeriesStatus>) =>
  status.slots.map((s) => `${s.label}:${s.state === 'owned' ? '✓' : s.state === 'missing' ? '✗' : '?'}`).join(' ');

describe('parseVolumeNumber', () => {
  it.each([
    ['3', 3],
    [' 12 ', 12],
    ['Band 1', 1],
    ['Bd. 4', 4],
    ['bd4', 4],
    ['Nr. 7', 7],
    ['Teil 2', 2],
    ['Vol. 5', 5],
    ['#9', 9],
    ['2.5', 2.5],
    ['Bd. 2,5', 2.5],
  ])('«%s» → %s', (raw, expected) => {
    expect(parseVolumeNumber(raw)).toBe(expected);
  });

  it.each(['', '   ', 'Staffel 8', 'eins', '3a', 'Band'])('«%s» → null', (raw) => {
    expect(parseVolumeNumber(raw)).toBeNull();
  });
});

describe('formatVolume', () => {
  it('formatiert ganze Zahlen, Dezimalbände und fehlende Nummern', () => {
    expect(formatVolume(3)).toBe('Bd. 3');
    expect(formatVolume(2.5)).toBe('Bd. 2,5');
    expect(formatVolume(null)).toBe('ohne Nr.');
  });
});

describe('computeSeriesStatus', () => {
  it('Beispiel aus der Projektbeschreibung: 5 Bände, Bd. 3 und 5 fehlen', () => {
    const status = computeSeriesStatus(5, [vol(1, 'A', true), vol(2, 'B', true), vol(4, 'D', true)]);
    expect(summary(status)).toBe('Bd. 1:✓ Bd. 2:✓ Bd. 3:? Bd. 4:✓ Bd. 5:?');
    expect(status.owned).toBe(3);
    expect(status.total).toBe(5);
    expect(status.progress).toBeCloseTo(0.6);
    expect(status.missingNumbers).toEqual([3, 5]);
  });

  it('unterscheidet «erfasst, nicht vorhanden» von «unbekannt»', () => {
    const status = computeSeriesStatus(3, [vol(1, 'A', true), vol(2, 'B', false)]);
    expect(status.slots.map((s) => s.state)).toEqual(['owned', 'missing', 'gap']);
    expect(status.missingNumbers).toEqual([2, 3]);
  });

  it('nimmt ohne Gesamtzahl die höchste bekannte Bandnummer als Ende', () => {
    const status = computeSeriesStatus(null, [vol(1, 'A', true), vol(4, 'D', true)]);
    expect(summary(status)).toBe('Bd. 1:✓ Bd. 2:? Bd. 3:? Bd. 4:✓');
  });

  it('nutzt die höhere Zahl, wenn mehr Bände erfasst sind als angegeben', () => {
    const status = computeSeriesStatus(2, [vol(1, 'A', true), vol(3, 'C', true)]);
    expect(status.total).toBe(3);
  });

  it('zeigt Zwischenbände (z. B. 2,5) an der richtigen Stelle, ohne Lücken zu erfinden', () => {
    const status = computeSeriesStatus(3, [vol(3, 'C', true), vol(2.5, 'Novelle', true), vol(1, 'A', true)]);
    expect(summary(status)).toBe('Bd. 1:✓ Bd. 2:? Bd. 2,5:✓ Bd. 3:✓');
    expect(status.missingNumbers).toEqual([2]);
  });

  it('zählt einen Band als vorhanden, wenn eines von mehreren Büchern vorhanden ist (z. B. zwei Ausgaben)', () => {
    const status = computeSeriesStatus(1, [vol(1, 'Taschenbuch', false), vol(1, 'Hardcover', true)]);
    expect(status.slots).toHaveLength(1);
    expect(status.slots[0]!.state).toBe('owned');
    expect(status.slots[0]!.volumes.map((v) => v.book.title)).toEqual(['Hardcover', 'Taschenbuch']);
  });

  it('hängt Bücher ohne Bandnummer alphabetisch hinten an', () => {
    const status = computeSeriesStatus(null, [vol(null, 'Zusatzband', true), vol(1, 'A', true), vol(null, 'Atlas', false)]);
    expect(summary(status)).toBe('Bd. 1:✓ ohne Nr.:✗ ohne Nr.:✓');
    expect(status.slots.slice(1).map((s) => s.volumes[0]!.book.title)).toEqual(['Atlas', 'Zusatzband']);
    expect(status.missingNumbers).toEqual([]);
  });

  it('zeigt bei leerer Serie mit Gesamtzahl nur Lücken', () => {
    const status = computeSeriesStatus(3, []);
    expect(summary(status)).toBe('Bd. 1:? Bd. 2:? Bd. 3:?');
    expect(status.progress).toBe(0);
  });

  it('liefert für eine leere Serie ohne Gesamtzahl keinen Fortschritt', () => {
    expect(computeSeriesStatus(null, [])).toEqual({ slots: [], owned: 0, total: 0, progress: 0, missingNumbers: [] });
  });

  it('meldet 100 %, wenn alle Bände vorhanden sind', () => {
    const status = computeSeriesStatus(2, [vol(1, 'A', true), vol(2, 'B', true)]);
    expect(status.progress).toBe(1);
    expect(status.missingNumbers).toEqual([]);
  });

  it('erzeugt eindeutige Schlüssel für alle Plätze', () => {
    const status = computeSeriesStatus(3, [vol(1, 'A', true), vol(null, 'X', true), vol(null, 'Y', true)]);
    const keys = status.slots.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
