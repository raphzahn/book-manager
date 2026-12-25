// Datenzugriff für Bücher: verbindet Work, Edition und Copy zu einer einfachen Sicht.
// Im MVP hat jedes Buch genau eine Ausgabe (die «Hauptausgabe»); das Modell erlaubt später mehrere.

import { createEntity, db, isActive } from './db';
import type { Copy, Edition, EditionSource, ReadingStatus, Work } from './types';
import type { BookInput } from '../domain/bookForm';

/** Ein Buch, wie es die Oberfläche anzeigt */
export interface BookSummary {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  /** Normalisierte ISBN-13 aller Ausgaben */
  isbns: string[];
  publisher: string;
  format: string;
  notes: string;
  /** Mindestens ein aktives Exemplar vorhanden */
  owned: boolean;
  /** Zeitpunkt der Erfassung (für «zuletzt erfasst») */
  createdAt: string;
  readingStatus: ReadingStatus;
  /** Leer = kein Genre */
  genre: string;
}

const now = () => new Date().toISOString();

const byTitle = (a: BookSummary, b: BookSummary) => a.title.localeCompare(b.title, 'de', { sensitivity: 'base' });

function summarize(work: Work, editions: Edition[], copies: Copy[]): BookSummary {
  const ownEditions = editions.filter((e) => e.workId === work.id);
  const editionIds = new Set(ownEditions.map((e) => e.id));
  const main = ownEditions[0];
  return {
    id: work.id,
    title: work.title,
    authors: work.authors,
    year: work.year,
    isbns: ownEditions.map((e) => e.isbn13).filter((i): i is string => i !== null),
    publisher: main?.publisher ?? '',
    format: main?.format ?? '',
    notes: work.notes,
    owned: copies.some((c) => editionIds.has(c.editionId)),
    createdAt: work.createdAt,
    readingStatus: work.readingStatus ?? 'unread',
    genre: work.genre ?? '',
  };
}

