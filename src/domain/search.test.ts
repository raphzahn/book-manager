import { describe, expect, it } from 'vitest';
import { filterBooks, matchesQuery, queryTokens, searchVariants, type SearchableBook } from './search';

const hueter: SearchableBook = {
  title: 'Hüter des Gesetzes',
  authors: ['Brandon Sanderson'],
  isbns: ['9783492706643'],
};
const marsianer: SearchableBook = { title: 'Der Marsianer', authors: ['Andy Weir'], isbns: ['9783453316911'] };
const potter: SearchableBook = { title: 'Harry Potter und der Stein der Weisen', authors: ['J. K. Rowling'], isbns: ['9783551551672'] };
const ohneIsbn: SearchableBook = { title: 'Größenwahn & Café', authors: [], isbns: [] };

describe('searchVariants', () => {
  it('liefert Kurz- und Langform für Umlaute', () => {
    expect(searchVariants('Hüter')).toEqual(['huter', 'hueter']);
    expect(searchVariants('Größe')).toEqual(['grosse', 'groesse']);
  });

  it('entfernt Akzente, Satzzeichen und doppelte Leerzeichen', () => {
    expect(searchVariants('  Café — Crème!  ')[0]).toBe('cafe creme');
  });
});

describe('queryTokens', () => {
  it('zerlegt in normalisierte Wörter', () => {
    expect(queryTokens('  Hüter,  DES ')).toEqual(['huter', 'des']);
  });

  it('liefert keine Wörter für leere oder reine Satzzeichen-Eingaben', () => {
    expect(queryTokens('')).toEqual([]);
    expect(queryTokens('  -- !! ')).toEqual([]);
  });
});

describe('matchesQuery – Text', () => {
  it.each(['hüter', 'Hueter', 'huter', 'HÜTER DES', 'des hüter', 'gesetz', 'sanderson', 'brandon hüter'])(
    'findet «Hüter des Gesetzes» mit «%s»',
    (query) => {
      expect(matchesQuery(hueter, query)).toBe(true);
    },
  );

  it('findet Wortteile in zusammengesetzten Wörtern', () => {
    const nebel = { title: 'Die Nebelgeborenen', authors: [], isbns: [] };
    expect(matchesQuery(nebel, 'geborenen')).toBe(true);
  });

  it('findet Wortteile bewusst auch mitten im Wort (lieber ein Treffer zu viel)', () => {
    // «der» steckt in «Sanderson» – gewollt, damit auf dem Flohmarkt nichts übersehen wird
    expect(matchesQuery(hueter, 'der')).toBe(true);
  });

  it('verlangt, dass jedes Wort vorkommt', () => {
    expect(matchesQuery(hueter, 'hüter weir')).toBe(false);
  });

  it('findet nichts bei leerer Anfrage', () => {
    expect(matchesQuery(hueter, '   ')).toBe(false);
  });

  it('sucht auch in Büchern ohne Autor und ohne ISBN', () => {
    expect(matchesQuery(ohneIsbn, 'groessenwahn cafe')).toBe(true);
  });
});

describe('matchesQuery – ISBN', () => {
  it.each(['978-3-492-70664-3', '9783492706643', '978 3492 70664 3'])('findet per vollständiger ISBN-13 «%s»', (q) => {
    expect(matchesQuery(hueter, q)).toBe(true);
  });

  it('findet per ISBN-10 (wird in ISBN-13 umgewandelt)', () => {
    expect(matchesQuery(potter, '3-551-55167-7')).toBe(true);
  });

  it('liefert bei gültiger ISBN nur exakte Treffer', () => {
    expect(matchesQuery(marsianer, '9783492706643')).toBe(false);
  });

  it('findet per ISBN-Teil ab 4 Ziffern', () => {
    expect(matchesQuery(marsianer, '31691')).toBe(true);
    expect(matchesQuery(marsianer, '3453-31691')).toBe(true);
  });

  it('sucht kurze Zahlen nicht in ISBNs, sondern im Text', () => {
    expect(matchesQuery(marsianer, '978')).toBe(false);
  });

  it('findet Zahlen im Titel', () => {
    const band = { title: 'Gregs Tagebuch 21', authors: [], isbns: ['9783833911354'] };
    expect(matchesQuery(band, '21')).toBe(true);
  });

  it('sucht gemischte Eingaben aus Wort und Zahl im Text, nicht in der ISBN', () => {
    expect(matchesQuery(marsianer, 'band 31691')).toBe(false);
  });
});

describe('filterBooks', () => {
  const all = [hueter, marsianer, potter];

  it('gibt bei leerer Anfrage alle Bücher zurück', () => {
    expect(filterBooks(all, '')).toBe(all);
    expect(filterBooks(all, '  ')).toBe(all);
  });

  it('filtert nach Titel, Autor und ISBN', () => {
    expect(filterBooks(all, 'stein')).toEqual([potter]);
    expect(filterBooks(all, 'weir')).toEqual([marsianer]);
    expect(filterBooks(all, '9783551551672')).toEqual([potter]);
  });

  it('liefert eine leere Liste, wenn nichts passt', () => {
    expect(filterBooks(all, 'tolkien')).toEqual([]);
  });
});
