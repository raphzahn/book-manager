// Kanäle: stabile Version und Beta-Version der App.
// Beide laufen unter derselben Adresse (Beta im Unterordner «beta/») und teilen sich deshalb
// localStorage und IndexedDB. Die Daten trennen eigene Datenbank-Namen und Speicher-Schlüssel.

export type Channel = 'stable' | 'beta';

/** Alles ausser «beta» gilt als stabile Version */
export function channelFrom(value: string): Channel {
  return value === 'beta' ? 'beta' : 'stable';
}

/** Kanal dieses Builds (beim Build über APP_CHANNEL gesetzt) */
export const CHANNEL: Channel = channelFrom(__APP_CHANNEL__);

export const STABLE_DB_NAME = 'book-manager';
export const BETA_DB_NAME = 'book-manager-beta';

export function dbNameFor(channel: Channel): string {
  return channel === 'beta' ? BETA_DB_NAME : STABLE_DB_NAME;
}

/** Speicher-Schlüssel pro Kanal, damit sich die beiden Versionen nicht gegenseitig beeinflussen */
export function storageKey(key: string, channel: Channel): string {
  return channel === 'beta' ? `beta:${key}` : key;
}

/** Adressen beider Kanäle, ausgehend von der Basis dieses Builds (z. B. «/book-manager/») */
export function channelUrls(base: string, channel: Channel = CHANNEL): { stable: string; beta: string } {
  const root = base.endsWith('/') ? base : `${base}/`;
  if (channel === 'beta') {
    return { stable: root.replace(/beta\/$/, ''), beta: root };
  }
  return { stable: root, beta: `${root}beta/` };
}

/** Gewählter Kanal: gemeinsam für beide Versionen gespeichert */
export const CHANNEL_PREFERENCE_KEY = 'channel';
/** Mit «?kanal=stabil» öffnet die stabile Version immer und vergisst die Wahl der Beta (Notausgang) */
export const STABLE_OVERRIDE_PARAM = 'kanal';

export function getChannelPreference(): Channel {
  try {
    return localStorage.getItem(CHANNEL_PREFERENCE_KEY) === 'beta' ? 'beta' : 'stable';
  } catch {
    return 'stable';
  }
}

export function setChannelPreference(channel: Channel): void {
  try {
    if (channel === 'beta') localStorage.setItem(CHANNEL_PREFERENCE_KEY, 'beta');
    else localStorage.removeItem(CHANNEL_PREFERENCE_KEY);
  } catch {
    // Ohne Speicher wird die Wahl nicht gemerkt; der Wechsel selbst klappt trotzdem
  }
}

/** Hat die Beta schon Dateien im Offline-Speicher? (Workbox legt pro Adresse einen Cache an) */
export async function isChannelCached(url: string): Promise<boolean> {
  try {
    const href = new URL(url, window.location.href).href;
    const names = await caches.keys();
    return names.some((name) => name.includes('precache') && name.endsWith(href));
  } catch {
    return false;
  }
}

export interface RedirectInput {
  channel: Channel;
  preference: Channel;
  /** Suchteil der aktuellen Adresse, z. B. «?kanal=stabil» */
  search: string;
  online: boolean;
  betaCached: boolean;
}

export type RedirectDecision = { action: 'stay' } | { action: 'stay-and-forget' } | { action: 'redirect' };

/**
 * Soll die stabile Version beim Start zur Beta weiterleiten?
 * Nur wenn die Beta gewählt ist und sie auch erreichbar ist (online oder schon offline gespeichert),
 * sonst bliebe man offline vor einer leeren Seite stehen.
 */
export function decideRedirect({ channel, preference, search, online, betaCached }: RedirectInput): RedirectDecision {
  if (channel !== 'stable') return { action: 'stay' };
  if (new URLSearchParams(search).get(STABLE_OVERRIDE_PARAM) === 'stabil') return { action: 'stay-and-forget' };
  if (preference !== 'beta') return { action: 'stay' };
  return online || betaCached ? { action: 'redirect' } : { action: 'stay' };
}

/** Beim Start der stabilen Version: Adresse der Beta, falls dorthin weitergeleitet werden soll */
export async function betaRedirectTarget(base: string = import.meta.env.BASE_URL, channel: Channel = CHANNEL): Promise<string | null> {
  if (channel !== 'stable') return null;
  const { beta } = channelUrls(base, 'stable');
  const preference = getChannelPreference();
  const decision = decideRedirect({
    channel,
    preference,
    search: window.location.search,
    online: navigator.onLine,
    betaCached: preference === 'beta' && (await isChannelCached(beta)),
  });
  if (decision.action === 'stay-and-forget') setChannelPreference('stable');
  return decision.action === 'redirect' ? beta : null;
}
