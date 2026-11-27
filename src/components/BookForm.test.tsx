// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { BookForm } from './BookForm';
import { EMPTY_FORM, FORMATS } from '../domain/bookForm';

function renderForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <BookForm initialValues={{ ...EMPTY_FORM, title: 'Test' }} submitLabel="Speichern" onSubmit={onSubmit} />
    </MemoryRouter>,
  );
  return { user, onSubmit };
}

describe('BookForm', () => {
  it('bietet alle Formate zur Auswahl an', () => {
    renderForm();
    const options = Array.from((screen.getByLabelText('Format') as HTMLSelectElement).options).map((o) => o.text);
    expect(options).toEqual(['–', ...FORMATS]);
  });

  it('markiert den Titel als Pflichtfeld', () => {
    renderForm();
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('übergibt die geprüften Werte an onSubmit', async () => {
    const { user, onSubmit } = renderForm();
    await user.type(screen.getByLabelText('Autor(en)'), 'A, B');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Test', authors: ['A', 'B'], owned: true }), {
      source: 'manual',
      series: [],
    });
  });

  it('sperrt den Knopf während des Speicherns und gibt ihn danach wieder frei', async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { user } = renderForm(onSubmit);
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    const busy = screen.getByRole('button', { name: 'Speichere …' });
    expect(busy).toBeDisabled();
    finish();
    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeEnabled();
  });

  it('schlägt trotz autoLookup nicht nach, wenn die vorbelegte ISBN ungültig ist', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(
      <MemoryRouter>
        <BookForm initialValues={{ ...EMPTY_FORM, isbn: '123' }} submitLabel="Speichern" onSubmit={vi.fn()} enableLookup autoLookup />
      </MemoryRouter>,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Nachschlagen' })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('zeigt Hinweise unter Feldern ohne Fehler', () => {
    renderForm();
    expect(screen.getByText('Mehrere mit Komma trennen')).toBeInTheDocument();
    expect(screen.getByText('10 oder 13 Stellen, Bindestriche egal')).toBeInTheDocument();
  });

  it('ersetzt den Hinweis durch die Fehlermeldung', async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText('ISBN'), '123');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByText('Eine ISBN hat 10 oder 13 Stellen.')).toBeInTheDocument();
    expect(screen.queryByText('10 oder 13 Stellen, Bindestriche egal')).not.toBeInTheDocument();
  });
});
