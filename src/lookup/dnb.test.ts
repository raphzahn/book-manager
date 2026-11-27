import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { bindingFormat, dnbRecordToBook, dnbUrl, invertName, lookupDnb } from './dnb';
import { decodeMarcText, parseMarcRecords, sub } from './marc';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');
const book = (isbn: string) => dnbRecordToBook(parseMarcRecords(fixture(`dnb-${isbn}.xml`))[0]!);

describe('MARC-Leser', () => {
  it('entfernt Nichtsortierzeichen und Entities', () => {
    expect(decodeMarcText('&#152;Der&#156; Hobbit &amp; Co &lt;1&gt; &quot;x&quot; &apos;y&apos; &#x41;')).toBe('Der Hobbit & Co <1> "x" \'y\' A');
  });

  it('wandelt zerlegte Umlaute der DNB in die übliche Form um (NFC)', () => {
    const decomposed = 'zuru\u0308ck';
    expect(decodeMarcText(decomposed)).toBe('zurück');
    expect(decodeMarcText(decomposed)).toHaveLength(6);
    expect(book('9783608939774').title).toBe('Der Hobbit oder hin und zurück'.normalize('NFC'));
  });

  it('liest Datensatzkopf, mehrfache Steuerfelder und Unterfelder', () => {
    const [record] = parseMarcRecords(fixture('dnb-9783641144005.xml'));
    expect(record!.leader[6]).toBe('a');
    expect(record!.controlFields['007']).toEqual(['cr||||||||||||']);
    expect(sub(undefined, 'a')).toBe('');
  });

  it('kommt mit einem Datensatz ohne Datensatzkopf zurecht', () => {
    const [record] = parseMarcRecords('<record xmlns="http://www.loc.gov/MARC21/slim"></record>');
    expect(record).toEqual({ leader: '', controlFields: {}, fields: [] });
    expect(dnbRecordToBook(record!).format).toBe('');
  });

  it('liefert keine Datensätze für eine leere Antwort', () => {
    expect(parseMarcRecords(fixture('dnb-notfound.xml'))).toEqual([]);
    expect(parseMarcRecords('')).toEqual([]);
  });
});

describe('Hilfsfunktionen', () => {
  it('dreht «Nachname, Vorname» um', () => {
    expect(invertName('Sanderson, Brandon')).toBe('Brandon Sanderson');
    expect(invertName('Tolkien, J. R. R.')).toBe('J. R. R. Tolkien');
    expect(invertName(' Homer ')).toBe('Homer');
  });

  it.each([
    ['Pp. : DM 26.00', '', 'Hardcover'],
    ['geb. : EUR 20.00', '', 'Hardcover'],
    ['Broschur : EUR 18.00', '', 'Broschur'],
    ['kart. : EUR 8.95', '', 'Broschur'],
    ['Kt.', '', 'Broschur'],
    ['Broschur', 'Taschenbuchausgabe', 'Taschenbuch'],
    ['EUR 12.00', '', ''],
    ['', '', ''],
  ])('Einband «%s» / Ausgabe «%s» → «%s»', (binding, edition, expected) => {
    expect(bindingFormat(binding, edition)).toBe(expected);
  });

  it('baut die Abfrage-Adresse mit der ISBN', () => {
    expect(dnbUrl('9783492704793')).toBe(
      'https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&maximumRecords=1&recordSchema=MARC21-xml&query=num%3D9783492704793',
    );
  });
});

describe('dnbRecordToBook – echte Datensätze', () => {
  it('Kinder des Nebels: Grunddaten und Serie, Übersetzer nicht als Autor', () => {
    expect(book('9783492704793')).toEqual({
      source: 'dnb',
      title: 'Kinder des Nebels',
      authors: ['Brandon Sanderson'],
      year: 2018,
      publisher: 'Piper',
      format: 'Broschur',
      series: [{ name: 'Die Nebelgeborenen', volumeLabel: '1' }],
    });
  });

  it('Schatten über Elantel: Unterserie und Klammerschreibweise «[5]»', () => {
    expect(book('9783492704359').series).toEqual([
      { name: 'Wax und Wayne', volumeLabel: '2' },
      { name: 'Die Nebelgeborenen', volumeLabel: '5' },
    ]);
  });

  it('Hüter des Gesetzes: zwei Serien', () => {
    expect(book('9783492706643').series).toEqual([
      { name: 'Wax und Wayne', volumeLabel: '1' },
      { name: 'Die Nebelgeborenen', volumeLabel: '4' },
    ]);
  });

  it('Warrior Cats: verschachtelte Reihe mit «Band 1» und «Staffel 8»', () => {
    const data = book('9783407814104');
    expect(data).toMatchObject({ title: 'Fluss', authors: ['Erin Hunter'], publisher: 'Gulliver', format: 'Broschur' });
    expect(data.series).toEqual([
      { name: 'Ein sternenloser Clan', volumeLabel: 'Band 1' },
      { name: 'Warrior cats', volumeLabel: 'Staffel 8' },
    ]);
  });

  it('Der Hobbit: «Hobbit-Presse» (Indikator 0) ist keine Serie; Originaltitel nicht als Autor', () => {
    expect(book('9783608939774')).toEqual({
      source: 'dnb',
      title: 'Der Hobbit oder hin und zurück',
      authors: ['J. R. R. Tolkien'],
      year: 2012,
      publisher: 'Klett-Cotta',
      format: 'Hardcover',
      series: [],
    });
  });

  it('Der Marsianer: Jahr aus 008 trotz «10/15», Taschenbuch aus der Ausgabe, keine Serie', () => {
    expect(book('9783453316911')).toMatchObject({ title: 'Der Marsianer', year: 2015, format: 'Taschenbuch', series: [] });
  });

  it('Der Zeitdieb: Verlagsreihe «Goldmann 45739» ($7 = as) wird aussortiert', () => {
    expect(book('9783442457397')).toMatchObject({ title: 'Der Zeitdieb', publisher: 'Goldmann', series: [] });
  });

  it('Tribute von Panem: Serie und Band aus dem Titel, Verlagsreihe aussortiert', () => {
    expect(book('9783841501349')).toMatchObject({
      title: 'Tödliche Spiele',
      authors: ['Suzanne Collins'],
      year: 2012,
      series: [{ name: 'Die Tribute von Panem', volumeLabel: '1' }],
    });
  });

  it('Harry Potter: gebunden, ohne Serienangabe in der DNB', () => {
    expect(book('9783551551672')).toMatchObject({ authors: ['J. K. Rowling'], year: 1998, format: 'Hardcover', series: [] });
  });

  it('erkennt ein E-Book', () => {
    expect(book('9783641144005').format).toBe('E-Book');
  });

  it('erkennt ein Hörbuch', () => {
    expect(book('9783837132342').format).toBe('Hörbuch');
  });
});

