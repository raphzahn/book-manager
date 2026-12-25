// Prüfung und Umwandlung der Formulareingaben für ein Buch (reine Funktionen)

import { cleanIsbn, normalizeIsbn } from './isbn';
import type { ReadingStatus } from '../db/types';

/** Rohwerte aus dem Formular, wie der Benutzer sie eingegeben hat */
export interface BookFormValues {
  title: string;
  authors: string;
  year: string;
  isbn: string;
  publisher: string;
  format: string;
  owned: boolean;
  notes: string;
  readingStatus: ReadingStatus;
  genre: string;
}

/** Geprüfte, bereinigte Werte zum Speichern */
export interface BookInput {
  title: string;
  authors: string[];
  year: number | null;
  /** Normalisierte ISBN-13 oder null */
  isbn: string | null;
  publisher: string;
  format: string;
  owned: boolean;
  notes: string;
  /** Fehlt = ungelesen (z. B. bei Bänden aus Online-Quellen) */
  readingStatus?: ReadingStatus;
  genre?: string;
}

export type BookFormErrors = Partial<Record<'title' | 'year' | 'isbn', string>>;

export type ParseResult = { ok: true; value: BookInput } | { ok: false; errors: BookFormErrors };

export const FORMATS = ['Hardcover', 'Taschenbuch', 'Paperback', 'Broschur', 'Hörbuch', 'E-Book', 'Comic'] as const;

/** Feste Genre-Vorschläge; eigene Genres sind erlaubt */
export const GENRES = ['Fantasy', 'Science-Fiction', 'Krimi & Thriller', 'Roman', 'Sachbuch', 'Kinder & Jugend'] as const;

export const READING_STATUS_LABELS: Record<ReadingStatus, string> = { unread: 'Ungelesen', reading: 'Am Lesen', read: 'Gelesen' };

export const EMPTY_FORM: BookFormValues = {
  title: '',
  authors: '',
  year: '',
  isbn: '',
  publisher: '',
  format: '',
  owned: true,
  notes: '',
  readingStatus: 'unread',
  genre: '',
};

/** Füllt das Formular mit den Werten eines gespeicherten Buchs (zum Bearbeiten) */
export function toFormValues(book: {
  title: string;
  authors: string[];
  year: number | null;
  isbns: string[];
  publisher: string;
  format: string;
  owned: boolean;
  notes: string;
  readingStatus: ReadingStatus;
  genre: string;
}): BookFormValues {
  return {
    title: book.title,
    authors: book.authors.join(', '),
    year: book.year === null ? '' : String(book.year),
    isbn: book.isbns[0] ?? '',
    publisher: book.publisher,
    format: book.format,
    owned: book.owned,
    notes: book.notes,
    readingStatus: book.readingStatus,
    genre: book.genre,
  };
}

/** Trennt Autoren an Komma, Semikolon oder Zeilenumbruch und entfernt leere Einträge und Duplikate */
export function parseAuthors(raw: string): string[] {
  const authors = raw
    .split(/[,;\n]/)
    .map((a) => a.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  return [...new Set(authors)];
}

export function parseBookForm(values: BookFormValues, currentYear = new Date().getFullYear()): ParseResult {
  const errors: BookFormErrors = {};

  const title = values.title.trim().replace(/\s+/g, ' ');
  if (!title) errors.title = 'Bitte einen Titel eingeben.';

  let year: number | null = null;
  const rawYear = values.year.trim();
  if (rawYear) {
    if (!/^\d{4}$/.test(rawYear)) {
      errors.year = 'Bitte ein Jahr mit vier Ziffern eingeben, z. B. 2018.';
    } else {
      year = Number(rawYear);
      if (year < 1450 || year > currentYear + 1) {
        errors.year = `Das Jahr muss zwischen 1450 und ${currentYear + 1} liegen.`;
      }
    }
  }

  let isbn: string | null = null;
  const rawIsbn = values.isbn.trim();
  if (rawIsbn) {
    isbn = normalizeIsbn(rawIsbn);
    if (!isbn) {
      const length = cleanIsbn(rawIsbn).length;
      errors.isbn =
        length === 10 || length === 13
          ? 'Diese ISBN ist ungültig (Prüfziffer stimmt nicht). Bitte Tippfehler prüfen.'
          : 'Eine ISBN hat 10 oder 13 Stellen.';
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      authors: parseAuthors(values.authors),
      year,
      isbn,
      publisher: values.publisher.trim(),
      format: values.format.trim(),
      owned: values.owned,
      notes: values.notes.trim(),
      readingStatus: values.readingStatus,
      genre: values.genre.trim().replace(/\s+/g, ' '),
    },
  };
}
