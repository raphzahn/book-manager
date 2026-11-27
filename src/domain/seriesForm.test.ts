import { describe, expect, it } from 'vitest';
import { EMPTY_SERIES_FORM, SERIES_STATUS_LABELS, parseSeriesForm, toSeriesFormValues, type SeriesFormValues } from './seriesForm';

const form = (overrides: Partial<SeriesFormValues>): SeriesFormValues => ({ ...EMPTY_SERIES_FORM, ...overrides });

describe('parseSeriesForm', () => {
  it('bereinigt und wandelt alle Felder um', () => {
    expect(
      parseSeriesForm(form({ name: '  Die   Nebelgeborenen ', authors: 'Brandon Sanderson', totalVolumes: ' 7 ', status: 'completed', notes: ' Mistborn ' })),
    ).toEqual({
      ok: true,
      value: { name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: 7, status: 'completed', notes: 'Mistborn' },
    });
  });

  it('akzeptiert eine Serie nur mit Namen', () => {
    expect(parseSeriesForm(form({ name: 'Gregs Tagebuch' }))).toEqual({
      ok: true,
      value: { name: 'Gregs Tagebuch', authors: [], totalVolumes: null, status: 'unknown', notes: '' },
    });
  });

  it('verlangt einen Namen', () => {
    expect(parseSeriesForm(form({ name: '  ' }))).toEqual({ ok: false, errors: { name: 'Bitte einen Namen eingeben.' } });
  });

  it.each(['0', '1000', '2.5', '-3', 'sieben', '3a'])('lehnt «%s» als Anzahl Bände ab', (totalVolumes) => {
    const result = parseSeriesForm(form({ name: 'X', totalVolumes }));
    expect(!result.ok && result.errors.totalVolumes).toBe('Bitte eine ganze Zahl zwischen 1 und 999 eingeben.');
  });

  it.each(['1', '999'])('akzeptiert die Grenze %s', (totalVolumes) => {
    expect(parseSeriesForm(form({ name: 'X', totalVolumes })).ok).toBe(true);
  });
});

describe('toSeriesFormValues', () => {
  it('füllt das Formular aus einer gespeicherten Serie', () => {
    expect(toSeriesFormValues({ name: 'A', authors: ['X', 'Y'], totalVolumes: 3, status: 'ongoing', notes: 'n' })).toEqual({
      name: 'A', authors: 'X, Y', totalVolumes: '3', status: 'ongoing', notes: 'n',
    });
    expect(toSeriesFormValues({ name: 'A', authors: [], totalVolumes: null, status: 'unknown', notes: '' }).totalVolumes).toBe('');
  });
});

describe('SERIES_STATUS_LABELS', () => {
  it('hat deutsche Bezeichnungen für alle Zustände', () => {
    expect(SERIES_STATUS_LABELS).toEqual({ ongoing: 'Läuft noch', completed: 'Abgeschlossen', unknown: 'Unbekannt' });
  });
});
