// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetDb } from '../test/render';
import { createBook, listBooks } from '../db/books';
import type { BookInput } from '../domain/bookForm';
import { GenreSection } from './GenreSection';

const book = (title: string, genre: string): BookInput => ({
  title, authors: [], year: null, isbn: null, publisher: '', format: '', owned: true, notes: '', genre,
});
const rows = () => within(screen.getByRole('list', { name: 'Genres' })).getAllByRole('listitem').map((li) => li.textContent);
const genresOf = async () => Object.fromEntries((await listBooks()).map((b) => [b.title, b.genre]));

async function setup() {
  await createBook(book('A', 'Fantsy'));
  await createBook(book('B', 'Fantsy'));
  await createBook(book('C', 'Fantasy'));
  await createBook(book('D', 'roman'));
  await createBook(book('E', ''));
  const user = userEvent.setup();
  render(<GenreSection />);
  await screen.findByRole('list', { name: 'Genres' });
  return user;
}

beforeEach(resetDb);

describe('GenreSection', () => {
  it('zeigt ohne Genres einen Hinweis', async () => {
    await createBook(book('Ohne', ''));
    render(<GenreSection />);
    expect(await screen.findByText('Noch kein Buch hat ein Genre.')).toBeInTheDocument();
  });

  it('listet verwendete Genres alphabetisch mit Anzahl Bücher', async () => {
    await setup();
    expect(rows()).toEqual(['Fantasy1 BuchUmbenennenEntfernen', 'Fantsy2 BücherUmbenennenEntfernen', 'roman1 BuchUmbenennenEntfernen']);
  });

  it('benennt ein Genre bei allen Büchern um', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«roman» umbenennen' }));
    const dialog = within(screen.getByRole('alertdialog', { name: 'Genre «roman» umbenennen' }));
    expect(dialog.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    expect(dialog.getByText('Gilt für 1 Buch.')).toBeInTheDocument();
    await user.clear(dialog.getByLabelText('Neuer Name'));
    await user.type(dialog.getByLabelText('Neuer Name'), 'Roman');
    await user.click(dialog.getByRole('button', { name: 'Umbenennen' }));

    expect(await screen.findByRole('status')).toHaveTextContent('«roman» heisst jetzt «Roman» (1 Buch).');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect((await genresOf()).D).toBe('Roman');
  });

  it('kündigt das Zusammenlegen an und legt zwei Genres zusammen', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«Fantsy» umbenennen' }));
    const dialog = within(screen.getByRole('alertdialog'));
    await user.clear(dialog.getByLabelText('Neuer Name'));
    await user.type(dialog.getByLabelText('Neuer Name'), 'Fantasy');
    expect(dialog.getByText('«Fantasy» gibt es schon (1 Buch). Die beiden Genres werden zusammengelegt.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Umbenennen' }));

    await waitFor(() => expect(rows()).toEqual(['Fantasy3 BücherUmbenennenEntfernen', 'roman1 BuchUmbenennenEntfernen']));
    expect(screen.getByRole('status')).toHaveTextContent('«Fantsy» heisst jetzt «Fantasy» (2 Bücher).');
  });

  it('schliesst ohne Änderung, wenn der Name leer oder gleich bleibt', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«roman» umbenennen' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Umbenennen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '«roman» umbenennen' }));
    await user.clear(screen.getByLabelText('Neuer Name'));
    await user.type(screen.getByLabelText('Neuer Name'), '   ');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Umbenennen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect((await genresOf()).D).toBe('roman');
  });

  it('entfernt ein Genre erst nach Bestätigung, die Bücher bleiben', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«Fantsy» entfernen' }));
    const dialog = within(screen.getByRole('alertdialog', { name: 'Genre «Fantsy» entfernen?' }));
    expect(dialog.getByText('2 Bücher verlieren das Genre. Die Bücher selbst bleiben erhalten.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Ja, entfernen' }));

    expect(await screen.findByRole('status')).toHaveTextContent('«Fantsy» wurde bei 2 Bücher entfernt.');
    expect(await genresOf()).toEqual({ A: '', B: '', C: 'Fantasy', D: 'roman', E: '' });
  });

  it('meldet beim Entfernen eines einzelnen Buchs die Einzahl', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«roman» entfernen' }));
    expect(screen.getByText('1 Buch verliert das Genre. Die Bücher selbst bleiben erhalten.')).toBeInTheDocument();
  });

  it('ändert nichts, wenn mit Esc abgebrochen wird', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '«Fantsy» entfernen' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect((await genresOf()).A).toBe('Fantsy');
  });
});