async function activeEditionsOf(workId: string): Promise<Edition[]> {
  const editions = await db.editions.where('workId').equals(workId).filter(isActive).toArray();
  return editions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function activeCopiesOf(editionIds: string[]): Promise<Copy[]> {
  if (editionIds.length === 0) return [];
  return db.copies.where('editionId').anyOf(editionIds).filter(isActive).toArray();
}

/** Alle nicht gelöschten Bücher, alphabetisch nach Titel */
export async function listBooks(): Promise<BookSummary[]> {
  const [works, editions, copies] = await Promise.all([
    db.works.filter(isActive).toArray(),
    db.editions.filter(isActive).toArray(),
    db.copies.filter(isActive).toArray(),
  ]);
  editions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return works.map((w) => summarize(w, editions, copies)).sort(byTitle);
}

/** Ein Buch oder undefined, wenn es nicht existiert oder gelöscht ist */
export async function getBook(id: string): Promise<BookSummary | undefined> {
  const work = await db.works.get(id);
  if (!work || !isActive(work)) return undefined;
  const editions = await activeEditionsOf(id);
  const copies = await activeCopiesOf(editions.map((e) => e.id));
  return summarize(work, editions, copies);
}

/** Bücher mit dieser ISBN (für die Duplikat-Warnung), optional ohne das gerade bearbeitete Buch */
export async function findBooksByIsbn(isbn13: string, excludeId?: string): Promise<BookSummary[]> {
  const editions = await db.editions.where('isbn13').equals(isbn13).filter(isActive).toArray();
  const workIds = [...new Set(editions.map((e) => e.workId))].filter((id) => id !== excludeId);
  const books = await Promise.all(workIds.map(getBook));
  return books.filter((b): b is BookSummary => b !== undefined).sort(byTitle);
}

/**
 * Legt ein Buch mit Hauptausgabe und – falls «besitze ich» – einem Exemplar an. Gibt die ID zurück.
 * source hält fest, woher die Daten stammen (von Hand oder nachgeschlagen).
 */
export async function createBook(input: BookInput, source: EditionSource = 'manual'): Promise<string> {
  const work = createEntity<Work>({ title: input.title, authors: input.authors, year: input.year, notes: input.notes, ...readingFields(input) });
  const edition = createEntity<Edition>({
    workId: work.id,
    isbn13: input.isbn,
    publisher: input.publisher,
    year: input.year,
    format: input.format,
    coverUrl: null,
    source,
  });
  await db.transaction('rw', db.works, db.editions, db.copies, async () => {
    await db.works.add(work);
    await db.editions.add(edition);
    if (input.owned) await db.copies.add(newCopy(edition.id));
  });
  return work.id;
}

/** Ändert ein Buch und seine Hauptausgabe; passt den Besitz an */
export async function updateBook(id: string, input: BookInput): Promise<void> {
  await db.transaction('rw', db.works, db.editions, db.copies, async () => {
    const work = await db.works.get(id);
    if (!work || !isActive(work)) throw new Error(`Buch ${id} nicht gefunden`);
    await db.works.update(id, { title: input.title, authors: input.authors, year: input.year, notes: input.notes, ...readingFields(input) });

    const [main] = await activeEditionsOf(id);
    const editionData = { isbn13: input.isbn, publisher: input.publisher, year: input.year, format: input.format };
    if (main) {
      await db.editions.update(main.id, editionData);
    } else {
      await db.editions.add(createEntity<Edition>({ workId: id, coverUrl: null, source: 'manual', ...editionData }));
    }
    await setOwned(id, input.owned);
  });
}

const readingFields = (input: BookInput) => ({ readingStatus: input.readingStatus ?? 'unread', genre: input.genre ?? '' });

/** Ändert nur den Lesestatus (Schnellumschalter in der Detailansicht) */
export async function setReadingStatus(id: string, readingStatus: ReadingStatus): Promise<void> {
  await db.works.update(id, { readingStatus });
}

/**
 * Ändert das Genre aller Bücher von «from» auf «to»; leer = Genre entfernen. Gleicher Name wie ein
 * anderes Genre legt beide zusammen. Gibt die Anzahl geänderter Bücher zurück.
 */
export async function renameGenre(from: string, to: string): Promise<number> {
  const genre = to.trim().replace(/\s+/g, ' ');
  return db.works.filter((w) => isActive(w) && w.genre === from).modify({ genre });
}

/** Setzt «besitze ich»: legt ein Exemplar an oder markiert alle Exemplare als gelöscht */
export async function setOwned(id: string, owned: boolean): Promise<void> {
  await db.transaction('rw', db.editions, db.copies, async () => {
    const editions = await activeEditionsOf(id);
    const copies = await activeCopiesOf(editions.map((e) => e.id));
    if (owned && copies.length === 0) {
      let edition = editions[0];
      if (!edition) {
        edition = createEntity<Edition>({
          workId: id, isbn13: null, publisher: '', year: null, format: '', coverUrl: null, source: 'manual',
        });
        await db.editions.add(edition);
      }
      await db.copies.add(newCopy(edition.id));
    }
    if (!owned && copies.length > 0) {
      const deletedAt = now();
      await db.copies.bulkUpdate(copies.map((c) => ({ key: c.id, changes: { deletedAt } })));
    }
  });
}

/** Löscht ein Buch mit allen Ausgaben, Exemplaren und Serienzuordnungen (Soft-Delete) */
export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', [db.works, db.editions, db.copies, db.seriesEntries], async () => {
    const deletedAt = now();
    const editions = await activeEditionsOf(id);
    const copies = await activeCopiesOf(editions.map((e) => e.id));
    const entries = await db.seriesEntries.where('workId').equals(id).filter(isActive).toArray();
    await db.works.update(id, { deletedAt });
    await db.editions.bulkUpdate(editions.map((e) => ({ key: e.id, changes: { deletedAt } })));
    await db.copies.bulkUpdate(copies.map((c) => ({ key: c.id, changes: { deletedAt } })));
    await db.seriesEntries.bulkUpdate(entries.map((e) => ({ key: e.id, changes: { deletedAt } })));
  });
}

function newCopy(editionId: string): Copy {
  return createEntity<Copy>({ editionId, acquiredAt: now().slice(0, 10), price: null, condition: '', notes: '' });
}
