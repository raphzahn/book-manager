// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BETA_DB_NAME,
  CHANNEL,
  CHANNEL_PREFERENCE_KEY,
  STABLE_DB_NAME,
  betaRedirectTarget,
  channelFrom,
  channelUrls,
  dbNameFor,
  decideRedirect,
  getChannelPreference,
  isChannelCached,
  setChannelPreference,
  storageKey,
  type RedirectInput,
} from './channel';

const BETA_CACHE = 'workbox-precache-v2-http://localhost:3000/book-manager/beta/';
const STABLE_CACHE = 'workbox-precache-v2-http://localhost:3000/book-manager/';

function stubCaches(names: string[] | 'fehlt' | 'fehler') {
  if (names === 'fehlt') vi.stubGlobal('caches', undefined);
  else if (names === 'fehler') vi.stubGlobal('caches', { keys: () => Promise.reject(new Error('gesperrt')) });
  else vi.stubGlobal('caches', { keys: () => Promise.resolve(names) });
}

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', 'http://localhost:3000/book-manager/');
  setOnline(true);
  stubCaches([]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Kanal dieses Builds', () => {
  it('ist in den Tests die stabile Version', () => {
    expect(CHANNEL).toBe('stable');
  });

  it.each([
    ['beta', 'beta'],
    ['stable', 'stable'],
    ['', 'stable'],
    ['Beta', 'stable'],
  ] as const)('«%s» ergibt %s', (value, channel) => {
    expect(channelFrom(value)).toBe(channel);
  });
});

describe('dbNameFor', () => {
  it('trennt die Datenbanken der beiden Kanäle', () => {
    expect(dbNameFor('stable')).toBe(STABLE_DB_NAME);
    expect(dbNameFor('beta')).toBe(BETA_DB_NAME);
    expect(STABLE_DB_NAME).toBe('book-manager'); // darf sich nie ändern: sonst wären die bisherigen Daten weg
    expect(BETA_DB_NAME).not.toBe(STABLE_DB_NAME);
  });
});

describe('storageKey', () => {
  it('lässt die Schlüssel der stabilen Version unverändert', () => {
    expect(storageKey('last-backup-at', 'stable')).toBe('last-backup-at');
  });

  it('gibt der Beta eigene Schlüssel', () => {
    expect(storageKey('last-backup-at', 'beta')).toBe('beta:last-backup-at');
  });
});

describe('channelUrls', () => {
  it.each([
    ['stabil auf GitHub Pages', '/book-manager/', 'stable', '/book-manager/', '/book-manager/beta/'],
    ['Beta auf GitHub Pages', '/book-manager/beta/', 'beta', '/book-manager/', '/book-manager/beta/'],
    ['stabil lokal', '/', 'stable', '/', '/beta/'],
    ['Basis ohne Schrägstrich am Ende', '/book-manager', 'stable', '/book-manager/', '/book-manager/beta/'],
    ['Beta ohne Schrägstrich am Ende', '/book-manager/beta', 'beta', '/book-manager/', '/book-manager/beta/'],
  ] as const)('%s', (_, base, channel, stable, beta) => {
    expect(channelUrls(base, channel)).toEqual({ stable, beta });
  });

  it('nutzt ohne Angabe den Kanal dieses Builds', () => {
    expect(channelUrls('/book-manager/')).toEqual({ stable: '/book-manager/', beta: '/book-manager/beta/' });
  });
});

describe('Gewählter Kanal', () => {
  it('ist ohne Wahl die stabile Version', () => {
    expect(getChannelPreference()).toBe('stable');
  });

  it('merkt sich die Beta und vergisst sie beim Zurückwechseln', () => {
    setChannelPreference('beta');
    expect(localStorage.getItem(CHANNEL_PREFERENCE_KEY)).toBe('beta');
    expect(getChannelPreference()).toBe('beta');
    setChannelPreference('stable');
    expect(localStorage.getItem(CHANNEL_PREFERENCE_KEY)).toBeNull();
    expect(getChannelPreference()).toBe('stable');
  });

  it('wertet unbekannte Werte als stabile Version', () => {
    localStorage.setItem(CHANNEL_PREFERENCE_KEY, 'alpha');
    expect(getChannelPreference()).toBe('stable');
  });

  it('kommt ohne Speicher aus (z. B. privates Fenster)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    expect(getChannelPreference()).toBe('stable');
    expect(() => setChannelPreference('beta')).not.toThrow();
  });
});

