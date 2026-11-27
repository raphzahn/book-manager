import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { FORMATS, parseBookForm, type BookFormErrors, type BookFormValues, type BookInput } from '../domain/bookForm';
import { normalizeIsbn } from '../domain/isbn';
import { findBooksByIsbn } from '../db/books';
import { buttonClass, inputClass } from './ui';

interface BookFormProps {
  initialValues: BookFormValues;
  submitLabel: string;
  onSubmit: (input: BookInput) => Promise<void>;
  /** ID des bearbeiteten Buchs, damit es nicht als eigenes Duplikat gemeldet wird */
  bookId?: string;
}

const FIELD_ORDER: (keyof BookFormErrors)[] = ['title', 'year', 'isbn'];

export function BookForm({ initialValues, submitLabel, onSubmit, bookId }: BookFormProps) {
  const [values, setValues] = useState<BookFormValues>(initialValues);
  const [errors, setErrors] = useState<BookFormErrors>({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();

  const isbn = normalizeIsbn(values.isbn);
  const duplicates = useLiveQuery(() => (isbn ? findBooksByIsbn(isbn, bookId) : []), [isbn, bookId]);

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
      await onSubmit(result.value);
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
        <input
          id={`${id}-isbn`}
          {...fieldProps('isbn')}
          value={values.isbn}
          onChange={(e) => set('isbn', e.target.value)}
          inputMode="numeric"
          className={inputClass}
          autoComplete="off"
        />
      </Field>

      {duplicates && duplicates.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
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
