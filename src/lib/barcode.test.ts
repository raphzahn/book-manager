import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ersatz-Bibliothek nachbilden, um die Einstellungen prüfen zu können
const prepareZXingModule = vi.fn();
const PonyfillDetector = vi.fn(function (this: { formats: string[] }, options: { formats: string[] }) {
  this.formats = options.formats;
});
vi.mock('barcode-detector/ponyfill', () => ({ BarcodeDetector: PonyfillDetector, prepareZXingModule }));
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/book-manager/assets/zxing_reader-test.wasm' }));

const { BARCODE_FORMATS, createDetector, locateZXingFile } = await import('./barcode');

/** Fenster mit (oder ohne) eingebauter Barcode-Erkennung */
function windowWith(native?: { formats?: string[]; fail?: boolean }) {
  if (!native) return {} as Window;
  const Native = vi.fn(function (this: { native: boolean; formats: string[] }, options: { formats: string[] }) {
    this.native = true;
    this.formats = options.formats;
  }) as unknown as { getSupportedFormats: () => Promise<string[]> };
  Native.getSupportedFormats = native.fail
    ? () => Promise.reject(new Error('nicht verfügbar'))
    : () => Promise.resolve(native.formats ?? []);
  return { BarcodeDetector: Native } as unknown as Window;
}

beforeEach(() => vi.clearAllMocks());

describe('createDetector', () => {
  it('nutzt die eingebaute Erkennung, wenn sie EAN-13 kann', async () => {
    const detector = (await createDetector(windowWith({ formats: ['qr_code', 'ean_13'] }))) as unknown as { native: boolean; formats: string[] };
    expect(detector.native).toBe(true);
    expect(detector.formats).toEqual(['ean_13']);
    expect(PonyfillDetector).not.toHaveBeenCalled();
  });

  it.each([
    ['ohne eingebaute Erkennung', undefined],
    ['wenn die eingebaute Erkennung kein EAN-13 kann', { formats: ['qr_code'] }],
    ['wenn die eingebaute Erkennung einen Fehler meldet', { fail: true }],
  ])('nutzt die Ersatz-Bibliothek %s', async (_, native) => {
    const detector = (await createDetector(windowWith(native))) as unknown as { formats: string[] };
    expect(PonyfillDetector).toHaveBeenCalledOnce();
    expect(detector.formats).toEqual(['ean_13']);
  });

  it('lädt die Erkennungsdatei der Ersatz-Bibliothek von der App selbst, nicht von einem fremden Server', async () => {
    await createDetector(windowWith());
    const { overrides } = prepareZXingModule.mock.calls[0]![0] as { overrides: { locateFile: (p: string, prefix: string) => string } };
    expect(overrides.locateFile('zxing_reader.wasm', 'https://fastly.jsdelivr.net/npm/zxing-wasm/')).toBe('/book-manager/assets/zxing_reader-test.wasm');
  });

  it('nutzt ohne Angabe das aktuelle Fenster', async () => {
    vi.stubGlobal('window', windowWith({ formats: ['ean_13'] }));
    const detector = (await createDetector()) as unknown as { native: boolean };
    expect(detector.native).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('locateZXingFile', () => {
  it('leitet nur die WASM-Datei um', () => {
    const locate = locateZXingFile('/app/zxing.wasm');
    expect(locate('zxing_reader.wasm', '/cdn/')).toBe('/app/zxing.wasm');
    expect(locate('andere.js', '/cdn/')).toBe('/cdn/andere.js');
  });

  it('sucht nur nach EAN-13 (Buch-Barcodes)', () => {
    expect(BARCODE_FORMATS).toEqual(['ean_13']);
  });
});
