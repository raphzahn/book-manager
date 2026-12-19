// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOK_LIST_PREFS_KEY, DEFAULT_PREFS, loadBookListPrefs, saveBookListPrefs } from './bookListPrefs';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('Sortierung und Filter merken', () => {
  it('nutzt ohne gespeicherte Wahl Titel und Alle', () => {
    expect(loadBookListPrefs()).toEqual({ sort: 'title', filter: 'all' });
  });

  it('merkt sich die Wahl', () => {
    saveBookListPrefs({ sort: 'recent', filter: 'wanted' });
    expect(loadBookListPrefs()).toEqual({ sort: 'recent', filter: 'wanted' });
  });

  it('nutzt in der stabilen Version den Schlüssel ohne Beta-Präfix', () => {
    expect(BOOK_LIST_PREFS_KEY).toBe('book-list');
  });

  it.each([
    ['kaputtes JSON', '{nicht json'],
    ['null', 'null'],
    ['eine Zahl', '42'],
  ])('fällt bei %s auf die Voreinstellung zurück', (_, raw) => {
    localStorage.setItem(BOOK_LIST_PREFS_KEY, raw);
    expect(loadBookListPrefs()).toEqual(DEFAULT_PREFS);
  });

  it('ersetzt nur unbekannte Werte und behält gültige', () => {
    localStorage.setItem(BOOK_LIST_PREFS_KEY, JSON.stringify({ sort: 'year', filter: 'kaputt' }));
    expect(loadBookListPrefs()).toEqual({ sort: 'year', filter: 'all' });
  });

  it('kommt ohne Speicher aus (z. B. privates Fenster)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    expect(() => saveBookListPrefs({ sort: 'author', filter: 'owned' })).not.toThrow();
    expect(loadBookListPrefs()).toEqual(DEFAULT_PREFS);
  });
});
