/**
 * Sons synthétisés en temps réel (Web Audio) : aucun fichier audio, donc aucun
 * asset protégé et un chargement instantané. Les vrais sons enregistrés
 * pourront remplacer ces fonctions en Phase 2 sans changer les appels.
 */

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  volume = 0.7;

  /** À appeler depuis un geste utilisateur (clic, toucher). */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        const comp = this.ctx.createDynamicsCompressor();
        this.master.connect(comp).connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 0.5;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private out(pan = 0, gain = 1): GainNode | null {
    if (!this.ctx || !this.master) return null;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p).connect(this.master);
    } else {
      g.connect(this.master);
    }
    return g;
  }

  private noise(dest: AudioNode, t: number, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.02);
  }

  private tone(dest: AudioNode, t: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  shot(weapon: string, category = 'rifle') {
    const d = this.out(0, 0.9);
    if (!d) return;
    const t = this.ctx!.currentTime;
    if (category === 'sniper' || category === 'special') {
      this.noise(d, t, 0.5, 900, 0.5, 1.2);
      this.tone(d, t, 0.25, 90, 30, 1.2, 'triangle');
      if (category === 'special') this.tone(d, t, 0.4, 2400, 300, 0.4, 'sawtooth');
    } else if (category === 'shotgun') {
      this.noise(d, t, 0.3, 700, 0.4, 1.2);
      this.tone(d, t, 0.15, 110, 40, 1.0, 'triangle');
    } else if (category === 'smg' || category === 'lmg') {
      this.noise(d, t, 0.1, category === 'smg' ? 2200 : 1300, 0.7, 0.9);
      this.tone(d, t, 0.06, 160, 60, 0.7, 'triangle');
    } else if (category === 'pistol' || weapon === 'p9') {
      this.noise(d, t, 0.09, 2600, 0.8, 0.9);
      this.tone(d, t, 0.06, 220, 70, 0.7, 'triangle');
    } else {
      this.noise(d, t, 0.14, 1700, 0.6, 1.0);
      this.noise(d, t, 0.32, 500, 0.4, 0.35, 'lowpass');
      this.tone(d, t, 0.09, 140, 45, 0.9, 'triangle');
    }
  }

  /** Tir ennemi, atténué et spatialisé gauche/droite. */
  enemyShot(pan: number, distance: number) {
    const gain = Math.max(0.12, 0.8 - distance / 70);
    const d = this.out(pan * 0.8, gain);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noise(d, t, 0.16, 1100, 0.7, 0.8);
    this.tone(d, t, 0.08, 110, 40, 0.5, 'triangle');
  }

  empty() {
    const d = this.out(0, 0.5);
    if (!d) return;
    this.tone(d, this.ctx!.currentTime, 0.04, 1500, 900, 0.5, 'square');
  }

  reload(duration: number) {
    const d = this.out(0, 0.45);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.noise(d, t + 0.15, 0.06, 3000, 2, 0.6);
    this.tone(d, t + duration * 0.55, 0.05, 900, 500, 0.4, 'square');
    this.noise(d, t + duration * 0.85, 0.07, 2400, 3, 0.8);
  }

  hit(head: boolean) {
    const d = this.out(0, 0.55);
    if (!d) return;
    const t = this.ctx!.currentTime;
    if (head) {
      this.tone(d, t, 0.25, 1900, 1850, 0.4);
      this.tone(d, t, 0.2, 2850, 2800, 0.25);
    } else {
      this.tone(d, t, 0.06, 900, 600, 0.35, 'triangle');
    }
  }

  kill() {
    const d = this.out(0, 0.5);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.tone(d, t, 0.18, 660, 660, 0.3, 'triangle');
    this.tone(d, t + 0.09, 0.28, 990, 990, 0.3, 'triangle');
  }

  hurt() {
    const d = this.out(0, 0.6);
    if (!d) return;
    const t = this.ctx!.currentTime;
    this.tone(d, t, 0.18, 160, 60, 0.8, 'sine');
    this.noise(d, t, 0.1, 400, 1, 0.4, 'lowpass');
  }

  step() {
    const d = this.out(0, 0.18);
    if (!d) return;
    this.noise(d, this.ctx!.currentTime, 0.07, 300 + Math.random() * 120, 1.2, 0.8, 'lowpass');
  }

  land() {
    const d = this.out(0, 0.3);
    if (!d) return;
    this.noise(d, this.ctx!.currentTime, 0.12, 220, 1, 1, 'lowpass');
  }

  private chargeOsc: OscillatorNode | null = null;

  /** Son de charge (montée) ou de mise en rotation, audible par les adversaires. */
  charge(duration: number, electric: boolean) {
    this.stopCharge();
    const d = this.out(0, 0.35);
    if (!d || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = electric ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(electric ? 120 : 60, t);
    o.frequency.exponentialRampToValueAtTime(electric ? 1400 : 420, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + duration);
    o.connect(g).connect(d);
    o.start(t);
    this.chargeOsc = o;
  }

  stopCharge() {
    try {
      this.chargeOsc?.stop();
    } catch {
      /* déjà arrêté */
    }
    this.chargeOsc = null;
  }

  ui() {
    const d = this.out(0, 0.25);
    if (!d) return;
    this.tone(d, this.ctx!.currentTime, 0.05, 1200, 1400, 0.3, 'triangle');
  }
}
