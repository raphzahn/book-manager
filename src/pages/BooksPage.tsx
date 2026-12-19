import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks } from '../db/books';
import { filterBooks } from '../domain/search';
import { FILTER_LABELS, SORT_LABELS, filterByOwnership, isBookSort, sortBooks, type OwnershipFilter } from '../domain/bookList';
import { loadBookListPrefs, saveBookListPrefs, type BookListPrefs } from '../lib/bookListPrefs';
import { BookList } from '../components/BookList';
import { EmptyState, PageHeader } from '../components/PageHeader';
import { SearchField, buttonClass, inputClass } from '../components/ui';

const EMPTY_FILTER_TEXT: Record<Exclude<OwnershipFilter, 'all'>, string> = {
  owned: 'Noch kein Buch ist als vorhanden markiert.',
  wanted: 'Keine gesuchten Bücher – du hast alle erfassten Bücher.',
};

export function BooksPage() {
  const books = useLiveQuery(listBooks, []);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [prefs, setPrefs] = useState(loadBookListPrefs);

  const updatePrefs = (change: Partial<BookListPrefs>) => {
    const next = { ...prefs, ...change };
    setPrefs(next);
    saveBookListPrefs(next);
  };

  const searched = filterBooks(books ?? [], query);
  const shown = sortBooks(filterByOwnership(searched, prefs.filter), prefs.sort);
  const count = (filter: OwnershipFilter) => filterByOwnership(searched, filter).length;

  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true });

  return (
    <>
      <PageHeader title="Bücher">
        {books ? `${books.length} ${books.length === 1 ? 'Buch' : 'Bücher'} erfasst, ${books.filter((b) => b.owned).length} vorhanden` : 'Lade …'}
      </PageHeader>

      <Link to="/buecher/neu" className={`${buttonClass.primary} mb-4 w-full`}>
        + Buch erfassen
      </Link>

      {books && books.length > 0 && (
        <div className="mb-2 grid gap-3">
          <SearchField value={query} onChange={setQuery} label="Bücher durchsuchen" placeholder="Titel, Autor oder ISBN" />
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Filter" className="flex rounded-xl border border-stone-300 p-0.5 dark:border-stone-700">
              {(Object.keys(FILTER_LABELS) as OwnershipFilter[]).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={prefs.filter === filter}
                  onClick={() => updatePrefs({ filter })}
                  className={`h-9 rounded-lg px-3 text-sm font-medium ${
                    prefs.filter === filter ? 'bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900' : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {FILTER_LABELS[filter]} <span className="tabular-nums opacity-70">{count(filter)}</span>
                </button>
              ))}
            </div>
            <label className="ml-auto flex items-center gap-2 text-sm">
              <span className="text-stone-500 dark:text-stone-400">Sortieren</span>
              <select
                value={prefs.sort}
                onChange={(e) => isBookSort(e.target.value) && updatePrefs({ sort: e.target.value })}
                className={`${inputClass} w-auto py-1.5 text-sm`}
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {books?.length === 0 && <EmptyState>Noch keine Bücher. Erfasse dein erstes Buch mit dem Knopf oben.</EmptyState>}
      {books && books.length > 0 && searched.length === 0 && <EmptyState>Kein Buch passt zu «{query}».</EmptyState>}
      {searched.length > 0 && shown.length === 0 && prefs.filter !== 'all' && (
        <EmptyState>
          {query ? `Kein ${prefs.filter === 'owned' ? 'vorhandenes' : 'gesuchtes'} Buch passt zu «${query}».` : EMPTY_FILTER_TEXT[prefs.filter]}
        </EmptyState>
      )}
      {shown.length > 0 && <BookList books={shown} />}
    </>
  );
}
