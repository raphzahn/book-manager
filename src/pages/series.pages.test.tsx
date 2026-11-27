// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook, getBook } from '../db/books';
import { addToSeries, createSeries, getSeries, getSeriesOfBook, listSeries } from '../db/series';
import type { BookInput } from '../domain/bookForm';
import type { SeriesInput } from '../domain/seriesForm';

const main = () => within(screen.getByRole('main'));

const seriesInput = (overrides: Partial<SeriesInput> = {}): SeriesInput => ({
  name: 'Die Nebelgeborenen',
  authors: ['Brandon Sanderson'],
  totalVolumes: null,
  status: 'unknown',
  notes: '',
  ...overrides,
});

const book = (title: string, owned = true): BookInput => ({
  title, authors: ['Brandon Sanderson'], year: null, isbn: null, publisher: '', format: '', owned, notes: '',
});

/** Bände als Text, z. B. «Bd. 1 vorhanden Kinder des Nebels» */
const volumeRows = () =>
  within(main().getByRole('list', { name: 'Bände' }))
    .getAllByRole('listitem')
    .map((li) => {
      const cells = li.querySelectorAll('span');
      return [cells[0]?.textContent, cells[1]?.getAttribute('aria-label'), cells[2]?.textContent].join(' ');
    });

beforeEach(resetDb);

describe('Serien-Übersicht', () => {
  it('zeigt ohne Serien einen Hinweis und den Knopf zum Anlegen', async () => {
    renderApp('/serien');
    expect(await main().findByText(/Noch keine Serien/)).toBeInTheDocument();
    expect(main().getByText('0 Serien')).toBeInTheDocument();
    expect(main().getByRole('link', { name: '+ Serie anlegen' })).toHaveAttribute('href', '/serien/neu');
  });

  it('zeigt Serien mit Autoren und Fortschrittsbalken', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 5 }));
    await addToSeries(id, await createBook(book('Kinder des Nebels')), '1');
    await addToSeries(id, await createBook(book('Krieger des Feuers')), '2');
    renderApp('/serien');
    expect(await main().findByText('1 Serie')).toBeInTheDocument();
    expect(main().getByText('Brandon Sanderson')).toBeInTheDocument();
    const bar = main().getByRole('progressbar', { name: 'Fortschritt Die Nebelgeborenen' });
    expect(bar).toHaveAttribute('aria-valuenow', '2');
    expect(bar).toHaveAttribute('aria-valuemax', '5');
    expect(bar).toHaveAttribute('aria-valuetext', '2 von 5 vorhanden');
    expect(main().getByText('2/5')).toBeInTheDocument();
  });

  it('blendet die Autorenzeile aus, wenn keine Autoren angegeben sind', async () => {
    await createSeries(seriesInput({ authors: [] }));
    renderApp('/serien');
    const link = await main().findByRole('link', { name: /Die Nebelgeborenen/ });
    expect(link.querySelectorAll(':scope > span')).toHaveLength(2);
  });
});

