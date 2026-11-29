// Flohmarkt-Logik: Serien-Kontext zu Treffern und Abgleich unbekannter Bücher mit den eigenen Serien.
// Reine Funktionen ohne Datenbank.

import { matchesQuery } from './search';
import { formatVolume, parseVolumeNumber, type SeriesSlot, type SeriesStatus, type SlotState } from './seriesStatus';

/** Eine eigene Serie mit Fortschritt (passt zu SeriesOverview aus der Datenbank) */
export interface OwnSeries {
  id: string;
  name: string;
  authors: string[];
  progress: SeriesStatus;
}

/** Wie ein Buch in einer eigenen Serie steht */
export interface BookSeriesContext {
  series: OwnSeries;
  /** z. B. «Bd. 4» oder «ohne Nr.» */
  slotLabel: string;
  slotState: SlotState;
}

/** Vergleichsschlüssel für Seriennamen: Umlaut-Form, Leerzeichen und Gross-/Kleinschreibung egal */
export function seriesKey(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
}

/** Ordnet jedem Buch (per ID) die Serien zu, in denen es vorkommt */
export function seriesContextByBook(seriesList: OwnSeries[]): Map<string, BookSeriesContext[]> {
  const result = new Map<string, BookSeriesContext[]>();
  for (const series of seriesList) {
    for (const slot of series.progress.slots) {
      for (const volume of slot.volumes) {
        const list = result.get(volume.book.id) ?? [];
        list.push({ series, slotLabel: slot.label, slotState: slot.state });
        result.set(volume.book.id, list);
      }
    }
  }
  return result;
}

/** Serien, deren Name oder Autor zur Suche passt (gleiche Regeln wie bei Büchern) */
export function filterSeries<T extends OwnSeries>(seriesList: T[], query: string): T[] {
  return seriesList.filter((s) => matchesQuery({ title: s.name, authors: s.authors, isbns: [] }, query));
}

/**
 * Ergebnis des Abgleichs eines (noch nicht erfassten) Buchs mit den eigenen Serien:
 * - missing: Band fehlt in deiner Serie (unbekannt, gesucht oder neuer Band über die bekannten hinaus)
 * - owned: diesen Band hast du schon (z. B. in einer anderen Ausgabe)
 * - unknown-volume: gehört zu deiner Serie, aber die Bandnummer ist unbekannt
 * - foreign: Serie, die du nicht sammelst
 */
export type SeriesMatchKind = 'missing' | 'owned' | 'unknown-volume' | 'foreign';

export interface SeriesMatch {
  kind: SeriesMatchKind;
  seriesName: string;
  /** «Bd. 3», eine Bandangabe im Wortlaut oder leer */
  volumeText: string;
  /** Die eigene Serie, falls vorhanden */
  series?: OwnSeries;
}

const volumeTextOf = (label: string, number: number | null) => (number !== null ? formatVolume(number) : label);

/** Vergleicht Serienvorschläge eines nachgeschlagenen Buchs mit den eigenen Serien; eigene Serien zuerst */
export function matchOwnSeries(
  seriesList: OwnSeries[],
  suggestions: { name: string; volumeLabel: string }[],
): SeriesMatch[] {
  const matches = suggestions.map((suggestion): SeriesMatch => {
    const number = parseVolumeNumber(suggestion.volumeLabel);
    const volumeText = volumeTextOf(suggestion.volumeLabel, number);
    const series = seriesList.find((s) => seriesKey(s.name) === seriesKey(suggestion.name));
    if (!series) return { kind: 'foreign', seriesName: suggestion.name, volumeText };
    if (number === null) return { kind: 'unknown-volume', seriesName: series.name, volumeText, series };
    const slot: SeriesSlot | undefined = series.progress.slots.find((s) => s.volumeNumber === number);
    return { kind: slot?.state === 'owned' ? 'owned' : 'missing', seriesName: series.name, volumeText, series };
  });
  const order: Record<SeriesMatchKind, number> = { missing: 0, owned: 1, 'unknown-volume': 2, foreign: 3 };
  return matches.sort((a, b) => order[a.kind] - order[b.kind]);
}
