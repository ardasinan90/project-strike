/**
 * Commandes tactiles : joystick de déplacement dynamique, zone de visée,
 * boutons configurables (taille, opacité, mode gaucher, second bouton de tir).
 * Le bouton de tir sert aussi à viser : on peut faire glisser le doigt dessus.
 */
import { InputState, applyTouchLook } from './input';
import { Settings } from './settings';

interface Btn {
  id: string;
  label: string;
  icon: string;
  cls: string;
}

// Icônes SVG simples et originales.
const I = {
  fire: '<svg viewBox="0 0 24 24"><path d="M4 12h9l3-3h4v6h-4l-3-3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="16" r="2" fill="currentColor"/></svg>',
  ads: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><path d="M12 4l7 8h-4v8H9v-8H5z" fill="currentColor"/></svg>',
  crouch: '<svg viewBox="0 0 24 24"><path d="M12 20l7-8h-4V4H9v8H5z" fill="currentColor"/></svg>',
  reload: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2-5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M19 3v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="3.5" fill="currentColor"/><path d="M5 21c1-4 4-6 7-6s6 2 7 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  sprint: '<svg viewBox="0 0 24 24"><path d="M13 3l-6 10h5l-1 8 6-10h-5z" fill="currentColor"/></svg>',
  buy: '<svg viewBox="0 0 24 24"><path d="M3 4h3l2 11h11l2-8H7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="10" cy="19" r="1.6" fill="currentColor"/><circle cx="17" cy="19" r="1.6" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/></svg>',
};

const BUTTONS: Btn[] = [
  { id: 'fire', label: 'Tir', icon: I.fire, cls: 'tb-fire' },
  { id: 'fireL', label: 'Tir', icon: I.fire, cls: 'tb-fireL' },
  { id: 'ads', label: 'Viser', icon: I.ads, cls: 'tb-ads' },
  { id: 'jump', label: 'Saut', icon: I.jump, cls: 'tb-jump' },
  { id: 'crouch', label: 'Accroupi', icon: I.crouch, cls: 'tb-crouch' },
  { id: 'reload', label: 'Recharger', icon: I.reload, cls: 'tb-reload' },
  { id: 'swap', label: 'Arme', icon: I.swap, cls: 'tb-swap' },
  { id: 'cam', label: 'Caméra', icon: I.cam, cls: 'tb-cam' },
  { id: 'sprint', label: 'Sprint', icon: I.sprint, cls: 'tb-sprint' },
  { id: 'pause', label: 'Pause', icon: I.pause, cls: 'tb-pause' },
  { id: 'buy', label: 'Armurerie', icon: I.buy, cls: 'tb-buy' },
];

export class TouchControls {
  root: HTMLDivElement;
  private stick: HTMLDivElement;
  private knob: HTMLDivElement;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private looks = new Map<number, { x: number; y: number }>();
  private fireIds = new Set<number>();
  private adsToggled = false;
  private crouchToggled = false;
  private sprintLocked = false;
  onPause: (() => void) | null = null;
  enabled = false;

  constructor(parent: HTMLElement, private state: InputState, private settings: () => Settings) {
    this.root = document.createElement('div');
    this.root.id = 'touch';
    this.root.innerHTML =
      '<div class="t-look"></div><div class="t-stick"><div class="t-knob"></div></div>' +
      BUTTONS.map((b) => `<button class="tb ${b.cls}" data-b="${b.id}" aria-label="${b.label}">${b.icon}</button>`).join('');
    parent.appendChild(this.root);
    this.stick = this.root.querySelector('.t-stick') as HTMLDivElement;
    this.knob = this.root.querySelector('.t-knob') as HTMLDivElement;

    this.root.addEventListener('pointerdown', this.down, { passive: false });
    window.addEventListener('pointermove', this.move, { passive: false });
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    this.applySettings();
  }

  applySettings() {
    const s = this.settings();
    this.root.style.setProperty('--tscale', String(s.touchScale));
    this.root.style.setProperty('--topacity', String(s.touchOpacity));
    this.root.classList.toggle('lefty', s.leftHanded);
    this.root.classList.toggle('nofireL', !s.leftFire);
  }

  show(on: boolean) {
    this.enabled = on;
    this.root.style.display = on ? 'block' : 'none';
    if (!on) this.reset();
  }

