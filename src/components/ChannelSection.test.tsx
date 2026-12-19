// @vitest-environment jsdom
// Stabile Version: Wechsel zur Beta. Die Beta selbst testet ChannelSection.beta.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BetaBadge, BetaWelcome, ChannelSection } from './ChannelSection';
import { CHANNEL_PREFERENCE_KEY } from '../lib/channel';
import { renderApp, resetDb } from '../test/render';

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
}

beforeEach(async () => {
  await resetDb();
  localStorage.clear();
  setOnline(true);
  vi.stubGlobal('caches', { keys: () => Promise.resolve([]) });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderSection() {
  const navigate = vi.fn();
  const user = userEvent.setup();
  render(<ChannelSection currentBooks={0} currentSeries={0} base="/book-manager/" navigate={navigate} />);
  return { navigate, user };
}

describe('Beta-Version in der stabilen Version', () => {
  it('erklärt die Beta und ihre eigenen Daten', () => {
    renderSection();
    expect(screen.getByText(/neue Funktionen, bevor sie hier erscheinen/)).toBeInTheDocument();
    expect(screen.getByText(/Die Beta hat eigene Daten/)).toBeInTheDocument();
  });

  it('wechselt zur Beta und merkt sich die Wahl', async () => {
    const { navigate, user } = renderSection();
    await user.click(screen.getByRole('button', { name: 'Zur Beta-Version wechseln' }));
    expect(navigate).toHaveBeenCalledWith('/book-manager/beta/');
    expect(localStorage.getItem(CHANNEL_PREFERENCE_KEY)).toBe('beta');
  });

  it('sperrt den Wechsel offline, solange die Beta noch nie geladen wurde', async () => {
    setOnline(false);
    const { navigate, user } = renderSection();
    expect(screen.getByText('Für den ersten Wechsel zur Beta braucht es eine Internetverbindung.')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Zur Beta-Version wechseln' });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHANNEL_PREFERENCE_KEY)).toBeNull();
  });

  it('erlaubt den Wechsel offline, wenn die Beta schon offline gespeichert ist', async () => {
    setOnline(false);
    vi.stubGlobal('caches', { keys: () => Promise.resolve([`workbox-precache-v2-${new URL('/book-manager/beta/', location.href).href}`]) });
    renderSection();
    const button = screen.getByRole('button', { name: 'Zur Beta-Version wechseln' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByText(/braucht es eine Internetverbindung/)).not.toBeInTheDocument();
  });

  it('zeigt keine Steuerung der Beta', () => {
    renderSection();
    expect(screen.queryByRole('button', { name: 'Zurück zur stabilen Version' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sammlung erneut übernehmen/ })).not.toBeInTheDocument();
  });
});

describe('Beta-Elemente in der stabilen Version', () => {
  it('zeigt kein BETA-Schild', () => {
    const { container } = render(<BetaBadge />);
    expect(container).toBeEmptyDOMElement();
  });

  it('bietet keine Übernahme an', async () => {
    render(<BetaWelcome />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('Einstellungen der stabilen Version', () => {
  it('zeigt den Bereich «Beta-Version» und die Version ohne Zusatz', async () => {
    renderApp('/einstellungen');
    const card = (await screen.findByRole('heading', { name: 'Beta-Version' })).closest('section')!;
    expect(await within(card).findByRole('button', { name: 'Zur Beta-Version wechseln' })).toBeInTheDocument();
    expect(screen.getByText(__APP_VERSION__)).toBeInTheDocument();
    expect(screen.queryByText(/\(Beta\)/)).not.toBeInTheDocument();
  });

  it('zeigt kein BETA-Schild über den Seiten', () => {
    renderApp('/');
    expect(screen.queryByText('BETA')).not.toBeInTheDocument();
  });
});
