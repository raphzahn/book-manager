// Datenmodell v1 – siehe docs/entscheidungen.md
// Alle Einträge sind sync-fähig: UUID, Zeitstempel (ISO-8601) und Soft-Delete.

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Soft-Delete: gesetzt = gelöscht (bleibt für späteren Sync erhalten) */
  deletedAt: string | null;
}

export type SeriesStatus = 'ongoing' | 'completed' | 'unknown';

/** Serie, z. B. «Die Nebelgeborenen» */
export interface Series extends BaseEntity {
  name: string;
  authors: string[];
  /** Bekannte Gesamtzahl der Bände, falls bekannt */
  totalVolumes: number | null;
  status: SeriesStatus;
  notes: string;
}

export type ReadingStatus = 'unread' | 'reading' | 'read';

/** Buch bzw. Werk, unabhängig von der Ausgabe */
export interface Work extends BaseEntity {
  title: string;
  authors: string[];
  year: number | null;
  notes: string;
  /** Seit 1.5.0; fehlt bei älteren Daten = ungelesen */
  readingStatus?: ReadingStatus;
  /** Seit 1.5.0; leer oder fehlend = kein Genre */
  genre?: string;
}

/**
 * Zuordnung Buch ↔ Serie (n:m). Ein Buch kann zu mehreren Serien gehören,
 * z. B. «Hüter des Gesetzes» = Die Nebelgeborenen Bd. 4 und Wax & Wayne Bd. 1.
 */
export interface SeriesEntry extends BaseEntity {
  seriesId: string;
  workId: string;
  /** Numerische Bandnummer für die Sortierung (auch 2.5 möglich) */
  volumeNumber: number | null;
  /** Bandangabe im Rohtext, z. B. «Band 1» */
  volumeLabel: string;
}

export type EditionSource = 'manual' | 'dnb' | 'openlibrary' | 'google' | 'inventaire';

/** Konkrete Ausgabe eines Werks (mit ISBN) */
export interface Edition extends BaseEntity {
  workId: string;
  /** Normalisierte ISBN-13 ohne Bindestriche */
  isbn13: string | null;
  publisher: string;
  year: number | null;
  format: string;
  coverUrl: string | null;
  source: EditionSource;
}

/** Ein physisches Exemplar im eigenen Besitz */
export interface Copy extends BaseEntity {
  editionId: string;
  acquiredAt: string | null;
  price: number | null;
  condition: string;
  notes: string;
}
