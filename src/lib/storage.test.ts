import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, getStorageInfo, requestPersistentStorage } from './storage';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(storage: Partial<StorageManager> | undefined) {
  vi.stubGlobal('navigator', { storage });
}

describe('formatBytes', () => {
  it.each([
    [null, '–'],
    [0, '0 B'],
    [512, '512 B'],
    [1023, '1023 B'],
    [1024, '1.0 KB'],
    [1536, '1.5 KB'],
    [1024 ** 2, '1.0 MB'],
    [5.25 * 1024 ** 2, '5.3 MB'],
    [1024 ** 3, '1.0 GB'],
    [1.4 * 1024 ** 3, '1.4 GB'],
  ])('%s → %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });
});

describe('getStorageInfo', () => {
  it('meldet «nicht unterstützt», wenn navigator.storage fehlt', async () => {
    stubStorage(undefined);
    expect(await getStorageInfo()).toEqual({ supported: false, persisted: false, usageBytes: null, quotaBytes: null });
  });

  it('meldet «nicht unterstützt», wenn persisted() fehlt', async () => {
    stubStorage({});
    expect((await getStorageInfo()).supported).toBe(false);
  });

  it('liefert Status, Belegung und Kontingent', async () => {
    stubStorage({
      persisted: vi.fn().mockResolvedValue(true),
      estimate: vi.fn().mockResolvedValue({ usage: 2048, quota: 1_000_000 }),
    });
    expect(await getStorageInfo()).toEqual({ supported: true, persisted: true, usageBytes: 2048, quotaBytes: 1_000_000 });
  });

  it('kommt ohne estimate() aus', async () => {
    stubStorage({ persisted: vi.fn().mockResolvedValue(false) });
    expect(await getStorageInfo()).toEqual({ supported: true, persisted: false, usageBytes: null, quotaBytes: null });
  });

  it('setzt fehlende Werte aus estimate() auf null', async () => {
    stubStorage({
      persisted: vi.fn().mockResolvedValue(false),
      estimate: vi.fn().mockResolvedValue({}),
    });
    const info = await getStorageInfo();
    expect(info.usageBytes).toBeNull();
    expect(info.quotaBytes).toBeNull();
  });
});

describe('requestPersistentStorage', () => {
  it('gibt true zurück, wenn der Browser zustimmt', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    stubStorage({ persist });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('gibt false zurück, wenn der Browser ablehnt', async () => {
    stubStorage({ persist: vi.fn().mockResolvedValue(false) });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('gibt false zurück, wenn die API fehlt', async () => {
    stubStorage(undefined);
    expect(await requestPersistentStorage()).toBe(false);
  });
});