describe('isChannelCached', () => {
  it('erkennt den Offline-Speicher der Beta', async () => {
    stubCaches([STABLE_CACHE, BETA_CACHE]);
    expect(await isChannelCached('/book-manager/beta/')).toBe(true);
  });

  it('verwechselt den Speicher der stabilen Version nicht mit dem der Beta', async () => {
    stubCaches([STABLE_CACHE]);
    expect(await isChannelCached('/book-manager/beta/')).toBe(false);
  });

  it('zählt nur Workbox-Vorspeicher, keine anderen Caches', async () => {
    stubCaches(['bilder-http://localhost:3000/book-manager/beta/']);
    expect(await isChannelCached('/book-manager/beta/')).toBe(false);
  });

  it.each([
    ['fehlt', 'fehlt'],
    ['einen Fehler meldet', 'fehler'],
  ] as const)('meldet «nein», wenn die Cache-API %s', async (_, state) => {
    stubCaches(state);
    expect(await isChannelCached('/book-manager/beta/')).toBe(false);
  });
});

describe('decideRedirect', () => {
  const input = (overrides: Partial<RedirectInput> = {}): RedirectInput => ({
    channel: 'stable',
    preference: 'beta',
    search: '',
    online: true,
    betaCached: false,
    ...overrides,
  });

  it('leitet zur gewählten Beta weiter, wenn man online ist', () => {
    expect(decideRedirect(input())).toEqual({ action: 'redirect' });
  });

  it('leitet offline nur weiter, wenn die Beta schon offline gespeichert ist', () => {
    expect(decideRedirect(input({ online: false, betaCached: true }))).toEqual({ action: 'redirect' });
    expect(decideRedirect(input({ online: false, betaCached: false }))).toEqual({ action: 'stay' });
  });

  it('bleibt, wenn die stabile Version gewählt ist', () => {
    expect(decideRedirect(input({ preference: 'stable' }))).toEqual({ action: 'stay' });
  });

  it('leitet in der Beta nie weiter (keine Schleife)', () => {
    expect(decideRedirect(input({ channel: 'beta' }))).toEqual({ action: 'stay' });
  });

  it('bleibt mit «?kanal=stabil» und vergisst die Wahl der Beta', () => {
    expect(decideRedirect(input({ search: '?kanal=stabil' }))).toEqual({ action: 'stay-and-forget' });
    expect(decideRedirect(input({ search: '?x=1&kanal=stabil' }))).toEqual({ action: 'stay-and-forget' });
  });

  it('ignoriert andere Werte für «kanal»', () => {
    expect(decideRedirect(input({ search: '?kanal=beta' }))).toEqual({ action: 'redirect' });
  });
});

describe('betaRedirectTarget', () => {
  it('liefert die Adresse der Beta, wenn sie gewählt ist', async () => {
    setChannelPreference('beta');
    expect(await betaRedirectTarget('/book-manager/')).toBe('/book-manager/beta/');
  });

  it('liefert nichts ohne Wahl der Beta', async () => {
    expect(await betaRedirectTarget('/book-manager/')).toBeNull();
  });

  it('liefert offline nichts, solange die Beta nicht gespeichert ist', async () => {
    setChannelPreference('beta');
    setOnline(false);
    expect(await betaRedirectTarget('/book-manager/')).toBeNull();
    stubCaches([BETA_CACHE]);
    expect(await betaRedirectTarget('/book-manager/')).toBe('/book-manager/beta/');
  });

  it('vergisst die Wahl mit «?kanal=stabil» (Notausgang)', async () => {
    setChannelPreference('beta');
    window.history.replaceState(null, '', 'http://localhost:3000/book-manager/?kanal=stabil');
    expect(await betaRedirectTarget('/book-manager/')).toBeNull();
    expect(getChannelPreference()).toBe('stable');
  });

  it('nutzt ohne Angabe die Basis dieses Builds', async () => {
    setChannelPreference('beta');
    expect(await betaRedirectTarget()).toBe('/beta/');
  });

  it('leitet in der Beta selbst nie weiter', async () => {
    setChannelPreference('beta');
    expect(await betaRedirectTarget('/book-manager/beta/', 'beta')).toBeNull();
  });
});