describe('Serie anlegen', () => {
  it('speichert eine Serie und zeigt danach die Detailansicht mit allen fehlenden Bänden', async () => {
    const { user } = renderApp('/serien/neu');
    await user.type(screen.getByLabelText(/Name/), 'Die Nebelgeborenen');
    await user.type(screen.getByLabelText('Autor(en)'), 'Brandon Sanderson');
    await user.type(screen.getByLabelText('Anzahl Bände'), '3');
    await user.selectOptions(screen.getByLabelText('Status'), 'Abgeschlossen');
    await user.type(screen.getByLabelText('Notizen'), 'Mistborn');
    await user.click(screen.getByRole('button', { name: 'Serie speichern' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Die Nebelgeborenen' })).toBeInTheDocument();
    expect(main().getByText('Brandon Sanderson · Abgeschlossen')).toBeInTheDocument();
    expect(main().getByText('Mistborn')).toBeInTheDocument();
    expect(main().getByText('0/3')).toBeInTheDocument();
    expect(main().getByText('Es fehlen: 1, 2, 3')).toBeInTheDocument();
    expect(volumeRows()).toEqual(['Bd. 1 unbekannt nicht erfasst', 'Bd. 2 unbekannt nicht erfasst', 'Bd. 3 unbekannt nicht erfasst']);
  });

  it('verlangt einen Namen und setzt den Fokus darauf', async () => {
    const { user } = renderApp('/serien/neu');
    await user.click(screen.getByRole('button', { name: 'Serie speichern' }));
    const name = screen.getByLabelText(/Name/);
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Bitte einen Namen eingeben.');
    expect(name).toHaveFocus();
    expect(await listSeries()).toEqual([]);
  });

  it('prüft die Anzahl Bände und entfernt die Meldung beim Ändern', async () => {
    const { user } = renderApp('/serien/neu');
    await user.type(screen.getByLabelText(/Name/), 'X');
    const total = screen.getByLabelText('Anzahl Bände');
    await user.type(total, '0');
    await user.click(screen.getByRole('button', { name: 'Serie speichern' }));
    expect(total).toHaveAccessibleDescription('Bitte eine ganze Zahl zwischen 1 und 999 eingeben.');
    expect(total).toHaveFocus();
    await user.type(total, '5');
    expect(total).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('Falls bekannt')).toBeInTheDocument();
  });

  it('hat einen Zurück-Link zur Serienübersicht', () => {
    renderApp('/serien/neu');
    expect(main().getByRole('link', { name: '← Serien' })).toHaveAttribute('href', '/serien');
  });
});

describe('Serien-Detailansicht', () => {
  it('zeigt vorhandene, fehlende und unbekannte Bände mit Links', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 4 }));
    const kinder = await createBook(book('Kinder des Nebels'));
    await addToSeries(id, kinder, '1');
    await addToSeries(id, await createBook(book('Krieger des Feuers', false)), '2');
    await addToSeries(id, await createBook(book('Hüter des Gesetzes')), '4');
    renderApp(`/serien/${id}`);

    await main().findByText('2/4');
    expect(volumeRows()).toEqual([
      'Bd. 1 vorhanden Kinder des Nebels',
      'Bd. 2 fehlt Krieger des Feuers',
      'Bd. 3 unbekannt nicht erfasst',
      'Bd. 4 vorhanden Hüter des Gesetzes',
    ]);
    expect(main().getByText('Es fehlen: 2, 3')).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Kinder des Nebels' })).toHaveAttribute('href', `/buecher/${kinder}`);
    expect(main().getByRole('link', { name: 'Bd. 3 erfassen' })).toHaveAttribute('href', `/buecher/neu?serie=${id}&band=3`);
    expect(main().queryByRole('link', { name: 'Bd. 2 erfassen' })).not.toBeInTheDocument();
  });

  it('zeigt Zwischenbände mit Komma und meldet nichts als fehlend, wenn alles da ist', async () => {
    const id = await createSeries(seriesInput({ authors: [], status: 'ongoing' }));
    await addToSeries(id, await createBook(book('A')), '1');
    await addToSeries(id, await createBook(book('Novelle')), '1,5');
    renderApp(`/serien/${id}`);
    await main().findByText('2/2');
    expect(main().getByText('Läuft noch')).toBeInTheDocument();
    expect(volumeRows()).toEqual(['Bd. 1 vorhanden A', 'Bd. 1,5 vorhanden Novelle']);
    expect(main().queryByText(/Es fehlen/)).not.toBeInTheDocument();
  });

  it('zeigt Bände ohne Nummer am Ende, ohne «Erfassen»-Link', async () => {
    const id = await createSeries(seriesInput());
    await addToSeries(id, await createBook(book('Kinder des Nebels')), '1');
    await addToSeries(id, await createBook(book('Die Welt der Nebelgeborenen', false)), '');
    renderApp(`/serien/${id}`);
    await main().findByText('1/2');
    expect(volumeRows()).toEqual(['Bd. 1 vorhanden Kinder des Nebels', 'ohne Nr. fehlt Die Welt der Nebelgeborenen']);
    expect(main().queryAllByRole('link', { name: /^(Bd\.|ohne Nr\.).* erfassen$/ })).toHaveLength(0);
  });

  it('zeigt ohne Bände einen Hinweis', async () => {
    const id = await createSeries(seriesInput());
    renderApp(`/serien/${id}`);
    expect(await main().findByText(/Noch keine Bände/)).toBeInTheDocument();
  });

  it('meldet unbekannte Serien', async () => {
    renderApp('/serien/gibt-es-nicht');
    expect(await main().findByText('Diese Serie gibt es nicht (mehr).')).toBeInTheDocument();
  });
});

