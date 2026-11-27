import { useId, useRef, useState, type FormEvent } from 'react';
import type { SeriesStatus } from '../db/types';
import {
  SERIES_STATUS_LABELS,
  parseSeriesForm,
  type SeriesFormErrors,
  type SeriesFormValues,
  type SeriesInput,
} from '../domain/seriesForm';
import { buttonClass, inputClass } from './ui';

interface SeriesFormProps {
  initialValues: SeriesFormValues;
  submitLabel: string;
  onSubmit: (input: SeriesInput) => Promise<void>;
}

export function SeriesForm({ initialValues, submitLabel, onSubmit }: SeriesFormProps) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<SeriesFormErrors>({});
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();

  const set = <K extends keyof SeriesFormValues>(key: K, value: SeriesFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (key in errors) setErrors(({ [key as keyof SeriesFormErrors]: _, ...rest }) => rest);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const result = parseSeriesForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      const first = (['name', 'totalVolumes'] as const).find((f) => result.errors[f]);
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

  const invalid = (field: keyof SeriesFormErrors) => ({
    name: field,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${id}-${field}-error` : undefined,
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium">
          Name<span className="text-missing"> *</span>
        </label>
        <input id={`${id}-name`} {...invalid('name')} value={values.name} onChange={(e) => set('name', e.target.value)} className={inputClass} autoComplete="off" />
        {errors.name && <p id={`${id}-name-error`} className="mt-1 text-sm text-missing">{errors.name}</p>}
      </div>

      <div>
        <label htmlFor={`${id}-authors`} className="mb-1 block text-sm font-medium">Autor(en)</label>
        <input id={`${id}-authors`} name="authors" value={values.authors} onChange={(e) => set('authors', e.target.value)} className={inputClass} autoComplete="off" />
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Mehrere mit Komma trennen</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-total`} className="mb-1 block text-sm font-medium">Anzahl Bände</label>
          <input
            id={`${id}-total`}
            {...invalid('totalVolumes')}
            value={values.totalVolumes}
            onChange={(e) => set('totalVolumes', e.target.value)}
            inputMode="numeric"
            className={inputClass}
            autoComplete="off"
          />
          {errors.totalVolumes ? (
            <p id={`${id}-totalVolumes-error`} className="mt-1 text-sm text-missing">{errors.totalVolumes}</p>
          ) : (
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Falls bekannt</p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-status`} className="mb-1 block text-sm font-medium">Status</label>
          <select id={`${id}-status`} name="status" value={values.status} onChange={(e) => set('status', e.target.value as SeriesStatus)} className={inputClass}>
            {Object.entries(SERIES_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-notes`} className="mb-1 block text-sm font-medium">Notizen</label>
        <textarea id={`${id}-notes`} name="notes" value={values.notes} onChange={(e) => set('notes', e.target.value)} rows={3} className={inputClass} />
      </div>

      <button type="submit" disabled={saving} className={`${buttonClass.primary} w-full`}>
        {saving ? 'Speichere …' : submitLabel}
      </button>
    </form>
  );
}
