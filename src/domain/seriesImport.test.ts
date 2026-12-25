import { describe, expect, it } from 'vitest';
import { planImport, yearOf } from './seriesImport';
import type { OnlineVolume } from '../lookup/inventaire';
import type { SeriesSlot } from './seriesStatus';

const vol = (label: string, title: string, date = '2000-01-01'): OnlineVolume => ({
  uri: `wd:${title}`, title, volumeLabel: label, volumeNumber: label ? Number(label.replace(',', '.')) : null, date,
});
const slot = (n: number | null, filled = true): SeriesSlot =>
  ({ key: String(n), volumeNumber: n, label: `Bd. ${n}`, state: filled ? 'owned' : 'gap', volumes: filled ? [{ entryId: 'e', volumeNumber: n, volumeLabel: String(n), book: { id: 'b', title: 'x', owned: true } }] : [] }) as SeriesSlot;
const TODAY = '2026-12-25';
const summary = (volumes: OnlineVolume[], slots: SeriesSlot[] = []) =>
  planImport(volumes, slots, TODAY).map((c) => `${c.volume.title}:${c.selected ? '☑' : '☐'}${c.present ? ' erfasst' : ''}${c.note ? ` (${c.note})` : ''}`);

describe('yearOf', () => {
  it.each([['2015-10-06', 2015], ['2005', 2005], ['', null], ['unbekannt', null]])('«%s» → %s', (date, year) => {
    expect(yearOf(date)).toBe(year);
  });
});

describe('planImport', () => {
  it('wählt erschienene, nummerierte Bände vor', () => {
    expect(summary([vol('1', 'A'), vol('2', 'B')])).toEqual(['A:☑', 'B:☑']);
  });

  it('markiert schon erfasste Nummern und wählt sie nicht vor', () => {
    expect(summary([vol('1', 'A'), vol('2', 'B')], [slot(1)])).toEqual(['A:☐ erfasst (schon erfasst)', 'B:☑']);
  });

  it('zählt Lücken («?») nicht als erfasst', () => {
    expect(summary([vol('3', 'C')], [slot(3, false)])).toEqual(['C:☑']);
  });

  it('wählt Bände ohne Nummer, ohne Datum oder aus der Zukunft nicht vor', () => {
    expect(summary([vol('', 'Extra'), vol('6', 'Winds', ''), vol('7', 'Neu', '2027-03-01')])).toEqual([
      'Extra:☐ (ohne Bandnummer)',
      'Winds:☐ (Erscheinungsdatum unbekannt)',
      'Neu:☐ (noch nicht erschienen)',
    ]);
  });

  it('wählt einen heute erscheinenden Band vor, ebenso ein Datum nur mit Jahr in der Vergangenheit', () => {
    expect(summary([vol('1', 'Heute', TODAY), vol('2', 'Jahr', '2026')])).toEqual(['Heute:☑', 'Jahr:☑']);
  });

  it('wählt bei gleicher Nummer nur den ersten Band vor', () => {
    expect(summary([vol('2', 'Original'), vol('2', 'Neuauflage')])).toEqual(['Original:☑', 'Neuauflage:☐ (gleiche Nummer wie ein anderer Band)']);
  });

  it('erkennt Zwischenbände (2,5) als eigene Nummer', () => {
    expect(summary([vol('2.5', 'Zwischen')], [slot(2)])).toEqual(['Zwischen:☑']);
  });

  it('liefert für eine leere Liste nichts', () => {
    expect(planImport([], [slot(1)], TODAY)).toEqual([]);
  });
});