describe('Buch einer Serie zuordnen (in der Serie)', () => {
  it('ordnet ein vorhandenes Buch mit Bandnummer zu', async () => {
    const id = await createSeries(seriesInput());
    await createBook(book('Held aller Zeiten'));
    const { user } = renderApp(`/serien/${id}`);
    const submit = await main().findByRole('button', { name: 'Zuordnen' });
    expect(submit).toBeDisabled();
    await user.selectOptions(main().getByLabelText('Buch'), 'Held aller Zeiten');
    await user.type(main().getByLabelText('Band'), '3');
    await user.click(submit);

    expect(await main().findByText('Held aller Zeiten', { selector: 'a' })).toBeInTheDocument();
    expect(volumeRows()).toEqual(['Bd. 1 unbekannt nicht erfasst', 'Bd. 2 unbekannt nicht erfasst', 'Bd. 3 vorhanden Held aller Zeiten']);
    expect(main().getByText('Alle erfassten Bücher sind bereits zugeordnet.')).toBeInTheDocument();
  });

  it('ordnet nichts zu, wenn das Formular ohne Auswahl abgeschickt wird', async () => {
    const id = await createSeries(seriesInput());
    await createBook(book('Held aller Zeiten'));
    renderApp(`/serien/${id}`);
    fireEvent.submit((await main().findByRole('button', { name: 'Zuordnen' })).closest('form')!);
    expect((await getSeries(id))!.progress.slots).toEqual([]);
  });

  it('bietet bereits zugeordnete Bücher nicht mehr an', async () => {
    const id = await createSeries(seriesInput());
    await addToSeries(id, await createBook(book('Schon drin')), '1');
    await createBook(book('Noch frei'));
    renderApp(`/serien/${id}`);
    const options = Array.from(((await main().findByLabelText('Buch')) as HTMLSelectElement).options).map((o) => o.text);
    expect(options).toEqual(['Bitte wählen …', 'Noch frei']);
  });

  it('verlinkt das Erfassen eines neuen Buchs für die Serie', async () => {
    const id = await createSeries(seriesInput());
    renderApp(`/serien/${id}`);
    expect(await main().findByRole('link', { name: 'Neues Buch für diese Serie erfassen' })).toHaveAttribute('href', `/buecher/neu?serie=${id}`);
  });
});

