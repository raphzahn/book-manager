import { useNavigate, useSearchParams } from 'react-router';
import { BookForm } from '../components/BookForm';
import { PageHeader } from '../components/PageHeader';
import { BackLink } from '../components/ui';
import { createBook } from '../db/books';
import { EMPTY_FORM } from '../domain/bookForm';
import { normalizeIsbn } from '../domain/isbn';

/**
 * Neues Buch erfassen. Über die Adresse vorbelegbar, z. B. aus der Flohmarkt-Suche:
 * /buecher/neu?q=… (ISBN → ISBN-Feld, sonst Titel)
 */
export function BookNewPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const initial = normalizeIsbn(query)
    ? { ...EMPTY_FORM, isbn: query }
    : { ...EMPTY_FORM, title: query };

  return (
    <>
      <BackLink to="/buecher">Bücher</BackLink>
      <PageHeader title="Buch erfassen" />
      <BookForm
        initialValues={initial}
        submitLabel="Buch speichern"
        onSubmit={async (input) => {
          const id = await createBook(input);
          navigate(`/buecher/${id}`, { replace: true });
        }}
      />
    </>
  );
}
