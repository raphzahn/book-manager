import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks } from '../db/books';
import { filterBooks, queryTokens } from '../domain/search';
import { BookList } from '../components/BookList';
import { PageHeader } from '../components/PageHeader';
import { SearchField, buttonClass } from '../components/ui';
import { InstallHint } from '../components/InstallApp';

export function FleaMarketPage() {
  const books = useLiveQuery(listBooks, []);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const hasQuery = queryTokens(query).length > 0;
  const results = books && hasQuery ? filterBooks(books, query) : [];

  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true });

  return (
    <>
      <PageHeader title="Flohmarkt">Schnell prüfen: Habe ich das schon?</PageHeader>

      <InstallHint />

      <SearchField value={query} onChange={setQuery} label="Titel, Autor oder ISBN suchen" placeholder="Titel, Autor oder ISBN" large autoFocus />

      <div className="mt-4" aria-live="polite">
        {!hasQuery && (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Tippe einen Titel, Autor oder eine ISBN ein. Der Barcode-Scan folgt in Etappe 5.
          </p>
        )}

        {hasQuery && books && results.length === 0 && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
            <p className="text-lg font-semibold text-red-800 dark:text-red-300">✗ Nicht in deiner Sammlung</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Kein Buch passt zu «{query}».</p>
            <Link to={`/buecher/neu?q=${encodeURIComponent(query.trim())}`} className={`${buttonClass.secondary} mt-3 w-full`}>
              Als neues Buch erfassen
            </Link>
          </div>
        )}

        {results.length > 0 && (
          <>
            <p className="mb-1 text-sm text-stone-500 dark:text-stone-400">
              {results.length} Treffer
            </p>
            <BookList books={results} largeBadges />
          </>
        )}
      </div>
    </>
  );
}
