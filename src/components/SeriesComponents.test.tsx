// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProgressBar } from './ProgressBar';
import { SeriesForm } from './SeriesForm';
import { EMPTY_SERIES_FORM } from '../domain/seriesForm';

describe('ProgressBar', () => {
  it('füllt den Balken anteilig mit der Akzentfarbe', () => {
    render(<ProgressBar owned={1} total={4} label="Test" />);
    const fill = screen.getByRole('progressbar', { name: 'Test' }).firstElementChild as HTMLElement;
    expect(fill.style.width).toBe('25%');
    expect(fill.className).toContain('bg-accent');
  });

  it('wird bei vollständiger Serie grün', () => {
    render(<ProgressBar owned={3} total={3} label="Test" />);
    const fill = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(fill.style.width).toBe('100%');
    expect(fill.className).toContain('bg-owned');
  });

  it('zeigt bei leerer Serie 0 % und nicht grün', () => {
    render(<ProgressBar owned={0} total={0} label="Test" />);
    const fill = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    expect(fill.style.width).toBe('0%');
    expect(fill.className).toContain('bg-accent');
    expect(screen.getByText('0/0')).toBeInTheDocument();
  });
});

describe('SeriesForm', () => {
  it('bietet alle Status zur Auswahl an', () => {
    render(<SeriesForm initialValues={EMPTY_SERIES_FORM} submitLabel="Speichern" onSubmit={vi.fn()} />);
    const options = Array.from((screen.getByLabelText('Status') as HTMLSelectElement).options).map((o) => o.text);
    expect(options).toEqual(['Läuft noch', 'Abgeschlossen', 'Unbekannt']);
  });

  it('übergibt die geprüften Werte und sperrt den Knopf während des Speicherns', async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<SeriesForm initialValues={{ ...EMPTY_SERIES_FORM, name: 'Gregs Tagebuch' }} submitLabel="Speichern" onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Autor(en)'), 'Jeff Kinney');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Gregs Tagebuch', authors: ['Jeff Kinney'], totalVolumes: null, status: 'unknown', notes: '' });
    expect(screen.getByRole('button', { name: 'Speichere …' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeEnabled();
  });
});
