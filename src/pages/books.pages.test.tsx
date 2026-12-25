// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook, deleteBook, getBook, listBooks } from '../db/books';
import type { BookInput } from '../domain/bookForm';

const book = (overrides: Partial<BookInput> = {}): BookInput => ({
  title: 'Kinder des Nebels',
  authors: ['Brandon Sanderson'],
  year: 2018,
  isbn: '9783492704793',
  publisher: 'Piper',
  format: 'Taschenbuch',
  owned: true,
  notes: '',
  ...overrides,
});

const main = () => within(screen.getByRole('main'));
const listTitles = () =>
  main()
    .queryAllByRole('listitem')
    .map((li) => li.querySelector('span span')?.textContent);

beforeEach(resetDb);

describe('Bücher-Seite', () => {
  it('zeigt ohne Bücher einen Hinweis und den Knopf zum Erfassen', async () => {
    renderApp('/buecher');
    expect(await main().findByText(/Noch keine Bücher/)).toBeInTheDocument();
    expect(main().getByText('0 Bücher erfasst, 0 vorhanden')).toBeInTheDocument();
    expect(main().getByRole('link', { name: '+ Buch erfassen' })).toHaveAttribute('href', '/buecher/neu');
    expect(main().queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('zählt im Singular, wenn genau ein Buch erfasst ist', async () => {
    await createBook(book({ owned: false }));
    renderApp('/buecher');
    expect(await main().findByText('1 Buch erfasst, 0 vorhanden')).toBeInTheDocument();
  });

  it('listet Bücher alphabetisch mit Autor, Jahr und Besitz-Status', async () => {
    await createBook(book({ title: 'Krieger des Feuers', year: 2018 }));
    await createBook(book({ title: 'Der Hobbit', authors: ['J. R. R. Tolkien'], year: 2012, owned: false }));
    await createBook(book({ title: 'Kinder des Nebels', year: null }));
    renderApp('/buecher');
    expect(await main().findByText('3 Bücher erfasst, 2 vorhanden')).toBeInTheDocument();
    expect(listTitles()).toEqual(['Der Hobbit', 'Kinder des Nebels', 'Krieger des Feuers']);

    const hobbit = main().getByRole('link', { name: /Der Hobbit/ });
    expect(within(hobbit).getByText('J. R. R. Tolkien · 2012')).toBeInTheDocument();
    expect(within(hobbit).getByText('✗ nicht vorhanden')).toBeInTheDocument();
    const kinder = main().getByRole('link', { name: /Kinder des Nebels/ });
    expect(within(kinder).getByText('Brandon Sanderson')).toBeInTheDocument();
    expect(within(kinder).getByText('✓ vorhanden')).toBeInTheDocument();
  });

  it('blendet gelöschte Bücher aus', async () => {
    await createBook(book({ title: 'Der Marsianer' }));
    await deleteBook(await createBook(book({ title: 'Gelöscht' })));
    renderApp('/buecher');
    expect(await main().findByText('Der Marsianer')).toBeInTheDocument();
    expect(main().queryByText('Gelöscht')).not.toBeInTheDocument();
  });

  it('aktualisiert die Liste automatisch, wenn ein Buch hinzukommt', async () => {
    renderApp('/buecher');
    expect(await main().findByText(/Noch keine Bücher/)).toBeInTheDocument();
    await createBook(book({ title: 'Held aller Zeiten' }));
    expect(await main().findByText('Held aller Zeiten')).toBeInTheDocument();
  });

  it('filtert die Liste über das Suchfeld', async () => {
    await createBook(book({ title: 'Kinder des Nebels' }));
    await createBook(book({ title: 'Der Hobbit', authors: ['J. R. R. Tolkien'], isbn: '9783608939774' }));
    const { user } = renderApp('/buecher');
    await user.type(await main().findByRole('searchbox', { name: 'Bücher durchsuchen' }), 'tolkien');
    expect(listTitles()).toEqual(['Der Hobbit']);
  });

  it('meldet, wenn kein Buch zur Suche passt', async () => {
    await createBook(book());
    const { user } = renderApp('/buecher');
    await user.type(await main().findByRole('searchbox'), 'xyz');
    expect(main().getByText('Kein Buch passt zu «xyz».')).toBeInTheDocument();
    expect(main().queryAllByRole('listitem')).toHaveLength(0);
  });

  it('übernimmt die Suche aus der Adresse und zeigt nach dem Leeren wieder alles', async () => {
    await createBook(book({ title: 'Kinder des Nebels' }));
    await createBook(book({ title: 'Der Hobbit', isbn: null }));
    const { user } = renderApp('/buecher?q=hobbit');
    const search = await main().findByRole('searchbox');
    expect(search).toHaveValue('hobbit');
    expect(listTitles()).toEqual(['Der Hobbit']);
    await user.clear(search);
    expect(listTitles()).toEqual(['Der Hobbit', 'Kinder des Nebels']);
  });

  it('öffnet per Klick die Detailansicht und lässt «Bücher» in der Navigation aktiv', async () => {
    await createBook(book());
    const { user } = renderApp('/buecher');
    await user.click(await main().findByRole('link', { name: /Kinder des Nebels/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    expect(within(nav).getByRole('link', { name: 'Bücher' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('Buch erfassen', () => {
  it('speichert ein vollständiges Buch und zeigt danach die Detailansicht', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText(/Titel/), 'Kinder des Nebels');
    await user.type(screen.getByLabelText('Autor(en)'), 'Brandon Sanderson');
    await user.type(screen.getByLabelText('Jahr'), '2018');
    await user.selectOptions(screen.getByLabelText('Format'), 'Taschenbuch');
    await user.type(screen.getByLabelText('ISBN'), '978-3-492-70479-3');
    await user.type(screen.getByLabelText('Verlag'), 'Piper');
    await user.type(screen.getByLabelText('Notizen'), 'Flohmarkt Zürich');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' })).toBeInTheDocument();
    expect(main().getByText('✓ vorhanden')).toBeInTheDocument();
    expect(main().getByText('978-3492704793')).toBeInTheDocument();
    expect(main().getByText('Flohmarkt Zürich')).toBeInTheDocument();

    const [saved] = await listBooks();
    expect(saved).toMatchObject({
      title: 'Kinder des Nebels',
      authors: ['Brandon Sanderson'],
      year: 2018,
      isbns: ['9783492704793'],
      publisher: 'Piper',
      format: 'Taschenbuch',
      notes: 'Flohmarkt Zürich',
      owned: true,
    });
  });

  it('speichert ein Buch als «nicht vorhanden», wenn das Häkchen fehlt', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText(/Titel/), 'Bänder der Trauer');
    await user.click(screen.getByLabelText('Ich besitze dieses Buch'));
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    expect(await main().findByText('✗ nicht vorhanden')).toBeInTheDocument();
  });

  it('verlangt einen Titel und setzt den Fokus darauf', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    const title = screen.getByLabelText(/Titel/);
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveAccessibleDescription('Bitte einen Titel eingeben.');
    expect(title).toHaveFocus();
    expect(await listBooks()).toEqual([]);
  });

  it('zeigt Fehler für ISBN und Jahr und fokussiert das erste fehlerhafte Feld', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText(/Titel/), 'Test');
    await user.type(screen.getByLabelText('Jahr'), '18');
    await user.type(screen.getByLabelText('ISBN'), '978-3-492-70479-4');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    expect(screen.getByLabelText('Jahr')).toHaveAccessibleDescription(/vier Ziffern/);
    expect(screen.getByLabelText('ISBN')).toHaveAccessibleDescription(/Prüfziffer/);
    expect(screen.getByLabelText('Jahr')).toHaveFocus();
    expect(await listBooks()).toEqual([]);
  });

  it('entfernt eine Fehlermeldung, sobald das Feld geändert wird', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    expect(screen.getByText('Bitte einen Titel eingeben.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Titel/), 'X');
    expect(screen.queryByText('Bitte einen Titel eingeben.')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Titel/)).not.toHaveAttribute('aria-invalid');
  });

  it('warnt, wenn die ISBN schon in der Sammlung ist, und verlinkt das Buch', async () => {
    const id = await createBook(book({ title: 'Kinder des Nebels' }));
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText('ISBN'), '9783492704793');
    const warning = await screen.findByRole('status');
    expect(warning).toHaveTextContent('Diese ISBN ist bereits in deiner Sammlung:');
    expect(within(warning).getByRole('link', { name: 'Kinder des Nebels' })).toHaveAttribute('href', `/buecher/${id}`);
  });

  it('kennzeichnet in der Warnung Duplikate, die nicht vorhanden sind', async () => {
    await createBook(book({ title: 'Wunschbuch', owned: false }));
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText('ISBN'), '978-3-492-70479-3');
    expect(await screen.findByRole('status')).toHaveTextContent('Wunschbuch (nicht vorhanden)');
  });

  it('erlaubt trotz Warnung ein zweites Exemplar zu speichern', async () => {
    await createBook(book());
    const { user } = renderApp('/buecher/neu');
    await user.type(screen.getByLabelText(/Titel/), 'Kinder des Nebels (Zweitausgabe)');
    await user.type(screen.getByLabelText('ISBN'), '9783492704793');
    await screen.findByRole('status');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels (Zweitausgabe)' });
    expect(await listBooks()).toHaveLength(2);
  });

  it('belegt das ISBN-Feld vor, wenn die Adresse eine ISBN enthält', () => {
    renderApp('/buecher/neu?q=978-3-453-31691-1');
    expect(screen.getByLabelText('ISBN')).toHaveValue('978-3-453-31691-1');
    expect(screen.getByLabelText(/Titel/)).toHaveValue('');
  });

  it('belegt den Titel vor, wenn die Adresse Text enthält', () => {
    renderApp('/buecher/neu?q=Der%20Marsianer');
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Der Marsianer');
    expect(screen.getByLabelText('ISBN')).toHaveValue('');
  });

  it('hat einen Zurück-Link zur Bücherliste', () => {
    renderApp('/buecher/neu');
    expect(main().getByRole('link', { name: '← Bücher' })).toHaveAttribute('href', '/buecher');
  });
});

describe('Detailansicht', () => {
  it('zeigt nur ausgefüllte Angaben', async () => {
    const id = await createBook(book({ title: 'Nur Titel', authors: [], year: null, isbn: null, publisher: '', format: '', notes: '' }));
    renderApp(`/buecher/${id}`);
    await screen.findByRole('heading', { level: 1, name: 'Nur Titel' });
    expect(main().queryByText('ISBN')).not.toBeInTheDocument();
    expect(main().queryByText('Verlag')).not.toBeInTheDocument();
  });

  it('zeigt alle Angaben eines vollständigen Buchs', async () => {
    const id = await createBook(book({ notes: 'Zeile 1\nZeile 2' }));
    renderApp(`/buecher/${id}`);
    await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' });
    const value = (label: string) => main().getByText(label).nextElementSibling?.textContent;
    expect(value('Autor(en)')).toBe('Brandon Sanderson');
    expect(value('Jahr')).toBe('2018');
    expect(value('ISBN')).toBe('978-3492704793');
    expect(value('Verlag')).toBe('Piper');
    expect(value('Format')).toBe('Taschenbuch');
    expect(value('Notizen')).toBe('Zeile 1\nZeile 2');
  });

  it('schaltet «vorhanden» per Knopf um', async () => {
    const id = await createBook(book({ owned: true }));
    const { user } = renderApp(`/buecher/${id}`);
    await user.click(await main().findByRole('button', { name: 'Als «nicht vorhanden» markieren' }));
    expect(await main().findByText('✗ nicht vorhanden')).toBeInTheDocument();
    expect((await getBook(id))!.owned).toBe(false);
    await user.click(main().getByRole('button', { name: 'Als «vorhanden» markieren' }));
    expect(await main().findByText('✓ vorhanden')).toBeInTheDocument();
    expect((await getBook(id))!.owned).toBe(true);
  });

  it('zeigt das Genre und schaltet den Lesestatus per Knopf um', async () => {
    const id = await createBook(book({ genre: 'Fantasy' }));
    const { user } = renderApp(`/buecher/${id}`);
    await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' });
    expect(main().getByText('Genre').nextElementSibling?.textContent).toBe('Fantasy');
    const group = within(main().getByRole('group', { name: 'Lesestatus' }));
    expect(group.getByRole('button', { name: 'Ungelesen' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(group.getByRole('button', { name: 'Gelesen' }));
    expect(await group.findByRole('button', { name: 'Gelesen', pressed: true })).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Ungelesen' })).toHaveAttribute('aria-pressed', 'false');
    expect((await getBook(id))!.readingStatus).toBe('read');
  });

  it('blendet das Genre aus, wenn keines gesetzt ist', async () => {
    const id = await createBook(book());
    renderApp(`/buecher/${id}`);
    await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' });
    expect(main().queryByText('Genre')).not.toBeInTheDocument();
  });

  it('löscht erst nach Bestätigung und kehrt zur Liste zurück', async () => {
    const id = await createBook(book());
    const { user } = renderApp(`/buecher/${id}`);
    await user.click(await main().findByRole('button', { name: 'Buch löschen' }));
    expect(screen.getByRole('alertdialog', { name: '«Kinder des Nebels» wirklich löschen?' })).toHaveAccessibleDescription(
      'Das Buch wird aus deiner Sammlung entfernt, ebenso seine Zuordnungen zu Serien.',
    );
    await user.click(screen.getByRole('button', { name: 'Ja, löschen' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Bücher' })).toBeInTheDocument();
    expect(await getBook(id)).toBeUndefined();
  });

  it('löscht nicht, wenn abgebrochen wird', async () => {
    const id = await createBook(book());
    const { user } = renderApp(`/buecher/${id}`);
    await user.click(await main().findByRole('button', { name: 'Buch löschen' }));
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(main().getByRole('button', { name: 'Buch löschen' })).toBeInTheDocument();
    expect(await getBook(id)).toBeDefined();
  });

  it('meldet unbekannte oder gelöschte Bücher', async () => {
    renderApp('/buecher/gibt-es-nicht');
    expect(await main().findByText('Dieses Buch gibt es nicht (mehr).')).toBeInTheDocument();
  });
});

describe('Buch bearbeiten', () => {
  it('füllt das Formular vor und speichert Änderungen', async () => {
    const id = await createBook(book({ authors: ['Brandon Sanderson', 'Jim Butcher'] }));
    const { user } = renderApp(`/buecher/${id}`);
    await user.click(await main().findByRole('link', { name: 'Bearbeiten' }));

    const title = await screen.findByLabelText(/Titel/);
    expect(title).toHaveValue('Kinder des Nebels');
    expect(screen.getByLabelText('Autor(en)')).toHaveValue('Brandon Sanderson, Jim Butcher');
    expect(screen.getByLabelText('Jahr')).toHaveValue('2018');
    expect(screen.getByLabelText('ISBN')).toHaveValue('9783492704793');
    expect(screen.getByLabelText('Format')).toHaveValue('Taschenbuch');
    expect(screen.getByLabelText('Ich besitze dieses Buch')).toBeChecked();

    await user.clear(title);
    await user.type(title, 'Kinder des Nebels – Neuausgabe');
    await user.clear(screen.getByLabelText('Jahr'));
    await user.click(screen.getByRole('button', { name: 'Änderungen speichern' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels – Neuausgabe' })).toBeInTheDocument();
    expect((await getBook(id))!.year).toBeNull();
  });

  it('ändert Genre und Lesestatus im Formular; schlägt feste und eigene Genres vor', async () => {
    await createBook(book({ title: 'Anderes Buch', isbn: null, genre: 'Cosy Crime' }));
    const id = await createBook(book({ genre: 'Fantasy', readingStatus: 'reading' }));
    const { user } = renderApp(`/buecher/${id}/bearbeiten`);

    const genre = await screen.findByLabelText('Genre');
    expect(genre).toHaveValue('Fantasy');
    expect(screen.getByLabelText('Lesestatus')).toHaveValue('reading');
    const suggestions = () => [...document.getElementById(genre.getAttribute('list')!)!.querySelectorAll('option')].map((o) => o.value);
    await waitFor(() =>
      expect(suggestions()).toEqual(['Fantasy', 'Science-Fiction', 'Krimi & Thriller', 'Roman', 'Sachbuch', 'Kinder & Jugend', 'Cosy Crime']),
    );

    await user.clear(genre);
    await user.type(genre, '  Science   Fantasy ');
    await user.selectOptions(screen.getByLabelText('Lesestatus'), 'Gelesen');
    await user.click(screen.getByRole('button', { name: 'Änderungen speichern' }));

    await screen.findByRole('heading', { level: 1, name: 'Kinder des Nebels' });
    expect(await getBook(id)).toMatchObject({ genre: 'Science Fantasy', readingStatus: 'read' });
  });

  it('erfasst ein neues Buch als ungelesen ohne Genre', async () => {
    const { user } = renderApp('/buecher/neu');
    expect(await screen.findByLabelText('Lesestatus')).toHaveValue('unread');
    expect(screen.getByLabelText('Genre')).toHaveValue('');
    await user.type(screen.getByLabelText(/Titel/), 'Neu');
    await user.click(screen.getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'Neu' });
    expect((await listBooks())[0]).toMatchObject({ readingStatus: 'unread', genre: '' });
  });

  it('warnt beim Bearbeiten nur vor anderen Büchern, nicht vor dem eigenen', async () => {
    const id = await createBook(book({ title: 'Eigenes Buch' }));
    await createBook(book({ title: 'Anderes Buch' }));
    renderApp(`/buecher/${id}/bearbeiten`);
    // Auf das fertige Ergebnis der Duplikat-Abfrage warten, dann prüfen
    const warning = await screen.findByRole('status');
    expect(warning).toHaveTextContent('Anderes Buch');
    expect(warning).not.toHaveTextContent('Eigenes Buch');
  });

  it('kann ein Buch ohne Jahr und ohne ISBN vorbelegen', async () => {
    const id = await createBook(book({ year: null, isbn: null }));
    renderApp(`/buecher/${id}/bearbeiten`);
    expect(await screen.findByLabelText('Jahr')).toHaveValue('');
    expect(screen.getByLabelText('ISBN')).toHaveValue('');
  });

  it('meldet unbekannte Bücher', async () => {
    renderApp('/buecher/gibt-es-nicht/bearbeiten');
    expect(await main().findByText('Dieses Buch gibt es nicht (mehr).')).toBeInTheDocument();
  });
});

describe('Flohmarkt-Seite', () => {
  it('bietet nur das Scannen an, kein Suchfeld', () => {
    renderApp('/');
    expect(main().getByRole('button', { name: 'Barcode scannen' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(main().getByText(/Scanne den Barcode auf der Buchrückseite/)).toBeInTheDocument();
  });

  it('zeigt zu einer ISBN nur das passende Buch, auch beim Zurückkehren über die Adresse', async () => {
    await createBook(book({ title: 'Hüter des Gesetzes', isbn: '9783492706643' }));
    await createBook(book({ title: 'Krieger des Feuers', isbn: '9783492705042' }));
    renderApp('/?q=9783492706643');
    expect(await main().findByText('Hüter des Gesetzes')).toBeInTheDocument();
    expect(main().getByText('ISBN 9783492706643')).toBeInTheDocument();
    expect(main().getAllByText('✓ vorhanden')).toHaveLength(1);
    expect(main().queryByText('Krieger des Feuers')).not.toBeInTheDocument();
  });

  it('zeigt erfasste, aber nicht vorhandene Bücher mit ✗', async () => {
    await createBook(book({ title: 'Bänder der Trauer', owned: false, isbn: '9783492706643' }));
    renderApp('/?q=9783492706643');
    expect(await main().findByText('✗ nicht vorhanden')).toBeInTheDocument();
  });

  it('sucht nicht nach Text aus einer alten Adresse', async () => {
    await createBook(book({ title: 'Der Hobbit' }));
    renderApp('/?q=hobbit');
    expect(main().getByText(/Scanne den Barcode/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(main().queryByText('Der Hobbit')).not.toBeInTheDocument();
    expect(main().queryByText('✗ Nicht in deiner Sammlung')).not.toBeInTheDocument();
  });
});
