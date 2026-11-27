import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks } from '../db/books';
import { filterBooks } from '../domain/search';
import { BookList } from '../components/BookList';
import { EmptyState, PageHeader } from '../components/PageHeader';
import { SearchField, buttonClass } from '../components/ui';

export function BooksPage() {
  const books = useLiveQuery(listBooks, []);
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const filtered = books ? filterBooks(books, query) : undefined;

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
        <div className="mb-2">
          <SearchField value={query} onChange={setQuery} label="Bücher durchsuchen" placeholder="Titel, Autor oder ISBN" />
        </div>
      )}

      {books?.length === 0 && <EmptyState>Noch keine Bücher. Erfasse dein erstes Buch mit dem Knopf oben.</EmptyState>}
      {books && books.length > 0 && filtered?.length === 0 && <EmptyState>Kein Buch passt zu «{query}».</EmptyState>}
      {filtered && filtered.length > 0 && <BookList books={filtered} />}
    </>
  );
}
