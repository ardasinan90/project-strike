/**
 * Textures procédurales (dessinées sur canvas au chargement).
 * Avantages : aucun fichier à télécharger, aucun asset tiers, poids nul.
 * Résolution réduite automatiquement en qualité basse.
 */
import * as THREE from 'three';
import type { Mat } from '../../shared/mapData';

type Draw = (g: CanvasRenderingContext2D, n: number) => void;

let seed = 1337;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function speckle(g: CanvasRenderingContext2D, n: number, count: number, alpha: number, light = false) {
  for (let i = 0; i < count; i++) {
    const v = light ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${rnd() * alpha})`;
    const s = rnd() * 2 + 0.5;
    g.fillRect(rnd() * n, rnd() * n, s, s);
  }
}

function stains(g: CanvasRenderingContext2D, n: number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const r = rnd() * n * 0.25 + n * 0.05;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(30,25,20,${alpha * rnd()})`);
    grd.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, n, n);
  }
}

const DRAW: Record<Mat, Draw> = {
  floor: (g, n) => {
    g.fillStyle = '#7d7a73';
    g.fillRect(0, 0, n, n);
    speckle(g, n, n * 30, 0.25);
    speckle(g, n, n * 10, 0.15, true);
    stains(g, n, 5, 0.25);
    g.strokeStyle = 'rgba(40,38,35,0.55)';
    g.lineWidth = Math.max(1, n / 200);
    g.strokeRect(0, 0, n, n);
    g.beginPath();
    g.moveTo(n / 2, 0);
    g.lineTo(n / 2, n);
    g.stroke();
  },
  concrete: (g, n) => {
    g.fillStyle = '#9a968c';
    g.fillRect(0, 0, n, n);
    speckle(g, n, n * 25, 0.2);
    stains(g, n, 4, 0.3);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (const y of [0.33, 0.66]) g.fillRect(0, y * n, n, Math.max(1, n / 128));
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (const x of [0.25, 0.75]) for (const y of [0.16, 0.5, 0.83]) g.fillRect(x * n - 2, y * n - 2, 4, 4);
  },
  building: (g, n) => {
    g.fillStyle = '#b9b3a6';
    g.fillRect(0, 0, n, n);
    speckle(g, n, n * 20, 0.18);
    // Panneaux verticaux
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 4; i++) g.fillRect((i * n) / 4, 0, Math.max(1, n / 160), n);
    // Bande de fenêtres
    g.fillStyle = '#2c3a44';
    for (let i = 0; i < 4; i++) g.fillRect((i * n) / 4 + n * 0.05, n * 0.18, n * 0.15, n * 0.16);
    g.fillStyle = 'rgba(160,210,255,0.25)';
    for (let i = 0; i < 4; i++) g.fillRect((i * n) / 4 + n * 0.05, n * 0.18, n * 0.15, n * 0.04);
    // Soubassement
    g.fillStyle = '#8f877a';
    g.fillRect(0, n * 0.82, n, n * 0.18);
    stains(g, n, 3, 0.25);
  },
  metal: (g, n) => {
    g.fillStyle = '#6d757b';
    g.fillRect(0, 0, n, n);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    const s = n / 16;
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        g.save();
        g.translate(x * s + s / 2, y * s + s / 2);
        g.rotate((x + y) % 2 ? 0.6 : -0.6);
        g.fillRect(-s * 0.3, -s * 0.08, s * 0.6, s * 0.16);
        g.restore();
      }
    speckle(g, n, n * 10, 0.2);
  },
  crate: (g, n) => {
    g.fillStyle = '#8a6a3f';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.1})`;
      g.fillRect(0, (i * n) / 6, n, n / 6 - 2);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, (i * n) / 6, n, 2);
    }
    g.strokeStyle = '#5b4325';
    g.lineWidth = n * 0.07;
    g.strokeRect(n * 0.035, n * 0.035, n * 0.93, n * 0.93);
    g.beginPath();
    g.moveTo(n * 0.07, n * 0.07);
    g.lineTo(n * 0.93, n * 0.93);
    g.stroke();
    speckle(g, n, n * 8, 0.2);
  },
  containerRed: (g, n) => corrugated(g, n, '#9b3426'),
  containerBlue: (g, n) => corrugated(g, n, '#2c5a8c'),
  containerYellow: (g, n) => corrugated(g, n, '#c69a1f'),
  hazard: (g, n) => {
    g.fillStyle = '#e8b80c';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#1b1b1b';
    for (let i = -n; i < n * 2; i += n / 4) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + n / 8, 0);
      g.lineTo(i + n / 8 - n, n);
      g.lineTo(i - n, n);
      g.fill();
    }
    speckle(g, n, n * 6, 0.3);
  },
  platform: (g, n) => {
    g.fillStyle = '#4c5458';
    g.fillRect(0, 0, n, n);
    g.strokeStyle = '#2a2f32';
    g.lineWidth = Math.max(1, n / 64);
    for (let i = 0; i <= 8; i++) {
      g.beginPath();
      g.moveTo((i * n) / 8, 0);
      g.lineTo((i * n) / 8, n);
      g.stroke();
      g.beginPath();
      g.moveTo(0, (i * n) / 8);
      g.lineTo(n, (i * n) / 8);
      g.stroke();
    }
    g.fillStyle = '#e8b80c';
    g.fillRect(0, 0, n, n * 0.05);
  },
};

function corrugated(g: CanvasRenderingContext2D, n: number, color: string) {
  g.fillStyle = color;
  g.fillRect(0, 0, n, n);
  const ribs = 12;
  for (let i = 0; i < ribs; i++) {
    const x = (i * n) / ribs;
    const grd = g.createLinearGradient(x, 0, x + n / ribs, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0.12)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = grd;
    g.fillRect(x, 0, n / ribs, n);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, n, n * 0.04);
  g.fillRect(0, n * 0.96, n, n * 0.04);
  stains(g, n, 4, 0.35);
  speckle(g, n, n * 10, 0.2);
}

/** Mètres couverts par une répétition de la texture. */
export const TEX_SCALE: Record<Mat, number> = {
  floor: 4, concrete: 3, building: 8, metal: 2, crate: 1.2,
  containerRed: 2.6, containerBlue: 2.6, containerYellow: 2.6, hazard: 1, platform: 2,
};

export function makeTexture(mat: Mat, size: number, renderer: THREE.WebGLRenderer): THREE.Texture {
  seed = 1000 + mat.length * 97 + mat.charCodeAt(0);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  DRAW[mat](c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}

/** Texture d'un marquage de site (lettre peinte). */
export function siteLetterTexture(letter: string, bg: boolean): THREE.Texture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  if (bg) {
    g.fillStyle = '#1d2226';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#e8b80c';
    g.fillRect(0, 0, n, 14);
    g.fillRect(0, n - 14, n, 14);
  }
  g.fillStyle = bg ? '#f2c318' : 'rgba(242,195,24,0.85)';
  g.font = '900 200px Rajdhani, Arial Black, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(letter, n / 2, n / 2 + 10);
  if (!bg) {
    g.strokeStyle = 'rgba(242,195,24,0.85)';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(n / 2, n / 2, n / 2 - 8, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#3f78b8');
  grd.addColorStop(0.55, '#9cc3e6');
  grd.addColorStop(1, '#e9e2d2');
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Petite texture ronde pour impacts et étincelles. */
export function blobTexture(inner: string, outer: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
