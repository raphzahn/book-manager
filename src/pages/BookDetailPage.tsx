import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { EmptyState } from '../components/PageHeader';
import { BackLink, OwnedBadge, buttonClass } from '../components/ui';
import { deleteBook, getBook, setOwned } from '../db/books';
import { BookSeriesSection } from '../components/BookSeriesSection';

/** ISBN-13 lesbar mit Bindestrichen nach dem Präfix: 978-3492704793 */
const formatIsbn = (isbn: string) => `${isbn.slice(0, 3)}-${isbn.slice(3)}`;

export function BookDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // null = noch am Laden, undefined = nicht gefunden
  const book = useLiveQuery(async () => (await getBook(id)) ?? undefined, [id], null);

  if (book === null) return null;
  if (book === undefined) {
    return (
      <>
        <BackLink to="/buecher">Bücher</BackLink>
        <EmptyState>Dieses Buch gibt es nicht (mehr).</EmptyState>
      </>
    );
  }

  const details: [string, string][] = [
    ['Autor(en)', book.authors.join(', ')],
    ['Jahr', book.year === null ? '' : String(book.year)],
    ['ISBN', book.isbns.map(formatIsbn).join(', ')],
    ['Verlag', book.publisher],
    ['Format', book.format],
    ['Notizen', book.notes],
  ];

  return (
    <>
      <BackLink to="/buecher">Bücher</BackLink>
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight">{book.title}</h1>
        <div className="mt-2">
          <OwnedBadge owned={book.owned} large />
        </div>
      </header>

      <dl className="mb-6 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-4 dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
        {details
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5 text-sm">
              <dt className="text-stone-500 dark:text-stone-400">{label}</dt>
              <dd className="text-right font-medium break-words whitespace-pre-line">{value}</dd>
            </div>
          ))}
      </dl>

      <BookSeriesSection bookId={book.id} />

      <div className="grid gap-3">
        <button type="button" onClick={() => setOwned(book.id, !book.owned)} className={buttonClass.secondary}>
          {book.owned ? 'Als «nicht vorhanden» markieren' : 'Als «vorhanden» markieren'}
        </button>
        <Link to={`/buecher/${book.id}/bearbeiten`} className={buttonClass.secondary}>
          Bearbeiten
        </Link>

        {!confirmDelete ? (
          <button type="button" onClick={() => setConfirmDelete(true)} className={`${buttonClass.secondary} text-missing`}>
            Buch löschen
          </button>
        ) : (
          <div role="alertdialog" aria-labelledby="delete-question" className="rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
            <p id="delete-question" className="mb-3 font-medium">
              «{book.title}» wirklich löschen?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setConfirmDelete(false)} className={buttonClass.secondary}>
                Abbrechen
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteBook(book.id);
                  navigate('/buecher', { replace: true });
                }}
                className={buttonClass.danger}
              >
                Ja, löschen
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
