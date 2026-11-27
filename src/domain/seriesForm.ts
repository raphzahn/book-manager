// Prüfung der Formulareingaben für eine Serie (reine Funktionen)

import { parseAuthors } from './bookForm';
import type { SeriesStatus as SeriesState } from '../db/types';

export interface SeriesFormValues {
  name: string;
  authors: string;
  totalVolumes: string;
  status: SeriesState;
  notes: string;
}

export interface SeriesInput {
  name: string;
  authors: string[];
  totalVolumes: number | null;
  status: SeriesState;
  notes: string;
}

export type SeriesFormErrors = Partial<Record<'name' | 'totalVolumes', string>>;

export type SeriesParseResult = { ok: true; value: SeriesInput } | { ok: false; errors: SeriesFormErrors };

export const SERIES_STATUS_LABELS: Record<SeriesState, string> = {
  ongoing: 'Läuft noch',
  completed: 'Abgeschlossen',
  unknown: 'Unbekannt',
};

export const EMPTY_SERIES_FORM: SeriesFormValues = { name: '', authors: '', totalVolumes: '', status: 'unknown', notes: '' };

export function toSeriesFormValues(series: SeriesInput): SeriesFormValues {
  return {
    name: series.name,
    authors: series.authors.join(', '),
    totalVolumes: series.totalVolumes === null ? '' : String(series.totalVolumes),
    status: series.status,
    notes: series.notes,
  };
}

export function parseSeriesForm(values: SeriesFormValues): SeriesParseResult {
  const errors: SeriesFormErrors = {};

  const name = values.name.trim().replace(/\s+/g, ' ');
  if (!name) errors.name = 'Bitte einen Namen eingeben.';

  let totalVolumes: number | null = null;
  const raw = values.totalVolumes.trim();
  if (raw) {
    totalVolumes = /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(totalVolumes) || totalVolumes < 1 || totalVolumes > 999) {
      errors.totalVolumes = 'Bitte eine ganze Zahl zwischen 1 und 999 eingeben.';
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, authors: parseAuthors(values.authors), totalVolumes, status: values.status, notes: values.notes.trim() },
  };
}