  reset() {
    this.stickId = null;
    this.looks.clear();
    this.fireIds.clear();
    this.adsToggled = false;
    this.crouchToggled = false;
    this.sprintLocked = false;
    Object.assign(this.state, { moveX: 0, moveY: 0, fire: false, ads: false, crouch: false, sprint: false });
    this.stick.classList.remove('on');
    this.root.querySelectorAll('.tb.on').forEach((b) => b.classList.remove('on'));
  }

  private btn(id: string) {
    return this.root.querySelector(`[data-b="${id}"]`) as HTMLElement;
  }

  private down = (e: PointerEvent) => {
    if (!this.enabled) return;
    e.preventDefault();
    const target = (e.target as HTMLElement).closest('.tb') as HTMLElement | null;
    const s = this.settings();
    const leftSide = s.leftHanded ? e.clientX > window.innerWidth / 2 : e.clientX < window.innerWidth / 2;

    if (target) {
      const id = target.dataset.b!;
      switch (id) {
        case 'fire':
        case 'fireL':
          this.fireIds.add(e.pointerId);
          this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
          this.state.fire = true;
          this.sprintLocked = false;
          this.state.sprint = false;
          this.btn('sprint').classList.remove('on');
          target.classList.add('on');
          break;
        case 'ads':
          this.adsToggled = !this.adsToggled;
          this.state.ads = this.adsToggled;
          target.classList.toggle('on', this.adsToggled);
          break;
        case 'crouch':
          this.crouchToggled = !this.crouchToggled;
          this.state.crouch = this.crouchToggled;
          target.classList.toggle('on', this.crouchToggled);
          break;
        case 'sprint':
          this.sprintLocked = !this.sprintLocked;
          this.state.sprint = this.sprintLocked;
          target.classList.toggle('on', this.sprintLocked);
          break;
        case 'jump': this.state.jump = true; break;
        case 'reload': this.state.reload = true; break;
        case 'swap': this.state.cycleWeapon = true; break;
        case 'cam': this.state.toggleCam = true; break;
        case 'pause': this.onPause?.(); break;
        case 'buy': this.state.buy = true; break;
      }
      return;
    }

    if (leftSide && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      // En disposition gaucher, le calque est retourné horizontalement.
      this.stick.style.left = `${s.leftHanded ? window.innerWidth - e.clientX : e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      this.stick.classList.add('on');
      this.knob.style.transform = 'translate(-50%,-50%)';
    } else {
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  };

  private move = (e: PointerEvent) => {
    if (!this.enabled) return;
    if (e.pointerId === this.stickId) {
      e.preventDefault();
      const s = this.settings();
      const R = 60 * s.touchScale;
      let dx = e.clientX - this.stickOrigin.x;
      let dy = e.clientY - this.stickOrigin.y;
      const d = Math.hypot(dx, dy);
      const over = d / R;
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      const vx = s.leftHanded ? -dx : dx;
      this.knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${dy}px))`;
      const dead = 0.12;
      const mag = Math.min(1, d / R);
      const k = mag < dead ? 0 : (mag - dead) / (1 - dead) / (mag || 1);
      this.state.moveX = (dx / R) * k;
      this.state.moveY = (-dy / R) * k;
      // Pousser le joystick tout en haut et au-delà = sprint (comme sur les FPS mobiles).
      this.state.sprint = this.sprintLocked || (over > 1.25 && -dy > Math.abs(dx));
      this.btn('sprint').classList.toggle('on', this.state.sprint);
      return;
    }
    const last = this.looks.get(e.pointerId);
    if (last) {
      e.preventDefault();
      applyTouchLook(this.state, this.settings(), e.clientX - last.x, e.clientY - last.y);
      last.x = e.clientX;
      last.y = e.clientY;
    }
  };

  private up = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.state.moveX = 0;
      this.state.moveY = 0;
      this.state.sprint = this.sprintLocked;
      this.stick.classList.remove('on');
    }
    this.looks.delete(e.pointerId);
    if (this.fireIds.delete(e.pointerId) && this.fireIds.size === 0) {
      this.state.fire = false;
      this.btn('fire').classList.remove('on');
      this.btn('fireL').classList.remove('on');
    }
  };
}
