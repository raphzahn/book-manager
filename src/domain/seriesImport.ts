// Welche Bände aus einer Online-Quelle vorgeschlagen werden. Reine Funktionen ohne Datenbank.

import type { OnlineVolume } from '../lookup/inventaire';
import type { SeriesSlot } from './seriesStatus';

export interface ImportCandidate {
  volume: OnlineVolume;
  /** Diese Bandnummer ist in der eigenen Serie schon mit einem Buch belegt */
  present: boolean;
  /** Vorausgewählt: nummeriert, erschienen, noch nicht erfasst und die erste mit dieser Nummer */
  selected: boolean;
  /** Hinweis in der Vorschau, z. B. «noch nicht erschienen» */
  note: string;
}

/** Jahr aus «2015-10-06» oder «2005», sonst null */
export const yearOf = (date: string): number | null => (/^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);

/** today im Format JJJJ-MM-TT; Datumsangaben werden als Text verglichen («1996-07» < «2026-12-25» < «2027») */
export function planImport(volumes: OnlineVolume[], slots: SeriesSlot[], today: string): ImportCandidate[] {
  const taken = new Set(slots.filter((s) => s.volumes.length > 0).map((s) => s.volumeNumber));
  const seen = new Set<number>();
  return volumes.map((volume) => {
    const n = volume.volumeNumber;
    if (n !== null && taken.has(n)) return { volume, present: true, selected: false, note: 'schon erfasst' };
    const duplicate = n !== null && seen.has(n);
    if (n !== null) seen.add(n);
    const note =
      n === null ? 'ohne Bandnummer'
      : duplicate ? 'gleiche Nummer wie ein anderer Band'
      : !volume.date ? 'Erscheinungsdatum unbekannt'
      : volume.date > today ? 'noch nicht erschienen'
      : '';
    return { volume, present: false, selected: note === '', note };
  });
}
