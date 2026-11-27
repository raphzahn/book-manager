import { describe, expect, it } from 'vitest';
import { cleanIsbn, isbn10ToIsbn13, isValidIsbn10, isValidIsbn13, normalizeIsbn } from './isbn';

describe('normalizeIsbn', () => {
  it.each([
    ['978-3-492-70479-3', '9783492704793'], // Kinder des Nebels
    ['978 3 453 31691 1', '9783453316911'], // Der Marsianer
    ['9783608939774', '9783608939774'], // Der Hobbit
    ['3-551-55167-7', '9783551551672'], // Harry Potter 1, ISBN-10 → 13
    ['3442457394', '9783442457397'], // Der Zeitdieb, ISBN-10 → 13
  ])('%s → %s', (input, expected) => {
    expect(normalizeIsbn(input)).toBe(expected);
  });

  it.each([
    ['978-3-492-70479-4'], // falsche Prüfziffer
    ['3-551-55167-8'], // falsche Prüfziffer ISBN-10
    ['12345'], // zu kurz
    ['4006381333931'], // EAN-13, aber keine ISBN (kein 978/979)
    [''],
  ])('%s → null', (input) => {
    expect(normalizeIsbn(input)).toBeNull();
  });
});

describe('Einzelfunktionen', () => {
  it('cleanIsbn entfernt Trennzeichen und behält X', () => {
    expect(cleanIsbn('0-8044-2957-x')).toBe('080442957X');
  });

  it('erkennt ISBN-10 mit Prüfziffer X', () => {
    expect(isValidIsbn10('080442957X')).toBe(true);
  });

  it('lehnt ISBN-10 mit X an falscher Stelle oder falscher Länge ab', () => {
    expect(isValidIsbn10('08044X9575')).toBe(false);
    expect(isValidIsbn10('080442957')).toBe(false);
  });

  it('erkennt ISBN-13', () => {
    expect(isValidIsbn13('9783492706643')).toBe(true);
    expect(isValidIsbn13('9783492706644')).toBe(false);
  });

  it('wandelt ISBN-10 in ISBN-13 um', () => {
    expect(isbn10ToIsbn13('080442957X')).toBe('9780804429573');
  });
});
