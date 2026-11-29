import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  createBackup,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  type BackupData,
} from './backup';

const base = { createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z', deletedAt: null };

const sample = (): BackupData => ({
  series: [{ id: 's1', name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: 7, status: 'completed', notes: '', ...base }],
  works: [
    { id: 'w1', title: 'Kinder des Nebels', authors: ['Brandon Sanderson'], year: 2018, notes: '', ...base },
    { id: 'w2', title: 'Gelöscht', authors: [], year: null, notes: '', ...base, deletedAt: '2026-11-02T10:00:00.000Z' },
  ],
  seriesEntries: [{ id: 'e1', seriesId: 's1', workId: 'w1', volumeNumber: 1, volumeLabel: '1', ...base }],
  editions: [{ id: 'd1', workId: 'w1', isbn13: '9783492704793', publisher: 'Piper', year: 2018, format: 'Broschur', coverUrl: null, source: 'dnb', ...base }],
  copies: [{ id: 'c1', editionId: 'd1', acquiredAt: '2026-11-01', price: null, condition: '', notes: '', ...base }],
});

const file = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ ...createBackup(sample(), '1.0.0', new Date('2026-11-29T12:00:00.000Z')), ...overrides });

describe('Backup erstellen', () => {
  it('enthält Kennung, Formatversion, App-Version, Datum und alle Daten', () => {
    const backup = createBackup(sample(), '1.0.0', new Date('2026-11-29T12:00:00.000Z'));
    expect(backup).toMatchObject({ format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion: '1.0.0', createdAt: '2026-11-29T12:00:00.000Z' });
    expect(backup.data).toEqual(sample());
  });

  it('nutzt ohne Angabe das aktuelle Datum', () => {
    const before = Date.now();
    const created = Date.parse(createBackup(sample(), 'x').createdAt);
    expect(created).toBeGreaterThanOrEqual(before);
  });

  it('übersteht Speichern und Lesen verlustfrei (auch gelöschte Einträge)', () => {
    const backup = createBackup(sample(), '1.0.0');
    const result = parseBackup(serializeBackup(backup));
    expect(result.ok && result.backup).toEqual(backup);
  });

  it('zählt nur nicht gelöschte Bücher und Serien', () => {
    expect(summarizeBackup(createBackup(sample(), '1.0.0', new Date('2026-11-29T12:00:00.000Z')))).toEqual({
      books: 1,
      series: 1,
      createdAt: '2026-11-29T12:00:00.000Z',
    });
  });
});

describe('backupFileName', () => {
  it('nennt die Datei nach dem lokalen Datum mit eigener Endung', () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe('buecher-2026-01-05.bookbackup');
    expect(backupFileName()).toMatch(/^buecher-\d{4}-\d{2}-\d{2}\.bookbackup$/);
  });
});

describe('parseBackup – gültig', () => {
  it('liefert Backup und Zusammenfassung', () => {
    const result = parseBackup(file());
    expect(result).toMatchObject({ ok: true, summary: { books: 1, series: 1, createdAt: '2026-11-29T12:00:00.000Z' } });
  });

  it('akzeptiert ein leeres Backup', () => {
    const empty = JSON.stringify(createBackup({ series: [], works: [], seriesEntries: [], editions: [], copies: [] }, '1.0.0'));
    expect(parseBackup(empty)).toMatchObject({ ok: true, summary: { books: 0, series: 0 } });
  });
});

describe('parseBackup – ungültig', () => {
  const data = (change: (d: Record<string, unknown[]>) => void) => {
    const d = sample() as unknown as Record<string, unknown[]>;
    change(d);
    return file({ data: d });
  };

  it.each([
    ['kein JSON', 'Hallo', 'Die Datei ist kein Backup dieser App (kein gültiges Format).'],
    ['JSON-Liste statt Objekt', '[]', 'Die Datei ist kein Backup dieser App.'],
    ['fremdes JSON', '{"name":"x"}', 'Die Datei ist kein Backup dieser App.'],
    ['neuere Formatversion', file({ version: BACKUP_VERSION + 1 }), 'Das Backup stammt aus einer neueren Version der App. Bitte zuerst die App aktualisieren.'],
    ['Formatversion fehlt', file({ version: undefined }), 'Das Backup ist beschädigt (unbekannte Formatversion).'],
    ['Formatversion 0', file({ version: 0 }), 'Das Backup ist beschädigt (unbekannte Formatversion).'],
    ['Formatversion 1.5', file({ version: 1.5 }), 'Das Backup ist beschädigt (unbekannte Formatversion).'],
    ['Datum ungültig', file({ createdAt: 'gestern' }), 'Das Backup ist beschädigt (Angaben fehlen).'],
    ['Datum fehlt', file({ createdAt: undefined }), 'Das Backup ist beschädigt (Angaben fehlen).'],
    ['Daten fehlen', file({ data: undefined }), 'Das Backup ist beschädigt (Angaben fehlen).'],
    ['Tabelle fehlt', data((d) => delete d.copies), 'Das Backup ist beschädigt (Daten fehlen).'],
    ['Eintrag ist kein Objekt', data((d) => d.works!.push('x')), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['ID fehlt', data((d) => d.works!.push({ ...sample().works[0], id: '' })), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['Zeitstempel fehlt', data((d) => d.works!.push({ ...sample().works[0], id: 'w9', updatedAt: undefined })), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['Löschdatum falsch', data((d) => d.works!.push({ ...sample().works[0], id: 'w9', deletedAt: 5 })), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['Titel fehlt', data((d) => d.works!.push({ ...sample().works[0], id: 'w9', title: undefined })), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['Autoren keine Liste', data((d) => d.series!.push({ ...sample().series[0], id: 's9', authors: 'X' })), 'Das Backup ist beschädigt (ungültiger Eintrag).'],
    ['doppelte ID', data((d) => d.works!.push({ ...sample().works[0] })), 'Das Backup ist beschädigt (doppelte Einträge).'],
  ])('lehnt ab: %s', (_, text, error) => {
    expect(parseBackup(text)).toEqual({ ok: false, error });
  });
});
