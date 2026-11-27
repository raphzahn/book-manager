// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { initInstallCapture, isRunningInstalled, promptInstall, resetInstallState, useInstall } from './install';
import { InstallHint, InstallSection } from '../components/InstallApp';

/** Simuliert das Installationsangebot des Browsers */
function offerInstall(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

function setStandalone(standalone: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: standalone }) as unknown as typeof window.matchMedia;
}

let stopCapture: () => void;

beforeEach(() => {
  resetInstallState();
  setStandalone(false);
  localStorage.clear();
  stopCapture = initInstallCapture();
});

afterEach(() => {
  stopCapture();
});

describe('Installationslogik', () => {
  it('kann ohne Angebot des Browsers nicht installieren', async () => {
    const { result } = renderHook(() => useInstall());
    expect(result.current).toEqual({ canInstall: false, installed: false });
    expect(await promptInstall()).toBe(false);
  });

  it('fängt das Angebot ab und unterdrückt die Browser-Leiste', () => {
    const { result } = renderHook(() => useInstall());
    const event = offerInstall();
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('installiert per Dialog und meldet danach «installiert»', async () => {
    const { result } = renderHook(() => useInstall());
    const event = offerInstall('accepted');
    let accepted = false;
    await act(async () => {
      accepted = await promptInstall();
    });
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(accepted).toBe(true);
    expect(result.current).toEqual({ canInstall: false, installed: true });
  });

  it('kann ein abgelehntes Angebot nicht erneut verwenden', async () => {
    const { result } = renderHook(() => useInstall());
    offerInstall('dismissed');
    let accepted = true;
    await act(async () => {
      accepted = await promptInstall();
    });
    expect(accepted).toBe(false);
    expect(result.current).toEqual({ canInstall: false, installed: false });
  });

  it('erkennt eine Installation über das Browsermenü («appinstalled»)', () => {
    const { result } = renderHook(() => useInstall());
    offerInstall();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(result.current).toEqual({ canInstall: false, installed: true });
  });

  it('erkennt, wenn die App bereits als App läuft', () => {
    setStandalone(true);
    expect(isRunningInstalled()).toBe(true);
    const { result } = renderHook(() => useInstall());
    expect(result.current.installed).toBe(true);
  });

  it('kommt ohne matchMedia aus', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(isRunningInstalled()).toBe(false);
  });

  it('hört nach dem Abmelden nicht mehr zu', () => {
    stopCapture();
    const { result } = renderHook(() => useInstall());
    offerInstall();
    expect(result.current.canInstall).toBe(false);
    stopCapture = initInstallCapture();
  });
});

describe('Hinweis auf der Startseite', () => {
  const renderHint = () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <InstallHint />
      </MemoryRouter>,
    );
    return user;
  };

  it('erscheint nur, wenn der Browser die Installation anbietet', () => {
    renderHint();
    expect(screen.queryByRole('complementary', { name: 'App installieren' })).not.toBeInTheDocument();
    offerInstall();
    expect(screen.getByRole('complementary', { name: 'App installieren' })).toHaveTextContent('Als App installieren');
  });

  it('öffnet beim Tippen den Installationsdialog und verschwindet danach', async () => {
    const user = renderHint();
    const event = offerInstall('accepted');
    await user.click(screen.getByRole('button', { name: 'Installieren' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('lässt sich dauerhaft ausblenden', async () => {
    const user = renderHint();
    offerInstall();
    await user.click(screen.getByRole('button', { name: 'Hinweis ausblenden' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(localStorage.getItem('install-hint-dismissed')).toBe('1');
  });

  it('erscheint nicht, wenn die App bereits als App läuft', () => {
    setStandalone(true);
    renderHint();
    offerInstall();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('bleibt ausgeblendet, wenn er früher weggeklickt wurde', () => {
    localStorage.setItem('install-hint-dismissed', '1');
    renderHint();
    offerInstall();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('funktioniert auch, wenn der Browser keinen lokalen Speicher erlaubt', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blockiert');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blockiert');
    });
    const user = renderHint();
    offerInstall();
    await user.click(screen.getByRole('button', { name: 'Hinweis ausblenden' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    getItem.mockRestore();
    setItem.mockRestore();
  });
});

describe('Bereich in den Einstellungen', () => {
  it('zeigt ohne Angebot des Browsers eine Anleitung', () => {
    render(<InstallSection />);
    expect(screen.getByText(/Dein Browser bietet keinen Installations-Knopf an/)).toBeInTheDocument();
    expect(screen.getByText(/«App installieren» bzw. «Zum Startbildschirm hinzufügen»/)).toBeInTheDocument();
    expect(screen.getByText(/Teilen-Symbol → «Zum Home-Bildschirm»/)).toBeInTheDocument();
  });

  it('zeigt mit Angebot den Knopf und installiert', async () => {
    const user = userEvent.setup();
    render(<InstallSection />);
    const event = offerInstall('accepted');
    await user.click(screen.getByRole('button', { name: 'App installieren' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.getByText('✓ Die App ist installiert.')).toBeInTheDocument();
  });

  it('meldet «installiert», wenn die App als App läuft', () => {
    setStandalone(true);
    render(<InstallSection />);
    expect(screen.getByText('✓ Die App ist installiert.')).toBeInTheDocument();
  });
});
