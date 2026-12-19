import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createDetector, type Detector } from '../lib/barcode';
import { isbnFromBarcode } from '../domain/isbn';
import { TorchIcon } from './Icons';

type ScanError = 'unsupported' | 'denied' | 'no-camera' | 'failed' | 'no-detector';

const ERROR_TEXT: Record<ScanError, string> = {
  unsupported: 'Dieser Browser kann nicht auf die Kamera zugreifen. Die ISBN lässt sich unter «Bücher» eintippen.',
  denied: 'Der Zugriff auf die Kamera wurde verweigert. Erlaube ihn in den Browser-Einstellungen für diese Seite und versuche es erneut.',
  'no-camera': 'Es wurde keine Kamera gefunden.',
  failed: 'Die Kamera konnte nicht gestartet werden. Ist sie vielleicht in einer anderen App geöffnet?',
  'no-detector': 'Die Barcode-Erkennung konnte nicht geladen werden. Die ISBN lässt sich unter «Bücher» eintippen.',
};

/** Zeitabstand zwischen zwei Erkennungsversuchen in Millisekunden */
export const SCAN_INTERVAL_MS = 150;

function cameraError(error: unknown): ScanError {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-camera';
  return 'failed';
}

interface BarcodeScannerProps {
  open: boolean;
  /** Wird mit der erkannten ISBN-13 aufgerufen; der Scanner schliesst sich danach selbst nicht */
  onDetected: (isbn: string) => void;
  onClose: () => void;
}

/** Vollbild-Kamera, die nach einem ISBN-Barcode sucht */
export function BarcodeScanner({ open, onDetected, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [error, setError] = useState<ScanError | null>(null);
  const [scanning, setScanning] = useState(false);
  const [otherCode, setOtherCode] = useState<string | null>(null);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Aktuelle Rückruf-Funktionen, ohne die Kamera bei jedem Rendern neu zu starten
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    setError(null);
    setScanning(false);
    setOtherCode(null);
    setTorchAvailable(false);
    setTorchOn(false);

    const stop = () => {
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);

    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('unsupported');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch (e) {
        if (!cancelled) setError(cameraError(e));
        return;
      }
      if (cancelled) return stop();

      const video = videoRef.current!;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Autoplay-Fehler sind unkritisch: das Bild läuft trotzdem an
      }

      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      const capabilities = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorchAvailable(capabilities.torch === true);

      let detector: Detector;
      try {
        detector = await createDetector();
      } catch {
        if (!cancelled) setError('no-detector');
        return;
      }
      if (cancelled) return;
      setScanning(true);

      // Nächster Durchgang nur per Zeitgeber; das Schliessen stoppt ihn (siehe stop)
      const tick = async () => {
        try {
          const codes = await detector.detect(video);
          // Während der Prüfung geschlossen? Dann das Ergebnis verwerfen
          if (cancelled) return;
          for (const code of codes) {
            const isbn = isbnFromBarcode(code.rawValue);
            if (isbn) {
              navigator.vibrate?.(80);
              stop();
              onDetectedRef.current(isbn);
              return;
            }
            setOtherCode(code.rawValue);
          }
        } catch {
          // Einzelne Bilder können fehlschlagen (z. B. Video noch nicht bereit) – einfach weiter
        }
        if (!cancelled) timer = setTimeout(() => void tick(), SCAN_INTERVAL_MS);
      };
      void tick();
    })();

    return () => {
      cancelled = true;
      document.removeEventListener('keydown', onKeyDown);
      stop();
    };
  }, [open]);

  const toggleTorch = async () => {
    const next = !torchOn;
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Barcode scannen" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="font-semibold">ISBN-Barcode scannen</p>
        <button type="button" onClick={onClose} className="rounded-xl bg-white/15 px-4 py-2 font-semibold hover:bg-white/25">
          Schliessen
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
        {!error && (
          <div aria-hidden="true" className="absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-2xl border-4 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        )}
      </div>

      <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" aria-live="polite">
        {error ? (
          <p role="alert" className="rounded-xl bg-red-900/80 p-3 text-sm">
            {ERROR_TEXT[error]}
          </p>
        ) : (
          <p className="text-center text-sm">
            {scanning ? 'Barcode auf der Buchrückseite in den Rahmen halten.' : 'Kamera wird gestartet …'}
          </p>
        )}
        {otherCode && !error && (
          <p className="rounded-xl bg-amber-900/80 p-3 text-sm">
            Erkannt: {otherCode} – das ist keine ISBN (z. B. ein Preisetikett). Bitte den Barcode mit 978 oder 979 scannen.
          </p>
        )}
        {torchAvailable && !error && (
          // Eigene Farben statt buttonClass.secondary: Der Scanner ist immer dunkel, auch im hellen Modus
          <button
            type="button"
            onClick={toggleTorch}
            aria-label="Taschenlampe"
            aria-pressed={torchOn}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl font-semibold ${torchOn ? 'bg-accent text-stone-950' : 'bg-white/15 text-white'}`}
          >
            <TorchIcon />
            {torchOn ? 'Taschenlampe ist an' : 'Taschenlampe ist aus'}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
