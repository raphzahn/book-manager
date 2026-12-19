// Gemeinsame Typen für das Nachschlagen von Buchdaten

export type LookupSource = 'dnb' | 'openlibrary' | 'google';

/** Vorschlag für eine Serienzuordnung aus einer Datenquelle */
export interface SeriesSuggestion {
  name: string;
  /** Bandangabe im Wortlaut, z. B. «1», «Band 1», «Staffel 8» (leer = ohne Angabe) */
  volumeLabel: string;
}

/** Buchdaten aus einer Quelle; leere Felder bedeuten «nicht bekannt» */
export interface BookData {
  source: LookupSource;
  title: string;
  authors: string[];
  year: number | null;
  publisher: string;
  /** Eines der Formate aus FORMATS oder leer */
  format: string;
  series: SeriesSuggestion[];
}

export interface LookupOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
}
