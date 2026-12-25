import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { FORMATS, GENRES, READING_STATUS_LABELS, parseBookForm, type BookFormErrors, type BookFormValues, type BookInput } from '../domain/bookForm';
import { normalizeIsbn } from '../domain/isbn';
import { formatVolume, parseVolumeNumber } from '../domain/seriesStatus';
import { findBooksByIsbn, listBooks } from '../db/books';
import type { EditionSource, ReadingStatus } from '../db/types';
import { lookupIsbn, noAnswerText, type LookupResult } from '../lookup/lookup';
import { hasSearchTerms, searchBooks, type SearchHit, type SearchResult } from '../lookup/search';
import type { BookData, SeriesSuggestion } from '../lookup/types';
import { useOnline } from '../lib/useOnline';
import { buttonClass, inputClass } from './ui';
import { BarcodeScanner } from './BarcodeScanner';
import { Modal } from './Modal';
import { ScanIcon } from './Icons';

/** Zusätzliche Angaben beim Speichern: Herkunft der Daten und gewählte Serienvorschläge */
export interface BookFormExtras {
  source: EditionSource;
  series: SeriesSuggestion[];
}

interface BookFormProps {
  initialValues: BookFormValues;
  submitLabel: string;
  onSubmit: (input: BookInput, extras: BookFormExtras) => Promise<void>;
  /** ID des bearbeiteten Buchs, damit es nicht als eigenes Duplikat gemeldet wird */
  bookId?: string;
  /** Knopf «Nachschlagen» neben der ISBN anzeigen */
  enableLookup?: boolean;
  /** Beim Öffnen sofort nachschlagen, wenn eine gültige ISBN vorbelegt ist */
  autoLookup?: boolean;
  /** Serienvorschläge aus dem Nachschlagen anbieten (aus, wenn die Serie schon feststeht) */
  showSeriesSuggestions?: boolean;
}

type LookupState = { state: 'idle' } | { state: 'loading' } | { state: 'done'; result: LookupResult; filled: string[] };
type TitleSearchState = { state: 'idle' } | { state: 'loading' } | { state: 'done'; result: SearchResult };

/** Quellennamen im Dativ («gefunden bei der …») */
const SOURCE_NAMES: Record<EditionSource, string> = {
  dnb: 'der Deutschen Nationalbibliothek',
  openlibrary: 'Open Library',
  google: 'Google Books',
  inventaire: 'Inventaire',
  manual: 'von Hand',
};

/** «1» → «Bd. 1», «Staffel 8» bleibt, leer → «ohne Band» */
const volumeText = (label: string) => {
  if (!label) return 'ohne Band';
  const n = parseVolumeNumber(label);
  return n === null ? label : formatVolume(n);
};

const FIELD_ORDER: (keyof BookFormErrors)[] = ['title', 'year', 'isbn'];

