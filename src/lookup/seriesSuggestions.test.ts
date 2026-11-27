import { describe, expect, it } from 'vitest';
import {
  cleanSeriesName,
  cleanVolumeLabel,
  filterSeriesSuggestions,
  isPublisherSeries,
  splitSeriesText,
} from './seriesSuggestions';

describe('Bereinigung', () => {
  it('entfernt Klammern und Satzzeichen am Ende des Namens', () => {
    expect(cleanSeriesName('[Die Nebelgeborenen]')).toBe('Die Nebelgeborenen');
    expect(cleanSeriesName('Warrior Cats  - ')).toBe('Warrior Cats');
  });

  it('bereinigt Bandangaben', () => {
    expect(cleanVolumeLabel('[5]')).toBe('5');
    expect(cleanVolumeLabel('Bd.  2 .')).toBe('Bd. 2');
  });
});

describe('splitSeriesText', () => {
  it.each([
    ['[Die Nebelgeborenen] ; [5]', 'Die Nebelgeborenen', '5'],
    ['Harry Potter, Band 1', 'Harry Potter', 'Band 1'],
    ['Warrior Cats, Staffel 8', 'Warrior Cats', 'Staffel 8'],
    ['Goldmann -- 45739', 'Goldmann', '45739'],
    ['Die Nebelgeborenen', 'Die Nebelgeborenen', ''],
    ['Heyne TB 31691', 'Heyne TB 31691', ''],
  ])('«%s» → «%s» / «%s»', (text, name, volumeLabel) => {
    expect(splitSeriesText(text)).toEqual({ name, volumeLabel });
  });
});

describe('isPublisherSeries', () => {
  it.each([
    ['Hobbit-Presse', '', 'Klett-Cotta', 'bekannte Verlagsreihe'],
    ['Goldmann', '45739', 'Goldmann', 'Name = Verlag'],
    ['Heyne TB', '', 'Wilhelm Heyne Verlag', 'erstes Wort im Verlagsnamen'],
    ['Oetinger', '', 'Oetinger-Taschenbuch GmbH', 'Name im Verlagsnamen enthalten'],
    ['Piper Fantasy', '8517', 'Piper', 'Verlag im Namen enthalten'],
    ['Edition Neue Welt', '134', 'Anderer Verlag', 'dreistellige Verlagsnummer'],
    ['', '1', 'Piper', 'leerer Name'],
  ])('«%s» (%s) bei Verlag «%s» → Verlagsreihe (%s)', (name, volumeLabel, publisher) => {
    expect(isPublisherSeries({ name, volumeLabel }, publisher)).toBe(true);
  });

  it.each([
    ['Die Nebelgeborenen', '1', 'Piper'],
    ['Die Nebelgeborenen', '1', 'Verlag Die Werkstatt'],
    ['Warrior cats', 'Staffel 8', 'Gulliver'],
    ['Gregs Tagebuch', '21', 'Baumhaus'],
    ['Die drei ???', '99', ''],
  ])('«%s» (%s) bei Verlag «%s» → echte Serie', (name, volumeLabel, publisher) => {
    expect(isPublisherSeries({ name, volumeLabel }, publisher)).toBe(false);
  });
});

describe('filterSeriesSuggestions', () => {
  it('entfernt Verlagsreihen und bereinigt die übrigen', () => {
    expect(
      filterSeriesSuggestions(
        [
          { name: '[Die Nebelgeborenen]', volumeLabel: '[5]' },
          { name: 'Piper', volumeLabel: '8517' },
        ],
        'Piper',
      ),
    ).toEqual([{ name: 'Die Nebelgeborenen', volumeLabel: '5' }]);
  });

  it('fasst denselben Namen zusammen und behält die erste Bandangabe', () => {
    expect(
      filterSeriesSuggestions(
        [
          { name: 'Die Nebelgeborenen', volumeLabel: '' },
          { name: 'die nebelgeborenen', volumeLabel: '4' },
          { name: 'Die Nebelgeborenen', volumeLabel: '9' },
        ],
        '',
      ),
    ).toEqual([{ name: 'Die Nebelgeborenen', volumeLabel: '4' }]);
  });
});
