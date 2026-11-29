// ISBN-Hilfsfunktionen: Bereinigung, Prüfziffer, Umwandlung ISBN-10 → ISBN-13

/** Entfernt alles ausser Ziffern und X (Prüfziffer bei ISBN-10) */
export function cleanIsbn(input: string): string {
  return input.toUpperCase().replace(/[^0-9X]/g, '');
}

export function isValidIsbn10(isbn: string): boolean {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const char = isbn[i]!;
    const value = char === 'X' ? 10 : Number(char);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

function isbn13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

export function isValidIsbn13(isbn: string): boolean {
  if (!/^97[89]\d{10}$/.test(isbn)) return false;
  return isbn13CheckDigit(isbn.slice(0, 12)) === Number(isbn[12]);
}

/** Wandelt eine gültige ISBN-10 in die entsprechende ISBN-13 (Präfix 978) um */
export function isbn10ToIsbn13(isbn10: string): string {
  const first12 = '978' + isbn10.slice(0, 9);
  return first12 + isbn13CheckDigit(first12);
}

/**
 * Normalisiert eine beliebig geschriebene ISBN (mit Bindestrichen, Leerzeichen, ISBN-10 oder -13)
 * zu einer ISBN-13 ohne Trennzeichen. Gibt null zurück, wenn die Eingabe keine gültige ISBN ist.
 */
export function normalizeIsbn(input: string): string | null {
  const isbn = cleanIsbn(input);
  if (isbn.length === 13) return isValidIsbn13(isbn) ? isbn : null;
  if (isbn.length === 10) return isValidIsbn10(isbn) ? isbn10ToIsbn13(isbn) : null;
  return null;
}

/**
 * Liest eine ISBN aus einem gescannten Barcode. Bücher tragen einen EAN-13-Barcode, der mit 978 oder
 * 979 beginnt (= ISBN-13). Andere Barcodes (z. B. Preisetiketten) ergeben null.
 */
export function isbnFromBarcode(rawValue: string): string | null {
  const digits = rawValue.trim();
  if (!/^\d{13}$/.test(digits)) return null;
  return isValidIsbn13(digits) ? digits : null;
}
