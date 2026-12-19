// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BarcodeScanner } from './BarcodeScanner';
import type { DetectedBarcode } from '../lib/barcode';

// Erkennung nachbilden: liefert nacheinander die Ergebnisse aus «frames»
let frames: (DetectedBarcode[] | Error)[] = [];
let detectorFails = false;
/** Wenn gesetzt, wartet das Laden der Erkennung bzw. das Prüfen eines Bildes auf dieses Signal */
let detectorGate: Promise<void> | null = null;
let detectGate: Promise<void> | null = null;
vi.mock('../lib/barcode', () => ({
  createDetector: vi.fn(async () => {
    if (detectorGate) await detectorGate;
    if (detectorFails) throw new Error('nicht ladbar');
    return {
      detect: vi.fn(async () => {
        if (detectGate) await detectGate;
        const next = frames.length > 1 ? frames.shift()! : (frames[0] ?? []);
        if (next instanceof Error) throw next;
        return next;
      }),
    };
  }),
}));

/** Ein Signal, das ein Test gezielt freigeben kann */
function gate() {
  let open!: () => void;
  const promise = new Promise<void>((r) => (open = r));
  return { promise, open };
}

const ean = (rawValue: string): DetectedBarcode[] => [{ rawValue, format: 'ean_13' }];

/** Kamera nachbilden */
function fakeCamera(options: { torch?: boolean; error?: string; applyFails?: boolean } = {}) {
  const stopTrack = vi.fn();
  const applyConstraints = vi.fn(async () => {
    if (options.applyFails) throw new Error('kein Licht');
  });
  const track = { stop: stopTrack, getCapabilities: () => (options.torch ? { torch: true } : {}), applyConstraints };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn(async () => {
    if (options.error) throw new DOMException('Fehler', options.error);
    return stream;
  });
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  return { getUserMedia, stopTrack, applyConstraints };
}

function renderScanner() {
  const onDetected = vi.fn();
  const onClose = vi.fn();
  const user = userEvent.setup();
  const result = render(<BarcodeScanner open onDetected={onDetected} onClose={onClose} />);
  return { onDetected, onClose, user, ...result };
}

