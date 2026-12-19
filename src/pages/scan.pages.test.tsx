// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook } from '../db/books';

// Kamera und Erkennung nachbilden: Der Scanner «sieht» den Barcode in scannedCode
let scannedCode = '9783492704793';
vi.mock('../lib/barcode', () => ({
  createDetector: vi.fn(async () => ({ detect: vi.fn(async () => [{ rawValue: scannedCode, format: 'ean_13' }]) })),
}));

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, '../lookup/fixtures', name), 'utf8');
const main = () => within(screen.getByRole('main'));

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

beforeEach(async () => {
  await resetDb();
  scannedCode = '9783492704793';
  setOnline(true);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const track = { stop: vi.fn(), getCapabilities: () => ({}), applyConstraints: vi.fn() };
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track], getVideoTracks: () => [track] })) },
    configurable: true,
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(String(url).includes('dnb.de') ? fixture('dnb-9783492704793.xml') : '{}')));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setOnline(true);
});

describe('Scannen auf dem Flohmarkt', () => {
  it('zeigt nach dem Scan sofort, dass das Buch vorhanden ist', async () => {
    await createBook({ title: 'Kinder des Nebels', authors: [], year: null, isbn: '9783492704793', publisher: '', format: '', owned: true, notes: '' });
    const { user } = renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Barcode scannen' }));
    expect(await main().findByText('✓ vorhanden')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Barcode scannen' })).not.toBeInTheDocument();
    expect(main().getByText('ISBN 9783492704793')).toBeInTheDocument();
  });

  it('bietet bei unbekanntem Buch das Erfassen an – mit automatischem Nachschlagen', async () => {
    const { user } = renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Barcode scannen' }));
    expect(await main().findByText('✗ Nicht in deiner Sammlung')).toBeInTheDocument();
    expect(main().getByText('Kein Buch mit der ISBN 9783492704793.')).toBeInTheDocument();
    await user.click(main().getByRole('link', { name: 'Als neues Buch erfassen' }));
    expect(await main().findByText('✓ Gefunden')).toBeInTheDocument();
    expect(main().getByLabelText(/Titel/)).toHaveValue('Kinder des Nebels');
  });

  it('lässt sich ohne Scan wieder schliessen', async () => {
    const { user } = renderApp('/');
    scannedCode = '4006381333931'; // kein Buch
    await user.click(screen.getByRole('button', { name: 'Barcode scannen' }));
    expect(await screen.findByText(/das ist keine ISBN/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Schliessen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(main().getByText(/Scanne den Barcode/)).toBeInTheDocument();
  });
});

describe('Scannen beim Erfassen', () => {
  it('übernimmt die ISBN und schlägt sie gleich nach', async () => {
    const { user } = renderApp('/buecher/neu');
    await user.click(main().getByRole('button', { name: 'ISBN scannen' }));
    expect(await main().findByText('✓ Gefunden')).toBeInTheDocument();
    expect(main().getByLabelText('ISBN')).toHaveValue('9783492704793');
    expect(main().getByLabelText(/Titel/)).toHaveValue('Kinder des Nebels');
  });

  it('übernimmt offline nur die ISBN, ohne nachzuschlagen', async () => {
    setOnline(false);
    const { user } = renderApp('/buecher/neu');
    await user.click(main().getByRole('button', { name: 'ISBN scannen' }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(main().getByLabelText('ISBN')).toHaveValue('9783492704793');
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Nachschlagen' })).not.toBeInTheDocument();
  });

  it('lässt den Scanner ohne Scan schliessen', async () => {
    scannedCode = '4006381333931';
    const { user } = renderApp('/buecher/neu');
    await user.click(main().getByRole('button', { name: 'ISBN scannen' }));
    await user.click(await screen.findByRole('button', { name: 'Schliessen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(main().getByLabelText('ISBN')).toHaveValue('');
  });
});
