/** Paramètres du joueur, sauvegardés localement (si le navigateur le permet). */

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type DummyMode = 'static' | 'strafe' | 'duel';
export type CameraMode = 'fps' | 'tps';

export interface Settings {
  mouseSens: number;
  touchSens: number;
  invertY: boolean;
  fov: number;
  quality: Quality;
  volume: number;
  camera: CameraMode;
  dummyMode: DummyMode;
  touchScale: number;
  touchOpacity: number;
  leftHanded: boolean;
  leftFire: boolean;
  showFps: boolean;
  /** Accessibilité */
  crosshairColor: string;
  reduceMotion: boolean;
  /** Adresse du serveur multijoueur (wss://…). */
  serverUrl: string;
}

const KEY = 'project-strike.settings.v1';

export const isTouchDevice = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

/** Serveur par défaut : celui configuré à la construction, sinon le serveur local en développement. */
export function defaultServerUrl(): string {
  const built = (import.meta as any).env?.VITE_SERVER_URL as string | undefined;
  if (built) return built;
  if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'ws://localhost:8080';
  return '';
}

export function defaultSettings(): Settings {
  const touch = isTouchDevice();
  return {
    mouseSens: 2,
    touchSens: 1,
    invertY: false,
    fov: 90,
    quality: touch ? 'low' : 'medium',
    volume: 0.7,
    camera: 'fps',
    dummyMode: 'duel',
    touchScale: 1,
    touchOpacity: 0.75,
    leftHanded: false,
    leftFire: true,
    showFps: false,
    crosshairColor: '#7dfc6a',
    reduceMotion: false,
    serverUrl: defaultServerUrl(),
  };
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = { ...d, ...JSON.parse(raw) };
      if (!saved.serverUrl) saved.serverUrl = d.serverUrl;
      return saved;
    }
  } catch {
    /* stockage indisponible : on garde les valeurs par défaut */
  }
  return d;
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignoré */
  }
}

/** Radians par unité de mouvement souris (0,022° par point à sensibilité 1). */
export const mouseRadPerUnit = (s: Settings) => s.mouseSens * 0.000384;
/** Radians par pixel de glissé tactile. */
export const touchRadPerPx = (s: Settings) => s.touchSens * 0.0055;
