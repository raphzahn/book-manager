// Serienstatus: welche Bände vorhanden sind, welche fehlen, und der Fortschritt.
// Reine Funktionen ohne Datenbank.

/** Ein Buch, das einer Serie zugeordnet ist */
export interface SeriesVolume {
  entryId: string;
  volumeNumber: number | null;
  volumeLabel: string;
  book: { id: string; title: string; owned: boolean };
}

export type SlotState = 'owned' | 'missing' | 'gap';

/**
 * Ein Platz in der Serie:
 * - owned: mindestens ein Buch mit dieser Bandnummer ist vorhanden
 * - missing: Buch erfasst, aber nicht vorhanden (gesuchter Band)
 * - gap: Bandnummer ohne erfasstes Buch (unbekannter Band)
 */
export interface SeriesSlot {
  key: string;
  volumeNumber: number | null;
  /** Anzeige, z. B. «Bd. 3» oder «ohne Nr.» */
  label: string;
  state: SlotState;
  volumes: SeriesVolume[];
}

export interface SeriesStatus {
  slots: SeriesSlot[];
  owned: number;
  total: number;
  /** 0 bis 1 */
  progress: number;
  /** Bandnummern, die fehlen (nicht vorhanden oder unbekannt), aufsteigend */
  missingNumbers: number[];
}

/** «Band 3», «Bd. 2,5», «3» → Zahl; «Staffel 8» oder leer → null */
export function parseVolumeNumber(raw: string): number | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  const match = text.match(/^(?:(?:band|bd\.?|nr\.?|teil|vol\.?|#)\s*)?(\d+(?:[.,]\d+)?)$/);
  if (!match) return null;
  return Number(match[1]!.replace(',', '.'));
}

/** Bandnummer lesbar: 3 → «Bd. 3», 2.5 → «Bd. 2,5», null → «ohne Nr.» */
export function formatVolume(volumeNumber: number | null): string {
  if (volumeNumber === null) return 'ohne Nr.';
  return `Bd. ${String(volumeNumber).replace('.', ',')}`;
}

export function computeSeriesStatus(totalVolumes: number | null, volumes: SeriesVolume[]): SeriesStatus {
  const numbered = new Map<number, SeriesVolume[]>();
  const unnumbered: SeriesVolume[] = [];
  for (const v of volumes) {
    if (v.volumeNumber === null) unnumbered.push(v);
    else numbered.set(v.volumeNumber, [...(numbered.get(v.volumeNumber) ?? []), v]);
  }

  // Lücken: ganze Zahlen von 1 bis max(Gesamtzahl, höchste bekannte Nummer)
  const highest = Math.max(0, ...[...numbered.keys()].map(Math.floor));
  const upper = Math.max(totalVolumes ?? 0, highest);
  for (let n = 1; n <= upper; n++) if (!numbered.has(n)) numbered.set(n, []);

  const stateOf = (vs: SeriesVolume[]): SlotState =>
    vs.length === 0 ? 'gap' : vs.some((v) => v.book.owned) ? 'owned' : 'missing';
  const byTitle = (a: SeriesVolume, b: SeriesVolume) => a.book.title.localeCompare(b.book.title, 'de');

  const slots: SeriesSlot[] = [...numbered.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, vs]) => ({ key: `n${n}`, volumeNumber: n, label: formatVolume(n), state: stateOf(vs), volumes: vs.sort(byTitle) }));

  for (const v of unnumbered.sort(byTitle)) {
    slots.push({ key: `e${v.entryId}`, volumeNumber: null, label: formatVolume(null), state: stateOf([v]), volumes: [v] });
  }

  const owned = slots.filter((s) => s.state === 'owned').length;
  const total = slots.length;
  return {
    slots,
    owned,
    total,
    progress: total === 0 ? 0 : owned / total,
    missingNumbers: slots.filter((s) => s.state !== 'owned' && s.volumeNumber !== null).map((s) => s.volumeNumber!),
  };
}
