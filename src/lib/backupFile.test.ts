// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canShareFile, daysSince, downloadFile, lastBackupDate, makeBackupFile, rememberBackup, shareFile } from './backupFile';

const file = () => makeBackupFile('{"a":1}', 'buecher-2026-11-29.bookbackup');

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
});

describe('Datei', () => {
  it('erstellt eine JSON-Datei mit dem Backup-Namen', async () => {
    const f = file();
    expect(f.name).toBe('buecher-2026-11-29.bookbackup');
    expect(f.type).toBe('application/json');
    expect(await f.text()).toBe('{"a":1}');
  });

  it('speichert per Download und gibt den Speicher danach wieder frei', () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('buecher-2026-11-29.bookbackup');
      expect(this.href).toBe('blob:test');
    });
    downloadFile(file());
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});

describe('Teilen', () => {
  it('ist nur möglich, wenn der Browser Dateien teilen kann', () => {
    expect(canShareFile(file())).toBe(false);
    Object.defineProperty(navigator, 'share', { value: vi.fn(), configurable: true });
    expect(canShareFile(file())).toBe(false);
    Object.defineProperty(navigator, 'canShare', { value: vi.fn(() => false), configurable: true });
    expect(canShareFile(file())).toBe(false);
    Object.defineProperty(navigator, 'canShare', { value: vi.fn(() => true), configurable: true });
    expect(canShareFile(file())).toBe(true);
  });

  it.each([
    ['geteilt', undefined, 'shared'],
    ['abgebrochen', new DOMException('abgebrochen', 'AbortError'), 'cancelled'],
    ['fehlgeschlagen', new DOMException('nein', 'NotAllowedError'), 'failed'],
    ['unbekannter Fehler', new Error('x'), 'failed'],
  ])('meldet %s', async (_, error, outcome) => {
    const share = vi.fn(async () => {
      if (error) throw error;
    });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const f = file();
    expect(await shareFile(f)).toBe(outcome);
    expect(share).toHaveBeenCalledWith({ files: [f], title: 'buecher-2026-11-29.bookbackup' });
  });
});

describe('Letztes Backup', () => {
  it('merkt sich das Datum', () => {
    expect(lastBackupDate()).toBeNull();
    rememberBackup(new Date('2026-11-29T12:00:00.000Z'));
    expect(lastBackupDate()).toEqual(new Date('2026-11-29T12:00:00.000Z'));
    rememberBackup();
    expect(lastBackupDate()!.getTime()).toBeGreaterThan(new Date('2026-11-29T12:00:00.000Z').getTime() - 1);
  });

  it('ignoriert ungültige Werte', () => {
    localStorage.setItem('last-backup-at', 'kaputt');
    expect(lastBackupDate()).toBeNull();
  });

  it('funktioniert ohne lokalen Speicher', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blockiert');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blockiert');
    });
    expect(() => rememberBackup()).not.toThrow();
    expect(lastBackupDate()).toBeNull();
  });

  it('rechnet die Tage seit dem letzten Backup', () => {
    const now = new Date('2026-11-29T12:00:00.000Z');
    expect(daysSince(new Date('2026-11-29T08:00:00.000Z'), now)).toBe(0);
    expect(daysSince(new Date('2026-10-29T12:00:00.000Z'), now)).toBe(31);
    expect(daysSince(new Date(), new Date())).toBe(0);
    expect(daysSince(new Date(Date.now() - 86_400_000 * 2))).toBe(2);
  });
});