export function BookForm({
  initialValues,
  submitLabel,
  onSubmit,
  bookId,
  enableLookup = false,
  autoLookup = false,
  showSeriesSuggestions = true,
}: BookFormProps) {
  const [values, setValues] = useState<BookFormValues>(initialValues);
  const [errors, setErrors] = useState<BookFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [lookup, setLookup] = useState<LookupState>({ state: 'idle' });
  const [titleSearch, setTitleSearch] = useState<TitleSearchState>({ state: 'idle' });
  const [source, setSource] = useState<EditionSource>('manual');
  const [suggestions, setSuggestions] = useState<{ series: SeriesSuggestion; selected: boolean }[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const autoLookupDone = useRef(false);
  const online = useOnline();
  const id = useId();

  const isbn = normalizeIsbn(values.isbn);
  const duplicates = useLiveQuery(() => (isbn ? findBooksByIsbn(isbn, bookId) : []), [isbn, bookId]);
  // Vorschläge: feste Genres plus die schon in der Sammlung verwendeten
  const genres = useLiveQuery(async () => [...new Set([...GENRES, ...(await listBooks()).map((b) => b.genre).filter(Boolean)])], [], [...GENRES]);

  /**
   * Übernimmt gefundene Buchdaten ins Formular. Leere Felder werden gefüllt, bereits Getipptes bleibt stehen –
   * ausser den Feldern in «overwrite» (bei der Titelsuche: Titel und Autor, die nur Suchbegriffe waren).
   * Gibt die Namen der geänderten Felder zurück.
   */
  const applyData = (data: BookData & { isbn13?: string | null }, overwrite: ('title' | 'authors')[] = []): string[] => {
    const filled: string[] = [];
    const current = valuesRef.current;
    const changes: Partial<BookFormValues> = {};
    const fill = (key: 'title' | 'authors' | 'year' | 'publisher' | 'format' | 'isbn', value: string, label: string) => {
      const replace = (overwrite as string[]).includes(key) && value !== current[key];
      if (value && (replace || !current[key].trim())) {
        changes[key] = value;
        filled.push(label);
      }
    };
    fill('title', data.title, 'Titel');
    fill('authors', data.authors.join(', '), 'Autor(en)');
    fill('year', data.year === null ? '' : String(data.year), 'Jahr');
    fill('format', data.format, 'Format');
    fill('publisher', data.publisher, 'Verlag');
    fill('isbn', data.isbn13 ?? '', 'ISBN');
    // Nur die gefüllten Felder ändern; alles andere (z. B. eine gerade gescannte ISBN) bleibt unberührt
    setValues((v) => ({ ...v, ...changes }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in changes))));
    setSource(data.source);
    setSuggestions(data.series.map((series) => ({ series, selected: true })));
    return filled;
  };

  /** Schlägt die ISBN nach und füllt nur leere Felder; bereits Getipptes bleibt stehen */
  const runLookup = async (isbn13: string) => {
    setLookup({ state: 'loading' });
    const result = await lookupIsbn(isbn13);
    const filled = result.status === 'found' ? applyData({ ...result.data, source: result.sources[0]! }) : [];
    setLookup({ state: 'done', result, filled });
  };

  const runTitleSearch = async () => {
    setTitleSearch({ state: 'loading' });
    const result = await searchBooks({ title: valuesRef.current.title, author: valuesRef.current.authors });
    setTitleSearch({ state: 'done', result });
  };

  const closeTitleSearch = () => {
    setTitleSearch({ state: 'idle' });
    // Der Knopf war während der Suche gesperrt und hat dabei im Browser den Fokus verloren
    searchButtonRef.current?.focus();
  };

  const chooseHit = (hit: SearchHit) => {
    const filled = applyData(hit, ['title', 'authors']);
    closeTitleSearch();
    setLookup({ state: 'done', result: { status: 'found', data: hit, sources: [hit.source] }, filled });
  };

  useEffect(() => {
    if (autoLookup && enableLookup && !autoLookupDone.current) {
      autoLookupDone.current = true;
      const initialIsbn = normalizeIsbn(initialValues.isbn);
      if (initialIsbn) void runLookup(initialIsbn);
    }
    // Nur einmal beim Öffnen
  }, []);

  const set = <K extends keyof BookFormValues>(key: K, value: BookFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (key in errors) setErrors(({ [key as keyof BookFormErrors]: _, ...rest }) => rest);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const result = parseBookForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      const first = FIELD_ORDER.find((f) => result.errors[f]);
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(result.value, {
        source,
        series: showSeriesSuggestions ? suggestions.filter((s) => s.selected).map((s) => s.series) : [],
      });
    } finally {
      setSaving(false);
    }
  };

  const errorId = (field: keyof BookFormErrors) => `${id}-${field}-error`;
  const fieldProps = (field: keyof BookFormErrors) => ({
    name: field,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? errorId(field) : undefined,
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
      <Field label="Titel" required htmlFor={`${id}-title`} error={errors.title} errorId={errorId('title')}>
        <input
          id={`${id}-title`}
          {...fieldProps('title')}
          value={values.title}
          onChange={(e) => set('title', e.target.value)}
          className={inputClass}
          autoComplete="off"
        />
      </Field>

      <Field label="Autor(en)" htmlFor={`${id}-authors`} hint="Mehrere mit Komma trennen">
        <input
          id={`${id}-authors`}
          name="authors"
          value={values.authors}
          onChange={(e) => set('authors', e.target.value)}
          className={inputClass}
          autoComplete="off"
        />
      </Field>

      {enableLookup && (
        <button
          ref={searchButtonRef}
          type="button"
          onClick={runTitleSearch}
          disabled={!online || titleSearch.state === 'loading' || !hasSearchTerms({ title: values.title, author: values.authors })}
          className={`${buttonClass.secondary} -mt-1 w-full`}
        >
          {titleSearch.state === 'loading' ? 'Suche …' : 'Online nach Titel und Autor suchen'}
        </button>
      )}

      {enableLookup && titleSearch.state === 'done' && (
        <TitleSearchResults result={titleSearch.result} onChoose={chooseHit} onClose={closeTitleSearch} />
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Jahr" htmlFor={`${id}-year`} error={errors.year} errorId={errorId('year')}>
          <input
            id={`${id}-year`}
            {...fieldProps('year')}
            value={values.year}
            onChange={(e) => set('year', e.target.value)}
            inputMode="numeric"
            maxLength={4}
            className={inputClass}
            autoComplete="off"
          />
        </Field>
        <Field label="Format" htmlFor={`${id}-format`}>
          <select
            id={`${id}-format`}
            name="format"
            value={values.format}
            onChange={(e) => set('format', e.target.value)}
            className={inputClass}
          >
            <option value="">–</option>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="ISBN" htmlFor={`${id}-isbn`} error={errors.isbn} errorId={errorId('isbn')} hint="10 oder 13 Stellen, Bindestriche egal">
        <div className="flex gap-2">
          <input
            id={`${id}-isbn`}
            {...fieldProps('isbn')}
            value={values.isbn}
            onChange={(e) => set('isbn', e.target.value)}
            inputMode="numeric"
            className={inputClass}
            autoComplete="off"
          />
          {enableLookup && (
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              aria-label="ISBN scannen"
              className={`${buttonClass.secondary} shrink-0 px-3`}
            >
              <ScanIcon />
            </button>
          )}
          {enableLookup && (
            <button
              type="button"
              onClick={() => isbn && runLookup(isbn)}
              disabled={!isbn || !online || lookup.state === 'loading'}
              className={`${buttonClass.secondary} shrink-0`}
            >
              Nachschlagen
            </button>
          )}
        </div>
      </Field>

      {enableLookup && (
        <BarcodeScanner
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onDetected={(scanned) => {
            setScannerOpen(false);
            set('isbn', scanned);
            if (online) void runLookup(scanned);
          }}
        />
      )}

      {enableLookup && !online && (
        <p className="-mt-2 text-xs text-stone-500 dark:text-stone-400">Offline: Nachschlagen braucht eine Internetverbindung.</p>
      )}

      {enableLookup && lookup.state !== 'idle' && (
        <div role="status" aria-label="Nachschlagen" className="rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-800 dark:bg-stone-900">
          <LookupMessage lookup={lookup} />
        </div>
      )}

      {showSeriesSuggestions && suggestions.length > 0 && (
        <fieldset className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <legend className="px-1 text-sm font-semibold">Serienvorschläge</legend>
          {suggestions.map((s, index) => (
            <label key={`${s.series.name}-${index}`} className="flex min-h-10 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={s.selected}
                onChange={(e) =>
                  setSuggestions((all) => all.map((x, i) => (i === index ? { ...x, selected: e.target.checked } : x)))
                }
                className="size-5 accent-accent-strong"
              />
              <span>
                Zur Serie <strong>«{s.series.name}»</strong> hinzufügen · {volumeText(s.series.volumeLabel)}
              </span>
            </label>
          ))}
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Fehlt die Serie noch, wird sie beim Speichern angelegt.</p>
        </fieldset>
      )}

      {duplicates && duplicates.length > 0 && (
        <div role="status" aria-label="Duplikat-Warnung" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-semibold">Diese ISBN ist bereits in deiner Sammlung:</p>
          <ul className="mt-1 list-disc pl-5">
            {duplicates.map((b) => (
              <li key={b.id}>
                <Link to={`/buecher/${b.id}`} className="underline">
                  {b.title}
                </Link>
                {b.owned ? '' : ' (nicht vorhanden)'}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Field label="Verlag" htmlFor={`${id}-publisher`}>
        <input
          id={`${id}-publisher`}
          name="publisher"
          value={values.publisher}
          onChange={(e) => set('publisher', e.target.value)}
          className={inputClass}
          autoComplete="off"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Genre" htmlFor={`${id}-genre`} hint="Auswählen oder eigenes eintippen">
          <input
            id={`${id}-genre`}
            name="genre"
            list={`${id}-genres`}
            value={values.genre}
            onChange={(e) => set('genre', e.target.value)}
            className={inputClass}
            autoComplete="off"
          />
          <datalist id={`${id}-genres`}>
            {genres.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
        <Field label="Lesestatus" htmlFor={`${id}-reading`}>
          <select
            id={`${id}-reading`}
            name="readingStatus"
            value={values.readingStatus}
            onChange={(e) => set('readingStatus', e.target.value as ReadingStatus)}
            className={inputClass}
          >
            {Object.entries(READING_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Notizen" htmlFor={`${id}-notes`}>
        <textarea
          id={`${id}-notes`}
          name="notes"
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
          rows={3}
          className={inputClass}
        />
      </Field>

      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 dark:border-stone-800 dark:bg-stone-900">
        <input
          type="checkbox"
          name="owned"
          checked={values.owned}
          onChange={(e) => set('owned', e.target.checked)}
          className="size-5 accent-accent-strong"
        />
        <span className="font-medium">Ich besitze dieses Buch</span>
      </label>

      <button type="submit" disabled={saving} className={`${buttonClass.primary} w-full`}>
        {saving ? 'Speichere …' : submitLabel}
      </button>
    </form>
  );
}

function LookupMessage({ lookup }: { lookup: Exclude<LookupState, { state: 'idle' }> }) {
  if (lookup.state === 'loading') return <p>Suche in den Buchdatenbanken …</p>;
  const { result, filled } = lookup;
  switch (result.status) {
    case 'found':
      return (
        <p>
          <span className="font-semibold text-green-700 dark:text-green-400">✓ Gefunden</span> bei{' '}
          {result.sources.map((s) => SOURCE_NAMES[s]).join(' und ')}.{' '}
          {filled.length > 0 ? `Übernommen: ${filled.join(', ')}.` : 'Alle Felder waren schon ausgefüllt.'}
        </p>
      );
    case 'not-found':
      return (
        <p>
          Zu dieser ISBN wurde nichts gefunden. Tipp: Titel oder Autor eintragen und «Online nach Titel und Autor suchen» tippen –
          oder die Angaben von Hand eintragen.
        </p>
      );
    case 'offline':
      return <p>Keine Internetverbindung. Bitte die Angaben von Hand eintragen.</p>;
    case 'error':
      return <p>{result.message} Bitte später erneut versuchen oder von Hand eintragen.</p>;
  }
}

const SOURCE_SHORT: Record<SearchHit['source'], string> = { dnb: 'DNB', openlibrary: 'Open Library', google: 'Google Books' };

/** Kurzbeschreibung eines Treffers: Autor · Jahr · Format · Verlag */
const hitDetails = (hit: SearchHit) =>
  [hit.authors.join(', '), hit.year, hit.format, hit.publisher].filter(Boolean).join(' · ');

function TitleSearchResults({ result, onChoose, onClose }: { result: SearchResult; onChoose: (hit: SearchHit) => void; onClose: () => void }) {
  return (
    <Modal label="Suchergebnisse" title={result.status === 'found' ? `${result.hits.length} Treffer – tippe auf das passende Buch` : 'Suchergebnis'} onClose={onClose}>
      {result.status === 'found' && result.failed.length > 0 && (
        <p className="mb-2 rounded-lg bg-amber-50 p-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {noAnswerText(result.failed)}. Es können Treffer fehlen.
        </p>
      )}
      {result.status === 'found' ? (
        <ul className="overflow-y-auto overscroll-contain divide-y divide-stone-200 dark:divide-stone-800">
          {result.hits.map((hit, index) => (
            <li key={`${hit.source}-${hit.isbn13 ?? index}-${index}`}>
              <button type="button" onClick={() => onChoose(hit)} className="w-full py-2 text-left">
                <span className="block font-medium">{hit.title}</span>
                <span className="block text-stone-500 dark:text-stone-400">{hitDetails(hit) || 'keine weiteren Angaben'}</span>
                <span className="block text-xs text-stone-400">
                  {hit.isbn13 ? `ISBN ${hit.isbn13}` : 'ohne ISBN'} · {SOURCE_SHORT[hit.source]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {result.status === 'not-found' && 'Nichts gefunden. Weniger Wörter oder nur den Nachnamen versuchen – oder die Angaben von Hand eintragen.'}
          {result.status === 'offline' && 'Keine Internetverbindung.'}
          {result.status === 'error' && `${result.message} Bitte später erneut versuchen.`}
        </p>
      )}
    </Modal>
  );
}

function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  errorId,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string;
  errorId?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium">
        {label}
        {required && <span className="text-missing"> *</span>}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="mt-1 text-sm text-missing">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{hint}</p>
      )}
    </div>
  );
}
