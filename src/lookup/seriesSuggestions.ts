// Bereinigung und Filter für Serienvorschläge aus den Datenquellen.
// Ziel: echte Buchreihen («Die Nebelgeborenen», Band 1) vorschlagen, Verlagsreihen
// («Goldmann 45739», «Heyne TB 31691», «Hobbit-Presse») aussortieren.

import type { SeriesSuggestion } from './types';

/** Bekannte Verlags- und Taschenbuchreihen (zusätzlich zu den Regeln unten) */
export const PUBLISHER_SERIES = [
  'hobbit-presse',
  'piper',
  'piper fantasy',
  'goldmann',
  'heyne',
  'heyne tb',
  'carlsen',
  'oetinger-taschenbuch',
  'dtv',
  'rororo',
  'fischer taschenbuch',
  'bastei lübbe',
  'knaur',
  'ullstein',
  'btb',
  'blanvalet',
  'suhrkamp taschenbuch',
  'insel-taschenbuch',
  'reclams universal-bibliothek',
  'diogenes taschenbuch',
];

const normalize = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** «[Die Nebelgeborenen]» → «Die Nebelgeborenen»; Satzzeichen am Ende entfernen */
export function cleanSeriesName(name: string): string {
  return name
    .replace(/[[\]]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:/=-]+$/, '')
    .trim();
}

/** «[5]» → «5», «[Bd. 1].» → «Bd. 1» */
export function cleanVolumeLabel(volume: string): string {
  return volume
    .replace(/[[\]]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:/]+$/, '')
    .trim();
}

/**
 * Zerlegt eine Reiheangabe, in der die Bandangabe im Namen steckt:
 * «[Die Nebelgeborenen] ; [5]» → Name + «5»; «Harry Potter, Band 1» → Name + «Band 1»;
 * «Goldmann -- 45739» → Name + «45739».
 */
export function splitSeriesText(text: string): SeriesSuggestion {
  const patterns = [
    /^(.*?)\s*;\s*(.+)$/, // «Name ; 5»
    /^(.*?)\s+--\s+(.+)$/, // «Name -- 5»
    /^(.*?),\s*((?:band|bd\.?|teil|vol\.?|nr\.?|staffel)\s*[\d.,]+)$/i, // «Name, Band 1»
  ];
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m) return { name: cleanSeriesName(m[1]!), volumeLabel: cleanVolumeLabel(m[2]!) };
  }
  return { name: cleanSeriesName(text), volumeLabel: '' };
}

/**
 * true, wenn der Vorschlag nach einer Verlagsreihe aussieht:
 * - bekannter Name (Liste oben)
 * - Name ist Teil des Verlagsnamens oder umgekehrt («Goldmann» ↔ «Goldmann»)
 * - erstes Wort des Namens (ab 4 Buchstaben) kommt im Verlagsnamen vor («Heyne TB» ↔ «Wilhelm Heyne Verlag»)
 * - Bandangabe ist eine reine Zahl mit 3 oder mehr Stellen: eine Verlagsnummer wie «45739»
 *   (oft die Titelnummer aus der ISBN, z. B. 31691 in 978-3-453-31691-1). Echte Reihen haben so viele Bände kaum.
 */
export function isPublisherSeries(s: SeriesSuggestion, publisher: string): boolean {
  const name = normalize(s.name);
  if (!name) return true;
  if (PUBLISHER_SERIES.some((known) => normalize(known) === name)) return true;

  const pub = normalize(publisher).replace(/\b(verlag|verlagsgruppe|gmbh|ag|co|kg)\b/g, '').replace(/\s+/g, ' ').trim();
  if (pub) {
    if (pub.includes(name) || name.includes(pub)) return true;
    const firstWord = name.split(' ')[0]!;
    if (firstWord.length >= 4 && pub.split(' ').includes(firstWord)) return true;
  }

  return /^\d{3,}$/.test(s.volumeLabel);
}

/** Entfernt Verlagsreihen und Duplikate (gleicher Name, Gross-/Kleinschreibung egal) */
export function filterSeriesSuggestions(suggestions: SeriesSuggestion[], publisher: string): SeriesSuggestion[] {
  const result: SeriesSuggestion[] = [];
  for (const s of suggestions) {
    const cleaned = { name: cleanSeriesName(s.name), volumeLabel: cleanVolumeLabel(s.volumeLabel) };
    if (isPublisherSeries(cleaned, publisher)) continue;
    const existing = result.find((r) => normalize(r.name) === normalize(cleaned.name));
    if (existing) {
      if (!existing.volumeLabel) existing.volumeLabel = cleaned.volumeLabel;
      continue;
    }
    result.push(cleaned);
  }
  return result;
}
