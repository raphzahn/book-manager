import { useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookForm } from '../components/BookForm';
import { EmptyState, PageHeader } from '../components/PageHeader';
import { BackLink } from '../components/ui';
import { getBook, updateBook } from '../db/books';
import { toFormValues } from '../domain/bookForm';

export function BookEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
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

  return (
    <>
      <BackLink to={`/buecher/${id}`}>Zurück zum Buch</BackLink>
      <PageHeader title="Buch bearbeiten" />
      <BookForm
        key={book.id}
        bookId={book.id}
        initialValues={toFormValues(book)}
        submitLabel="Änderungen speichern"
        onSubmit={async (input) => {
          await updateBook(book.id, input);
          navigate(`/buecher/${book.id}`, { replace: true });
        }}
      />
    </>
  );
}