describe('Buch aus einer Serie heraus erfassen', () => {
  it('übernimmt Band und Autoren, ordnet zu und kehrt zur Serie zurück', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 3 }));
    const { user } = renderApp(`/serien/${id}`);
    await user.click(await main().findByRole('link', { name: 'Bd. 3 erfassen' }));

    expect(await main().findByText(/Wird der Serie/)).toHaveTextContent('Wird der Serie «Die Nebelgeborenen» zugeordnet.');
    expect(main().getByLabelText('Band')).toHaveValue('3');
    expect(main().getByLabelText('Autor(en)')).toHaveValue('Brandon Sanderson');
    expect(main().getByRole('link', { name: '← Die Nebelgeborenen' })).toHaveAttribute('href', `/serien/${id}`);

    await user.type(main().getByLabelText(/Titel/), 'Held aller Zeiten');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Die Nebelgeborenen' })).toBeInTheDocument();
    expect(volumeRows()[2]).toBe('Bd. 3 vorhanden Held aller Zeiten');
  });

  it('lässt die Bandnummer vor dem Speichern ändern', async () => {
    const id = await createSeries(seriesInput());
    const { user } = renderApp(`/buecher/neu?serie=${id}`);
    const band = await main().findByLabelText('Band');
    expect(band).toHaveValue('');
    await user.type(band, '2,5');
    await user.type(main().getByLabelText(/Titel/), 'Novelle');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    await screen.findByRole('heading', { level: 1, name: 'Die Nebelgeborenen' });
    expect((await getSeries(id))!.progress.slots.map((s) => s.label)).toEqual(['Bd. 1', 'Bd. 2', 'Bd. 2,5']);
  });

  it('ignoriert eine unbekannte Serie und erfasst das Buch normal', async () => {
    const { user } = renderApp('/buecher/neu?serie=gibt-es-nicht');
    const title = await main().findByLabelText(/Titel/);
    expect(main().queryByText(/Wird der Serie/)).not.toBeInTheDocument();
    expect(main().getByRole('link', { name: '← Bücher' })).toBeInTheDocument();
    await user.type(title, 'Einzelband');
    await user.click(main().getByRole('button', { name: 'Buch speichern' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Einzelband' })).toBeInTheDocument();
  });
});

describe('Serie bearbeiten und löschen', () => {
  it('füllt das Formular vor und speichert Änderungen', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 3, status: 'ongoing' }));
    const { user } = renderApp(`/serien/${id}`);
    await user.click(await main().findByRole('link', { name: 'Serie bearbeiten' }));
    const name = await main().findByLabelText(/Name/);
    expect(name).toHaveValue('Die Nebelgeborenen');
    expect(main().getByLabelText('Anzahl Bände')).toHaveValue('3');
    expect(main().getByLabelText('Status')).toHaveValue('ongoing');
    await user.clear(name);
    await user.type(name, 'Mistborn');
    await user.clear(main().getByLabelText('Anzahl Bände'));
    await user.type(main().getByLabelText('Anzahl Bände'), '7');
    await user.click(main().getByRole('button', { name: 'Änderungen speichern' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Mistborn' })).toBeInTheDocument();
    expect(main().getByText('0/7')).toBeInTheDocument();
  });

  it('meldet unbekannte Serien beim Bearbeiten', async () => {
    renderApp('/serien/gibt-es-nicht/bearbeiten');
    expect(await main().findByText('Diese Serie gibt es nicht (mehr).')).toBeInTheDocument();
  });

  it('löscht erst nach Bestätigung; die Bücher bleiben', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Kinder des Nebels'));
    await addToSeries(id, workId, '1');
    const { user } = renderApp(`/serien/${id}`);
    await user.click(await main().findByRole('button', { name: 'Serie löschen' }));
    expect(main().getByRole('alertdialog', { name: 'Serie «Die Nebelgeborenen» wirklich löschen?' })).toHaveTextContent('Die Bücher bleiben erhalten.');
    await user.click(main().getByRole('button', { name: 'Ja, löschen' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Serien' })).toBeInTheDocument();
    expect(await getSeries(id)).toBeUndefined();
    expect(await getBook(workId)).toBeDefined();
  });

  it('löscht nicht, wenn abgebrochen wird', async () => {
    const id = await createSeries(seriesInput());
    const { user } = renderApp(`/serien/${id}`);
    await user.click(await main().findByRole('button', { name: 'Serie löschen' }));
    await user.click(main().getByRole('button', { name: 'Abbrechen' }));
    expect(main().queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await getSeries(id)).toBeDefined();
  });
});

describe('Serien in der Buch-Detailansicht', () => {
  it('bietet ohne Serien das Anlegen der ersten Serie an', async () => {
    const workId = await createBook(book('Der Marsianer'));
    renderApp(`/buecher/${workId}`);
    expect(await main().findByText('Gehört zu keiner Serie.')).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Erste Serie anlegen' })).toHaveAttribute('href', '/serien/neu');
  });

  it('ordnet das Buch einer Serie zu und verlinkt sie', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Hüter des Gesetzes'));
    const { user } = renderApp(`/buecher/${workId}`);
    const submit = await main().findByRole('button', { name: 'Zu Serie hinzufügen' });
    expect(submit).toBeDisabled();
    await user.selectOptions(main().getByLabelText('Serie'), 'Die Nebelgeborenen');
    await user.type(main().getByLabelText('Band'), '4');
    await user.click(submit);
    expect(await main().findByRole('link', { name: 'Die Nebelgeborenen · Bd. 4' })).toHaveAttribute('href', `/serien/${id}`);
    // Alle Serien zugeordnet: kein Formular und kein «Erste Serie anlegen» mehr
    expect(main().queryByRole('form', { name: 'Zu Serie hinzufügen' })).not.toBeInTheDocument();
    expect(main().queryByRole('link', { name: 'Erste Serie anlegen' })).not.toBeInTheDocument();
  });

  it('ordnet nichts zu, wenn das Formular ohne Serie abgeschickt wird', async () => {
    await createSeries(seriesInput());
    const workId = await createBook(book('A'));
    renderApp(`/buecher/${workId}`);
    fireEvent.submit(await main().findByRole('form', { name: 'Zu Serie hinzufügen' }));
    expect(await getSeriesOfBook(workId)).toEqual([]);
  });

  it('zeigt mehrere Serien und Bandangaben ohne Nummer im Wortlaut', async () => {
    const main1 = await createSeries(seriesInput({ name: 'Warrior Cats' }));
    const sub = await createSeries(seriesInput({ name: 'Ein sternenloser Clan' }));
    const workId = await createBook(book('Fluss'));
    await addToSeries(main1, workId, 'Staffel 8');
    await addToSeries(sub, workId, '');
    renderApp(`/buecher/${workId}`);
    expect(await main().findByRole('link', { name: 'Warrior Cats · Staffel 8' })).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Ein sternenloser Clan · ohne Nr.' })).toBeInTheDocument();
  });

  it('entfernt das Buch aus einer Serie', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Kinder des Nebels'));
    await addToSeries(id, workId, '1');
    const { user } = renderApp(`/buecher/${workId}`);
    await user.click(await main().findByRole('button', { name: 'Aus Serie «Die Nebelgeborenen» entfernen' }));
    expect(await main().findByText('Gehört zu keiner Serie.')).toBeInTheDocument();
    expect(await getSeriesOfBook(workId)).toEqual([]);
    // Die Serie ist danach wieder zur Auswahl verfügbar
    expect(main().getByRole('form', { name: 'Zu Serie hinzufügen' })).toBeInTheDocument();
  });
});