beforeEach(() => {
  frames = [];
  detectorFails = false;
  detectorGate = null;
  detectGate = null;
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BarcodeScanner', () => {
  it('ist geschlossen unsichtbar und startet keine Kamera', () => {
    const { getUserMedia } = fakeCamera();
    render(<BarcodeScanner open={false} onDetected={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('startet die Rückkamera und meldet eine erkannte ISBN', async () => {
    const { getUserMedia, stopTrack } = fakeCamera();
    frames = [[], ean('9783492704793')];
    const { onDetected } = renderScanner();
    expect(screen.getByRole('dialog', { name: 'Barcode scannen' })).toHaveTextContent('Kamera wird gestartet …');
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith('9783492704793'));
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    expect(navigator.vibrate).toHaveBeenCalledWith(80);
    expect(stopTrack).toHaveBeenCalled(); // Kamera wird nach dem Treffer ausgeschaltet
  });

  it('fordert zum Scannen auf, sobald die Erkennung läuft', async () => {
    fakeCamera();
    renderScanner();
    expect(await screen.findByText('Barcode auf der Buchrückseite in den Rahmen halten.')).toBeInTheDocument();
  });

  it('weist auf Barcodes hin, die keine ISBN sind, und scannt weiter', async () => {
    fakeCamera();
    frames = [ean('4006381333931'), ean('4006381333931'), ean('9783453316911')];
    const { onDetected } = renderScanner();
    expect(await screen.findByText(/Erkannt: 4006381333931 – das ist keine ISBN/)).toBeInTheDocument();
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith('9783453316911'));
  });

  it('scannt nach einem fehlgeschlagenen Bild weiter', async () => {
    fakeCamera();
    frames = [new Error('Video noch nicht bereit'), ean('9783608939774')];
    const { onDetected } = renderScanner();
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith('9783608939774'));
  });

  it('kommt ohne Vibration aus', async () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    fakeCamera();
    frames = [ean('9783492704793')];
    const { onDetected } = renderScanner();
    await waitFor(() => expect(onDetected).toHaveBeenCalled());
  });

  it.each([
    ['NotAllowedError', /Zugriff auf die Kamera wurde verweigert/],
    ['SecurityError', /Zugriff auf die Kamera wurde verweigert/],
    ['NotFoundError', /keine Kamera gefunden/],
    ['OverconstrainedError', /keine Kamera gefunden/],
    ['NotReadableError', /Kamera konnte nicht gestartet werden/],
  ])('meldet verständlich: %s', async (error, message) => {
    fakeCamera({ error });
    renderScanner();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('meldet einen unbekannten Kamerafehler', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn().mockRejectedValue('seltsam') },
      configurable: true,
    });
    renderScanner();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Kamera konnte nicht gestartet werden/);
  });

  it('meldet Browser ohne Kamerazugriff', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    renderScanner();
    expect(await screen.findByRole('alert')).toHaveTextContent(/kann nicht auf die Kamera zugreifen/);
  });

  it('meldet, wenn die Erkennung nicht geladen werden kann', async () => {
    fakeCamera();
    detectorFails = true;
    renderScanner();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Barcode-Erkennung konnte nicht geladen werden/);
  });

  it('läuft weiter, wenn das Video nicht automatisch startet', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('Autoplay blockiert'));
    fakeCamera();
    frames = [ean('9783492704793')];
    const { onDetected } = renderScanner();
    await waitFor(() => expect(onDetected).toHaveBeenCalled());
  });

  it('schliesst über den Knopf und mit Esc', async () => {
    fakeCamera();
    const { onClose, user } = renderScanner();
    await user.click(screen.getByRole('button', { name: 'Schliessen' }));
    expect(onClose).toHaveBeenCalledOnce();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.keyboard('a');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('schaltet die Kamera beim Schliessen aus', async () => {
    const { stopTrack } = fakeCamera();
    const { rerender } = renderScanner();
    await screen.findByText(/in den Rahmen halten/);
    rerender(<BarcodeScanner open={false} onDetected={vi.fn()} onClose={vi.fn()} />);
    expect(stopTrack).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('schaltet eine Kamera aus, die erst nach dem Schliessen bereit wird', async () => {
    let resolveStream!: (s: unknown) => void;
    const stopTrack = vi.fn();
    const track = { stop: stopTrack, getCapabilities: () => ({}), applyConstraints: vi.fn() };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => new Promise((r) => (resolveStream = r)) },
      configurable: true,
    });
    const { unmount } = renderScanner();
    unmount();
    await act(async () => resolveStream({ getTracks: () => [track], getVideoTracks: () => [track] }));
    expect(stopTrack).toHaveBeenCalled();
  });

  it('kommt mit einer Kamera ohne Video-Spur und ohne Fähigkeiten-Abfrage zurecht', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [], getVideoTracks: () => [] })) },
      configurable: true,
    });
    frames = [ean('9783492704793')];
    const { onDetected } = renderScanner();
    await waitFor(() => expect(onDetected).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Taschenlampe' })).not.toBeInTheDocument();
  });

  it('meldet keinen Fehler mehr, wenn die Kamera erst nach dem Schliessen ablehnt', async () => {
    let reject!: (e: unknown) => void;
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => new Promise((_, r) => (reject = r)) },
      configurable: true,
    });
    const { rerender } = renderScanner();
    rerender(<BarcodeScanner open={false} onDetected={vi.fn()} onClose={vi.fn()} />);
    await act(async () => reject(new DOMException('Fehler', 'NotAllowedError')));
    rerender(<BarcodeScanner open onDetected={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['erfolgreich', false],
    ['mit Fehler', true],
  ])('beginnt nicht zu scannen, wenn das Laden der Erkennung (%s) erst nach dem Schliessen endet', async (_, fails) => {
    fakeCamera();
    const loading = gate();
    detectorGate = loading.promise;
    detectorFails = fails;
    frames = [ean('9783492704793')];
    const { onDetected, unmount } = renderScanner();
    await screen.findByText('Kamera wird gestartet …');
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    unmount();
    await act(async () => loading.open());
    await act(async () => new Promise((r) => setTimeout(r, 200)));
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('scannt nicht weiter, wenn während der Prüfung eines Bildes geschlossen wird', async () => {
    const { stopTrack } = fakeCamera();
    const checking = gate();
    detectGate = checking.promise;
    frames = [[]];
    const { onDetected, unmount } = renderScanner();
    await screen.findByText(/in den Rahmen halten/);
    unmount();
    expect(stopTrack).toHaveBeenCalled();
    frames = [ean('9783492704793')];
    detectGate = null;
    await act(async () => checking.open());
    await act(async () => new Promise((r) => setTimeout(r, 400)));
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('plant keinen weiteren Durchgang, wenn während einer fehlschlagenden Prüfung geschlossen wird', async () => {
    fakeCamera();
    const checking = gate();
    detectGate = checking.promise;
    frames = [new Error('Bild unlesbar')];
    const detect = vi.mocked((await import('../lib/barcode')).createDetector);
    const { onDetected, unmount } = renderScanner();
    await screen.findByText(/in den Rahmen halten/);
    const detector = await detect.mock.results.at(-1)!.value;
    unmount();
    await act(async () => checking.open());
    const callsAfterClose = vi.mocked(detector.detect).mock.calls.length;
    await act(async () => new Promise((r) => setTimeout(r, 400)));
    expect(vi.mocked(detector.detect).mock.calls.length).toBe(callsAfterClose);
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('schaltet das Licht ein und aus, wenn das Handy es anbietet', async () => {
    const { applyConstraints } = fakeCamera({ torch: true });
    const { user } = renderScanner();
    const button = await screen.findByRole('button', { name: 'Taschenlampe' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('Taschenlampe ist aus');
    await user.click(button);
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: true }] });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('Taschenlampe ist an');
    await user.click(button);
    expect(applyConstraints).toHaveBeenLastCalledWith({ advanced: [{ torch: false }] });
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('zeigt die Taschenlampe mit Icon und im dunklen Modus lesbar, eingeschaltet farbig hervorgehoben', async () => {
    fakeCamera({ torch: true });
    const { user } = renderScanner();
    const button = await screen.findByRole('button', { name: 'Taschenlampe' });
    expect(button.querySelector('svg')).toBeInTheDocument();
    // Früher: dunkle Schrift auf dunklem Grund (dark:bg-stone-900 mit text-stone-900)
    expect(button).toHaveClass('text-white', 'bg-white/15');
    expect(button.className).not.toContain('dark:');
    await user.click(button);
    expect(button).toHaveClass('bg-accent', 'text-stone-950');
    expect(button).not.toHaveClass('text-white');
  });

  it('blendet den Licht-Knopf aus, wenn das Einschalten scheitert', async () => {
    fakeCamera({ torch: true, applyFails: true });
    const { user } = renderScanner();
    await user.click(await screen.findByRole('button', { name: 'Taschenlampe' }));
    expect(screen.queryByRole('button', { name: 'Taschenlampe' })).not.toBeInTheDocument();
  });

  it('zeigt keinen Licht-Knopf ohne Lampe', async () => {
    fakeCamera();
    renderScanner();
    await screen.findByText(/in den Rahmen halten/);
    expect(screen.queryByRole('button', { name: 'Taschenlampe' })).not.toBeInTheDocument();
  });
});