describe('dnbRecordToBook – Grenzfälle', () => {
  const record = (xml: string) =>
    dnbRecordToBook(parseMarcRecords(`<record xmlns="http://www.loc.gov/MARC21/slim"><leader>00000nam</leader>${xml}</record>`)[0]!);
  const field = (tag: string, ind1: string, subs: [string, string][]) =>
    `<datafield tag="${tag}" ind1="${ind1}" ind2=" ">${subs.map(([c, v]) => `<subfield code="${c}">${v}</subfield>`).join('')}</datafield>`;

  it('nutzt 490 (Indikator 1), wenn 800/830 fehlen, auch mit Band im Text', () => {
    const data = record(field('245', '1', [['a', 'Titel']]) + field('490', '1', [['a', 'Meine Reihe ; 3']]) + field('490', '1', [['a', 'Andere Reihe'], ['v', '2']]));
    expect(data.series).toEqual([
      { name: 'Meine Reihe', volumeLabel: '3' },
      { name: 'Andere Reihe', volumeLabel: '2' },
    ]);
  });

  it('erkennt Verlagsreihen allein am Kennzeichen $7 = «as» (auch ohne verräterischen Namen)', () => {
    const data = record(
      field('245', '1', [['a', 'Titel']]) +
        field('264', ' ', [['b', 'Irgendein Verlag']]) +
        field('830', ' ', [['a', 'Edition Klassiker'], ['v', '5'], ['7', 'as']]) +
        field('830', ' ', [['a', 'Echte Reihe'], ['v', '2'], ['7', 'am']]),
    );
    expect(data.series).toEqual([{ name: 'Echte Reihe', volumeLabel: '2' }]);
  });

  it('kommt mit fast leeren Datensätzen zurecht', () => {
    expect(record('')).toEqual({ source: 'dnb', title: '', authors: [], year: null, publisher: '', format: '', series: [] });
  });

  it('nimmt das Jahr aus 264 $c, wenn 008 keines enthält; sonst aus 260', () => {
    expect(record(field('264', ' ', [['b', 'Verlag'], ['c', '[1999]']])).year).toBe(1999);
    expect(record('<controlfield tag="008">200101s||||</controlfield>' + field('260', ' ', [['b', 'Alt'], ['c', 'ca. 1985']]))).toMatchObject({
      year: 1985,
      publisher: 'Alt',
    });
  });

  it('nimmt beim mehrteiligen Werk ohne $p den Haupttitel', () => {
    expect(record(field('245', '1', [['a', 'Gesamtwerk'], ['n', 'Bd. 2']])).title).toBe('Gesamtwerk');
  });

  it('entfernt doppelte Autoren', () => {
    const author = field('100', '1', [['a', 'Weir, Andy'], ['4', 'aut']]);
    expect(record(author + author.replace('100', '700')).authors).toEqual(['Andy Weir']);
  });
});

describe('lookupDnb', () => {
  const respond = (body: string, status = 200) => vi.fn().mockResolvedValue(new Response(body, { status }));

  it('fragt die DNB ab und liefert die Buchdaten', async () => {
    const fetch = respond(fixture('dnb-9783492704793.xml'));
    const data = await lookupDnb('9783492704793', { fetch });
    expect(fetch).toHaveBeenCalledWith(dnbUrl('9783492704793'), { signal: undefined });
    expect(data?.title).toBe('Kinder des Nebels');
  });

  it('liefert null, wenn die DNB das Buch nicht kennt', async () => {
    expect(await lookupDnb('9780000000002', { fetch: respond(fixture('dnb-notfound.xml')) })).toBeNull();
  });

  it('meldet Serverfehler', async () => {
    await expect(lookupDnb('9783492704793', { fetch: respond('', 503) })).rejects.toThrow('DNB antwortet mit HTTP 503');
  });

  it('nutzt ohne Angabe das globale fetch', async () => {
    const fetch = respond(fixture('dnb-notfound.xml'));
    vi.stubGlobal('fetch', fetch);
    await lookupDnb('9780000000002');
    expect(fetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
