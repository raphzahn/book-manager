// Barcode-Erkennung: bevorzugt die im Browser eingebaute BarcodeDetector-API (Chrome/Android),
// sonst die Ersatz-Bibliothek zxing-wasm. Deren Erkennungs-Code (WASM) wird mit der App ausgeliefert
// und offline vorgespeichert – standardmässig würde sie ihn von einem fremden Server (jsdelivr) laden.

export interface DetectedBarcode {
  rawValue: string;
  format: string;
}

export interface Detector {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface NativeDetectorClass {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
}

/** Bücher tragen EAN-13-Barcodes (ISBN-13) */
export const BARCODE_FORMATS = ['ean_13'];

/** Leitet die WASM-Datei auf die mitgelieferte Kopie um, alles andere bleibt unverändert */
export function locateZXingFile(wasmUrl: string) {
  return (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path);
}

async function nativeDetector(win: Window): Promise<Detector | null> {
  const Native = (win as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!Native) return null;
  try {
    const supported = await Native.getSupportedFormats();
    return supported.includes('ean_13') ? new Native({ formats: BARCODE_FORMATS }) : null;
  } catch {
    return null;
  }
}

/** Erstellt eine Barcode-Erkennung; die Ersatz-Bibliothek wird nur bei Bedarf nachgeladen */
export async function createDetector(win: Window = window): Promise<Detector> {
  const native = await nativeDetector(win);
  if (native) return native;

  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({ overrides: { locateFile: locateZXingFile(wasmUrl) } });
  return new BarcodeDetector({ formats: ['ean_13'] });
}
