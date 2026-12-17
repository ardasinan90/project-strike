/**
 * Entrées unifiées : clavier/souris et tactile écrivent dans le même InputState.
 * Le jeu ne sait pas d'où vient une commande, ce qui garantit des règles
 * identiques sur PC et mobile.
 */
import { Settings, mouseRadPerUnit, touchRadPerPx } from './settings';

export interface InputState {
  moveX: number; // -1 gauche … +1 droite
  moveY: number; // -1 arrière … +1 avant
  lookYaw: number; // radians accumulés depuis la dernière image
  lookPitch: number;
  fire: boolean;
  ads: boolean;
  sprint: boolean;
  crouch: boolean;
  jump: boolean; // impulsion
  reload: boolean; // impulsion
  toggleCam: boolean; // impulsion
  switchTo: number | null; // impulsion (1, 2)
  cycleWeapon: boolean; // impulsion
  scoreboard: boolean;
  buy: boolean; // impulsion : rouvrir l'armurerie
}

export function createInput(): InputState {
  return {
    moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0,
    fire: false, ads: false, sprint: false, crouch: false,
    jump: false, reload: false, toggleCam: false, switchTo: null, cycleWeapon: false,
    scoreboard: false,
    buy: false,
  };
}

/** Remet à zéro les impulsions après leur lecture par le jeu. */
export function consumeImpulses(i: InputState) {
  i.lookYaw = 0;
  i.lookPitch = 0;
  i.jump = false;
  i.reload = false;
  i.toggleCam = false;
  i.switchTo = null;
  i.cycleWeapon = false;
  i.buy = false;
}

/** Clavier + souris avec verrouillage du pointeur. */
export class DesktopInput {
  private keys = new Set<string>();
  locked = false;
  /** Vrai si le navigateur refuse le verrouillage : on vise alors en déplaçant la souris librement. */
  freeLook = false;
  active = false;
  onPauseRequest: (() => void) | null = null;
  onUnlock: (() => void) | null = null;

  constructor(private canvas: HTMLElement, private state: InputState, private settings: () => Settings) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clear);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  /** Demande le verrouillage (doit être appelé depuis un clic). */
  async lock() {
    this.active = true;
    try {
      const r = (this.canvas as any).requestPointerLock?.({ unadjustedMovement: true });
      if (r && typeof r.then === 'function') await r;
      this.freeLook = false;
    } catch {
      try {
        const r2 = (this.canvas as any).requestPointerLock?.();
        if (r2 && typeof r2.then === 'function') await r2;
      } catch {
        this.freeLook = true;
      }
    }
    // Si rien ne s'est verrouillé peu après, on bascule en visée libre.
    setTimeout(() => {
      if (this.active && document.pointerLockElement !== this.canvas) this.freeLook = true;
    }, 400);
  }

  unlock() {
    this.active = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.clear();
  }

  private onLockChange = () => {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) this.freeLook = false;
    if (was && !this.locked && this.active) this.onUnlock?.();
  };

  private clear = () => {
    this.keys.clear();
    this.state.fire = false;
    this.state.ads = false;
    this.refreshMove();
  };

  private refreshMove() {
    const k = this.keys;
    const s = this.state;
    s.moveX = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    s.moveY = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    s.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    s.crouch = k.has('KeyC') || k.has('ControlLeft');
    s.scoreboard = k.has('Tab');
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.active) return;
    // Disposition AZERTY : ZQSD est lu via e.code (position physique), donc fonctionne tel quel.
    if (['Tab', 'Space', 'ControlLeft'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    const s = this.state;
    switch (e.code) {
      case 'Space': s.jump = true; break;
      case 'KeyR': s.reload = true; break;
      case 'KeyV': s.toggleCam = true; break;
      case 'Digit1': s.switchTo = 1; break;
      case 'Digit2': s.switchTo = 2; break;
      case 'KeyQ': s.cycleWeapon = true; break;
      case 'KeyB': s.buy = true; break;
      case 'Escape': case 'KeyP': if (this.freeLook) this.onPauseRequest?.(); break;
    }
    this.refreshMove();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    this.refreshMove();
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.active) return;
    if (e.button === 0) this.state.fire = true;
    if (e.button === 2) this.state.ads = true;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.state.fire = false;
    if (e.button === 2) this.state.ads = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.active || (!this.locked && !this.freeLook)) return;
    const st = this.settings();
    const k = mouseRadPerUnit(st);
    this.state.lookYaw += e.movementX * k;
    this.state.lookPitch += e.movementY * k * (st.invertY ? -1 : 1);
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.active) return;
    if (Math.abs(e.deltaY) > 0) this.state.cycleWeapon = true;
  };
}

/** Utilitaire partagé avec les commandes tactiles. */
export function applyTouchLook(state: InputState, settings: Settings, dx: number, dy: number) {
  const k = touchRadPerPx(settings);
  state.lookYaw += dx * k;
  state.lookPitch += dy * k * (settings.invertY ? -1 : 1);
}
