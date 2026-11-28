/* ============================================================
   ÁUDIO DO MOTOR — sintetizado em tempo real com WebAudio.
   O ronco é a frequência de ignição (rpm/60 · cilindros/2), com
   harmônicos, ruído de escapamento, chiado do turbo, chiado de pneu,
   batida de blow-off, estalo de troca e o "boom" da quebra.
   Nenhum arquivo de som é baixado.
   ============================================================ */

function noiseBuffer(ctx: AudioContext, seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    d[i] = last * 3.2 + w * 0.25;
  }
  return buf;
}

function impulse(ctx: AudioContext, dur: number, shape: (t: number) => number, dest: AudioNode) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = shape(i / n);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(dest);
  src.start();
  return src;
}

export class EngineAudio {
  ctx: AudioContext;
  master: GainNode;
  private oscA!: OscillatorNode;
  private oscB!: OscillatorNode;
  private oscC!: OscillatorNode;
  private engineGain!: GainNode;
  private filter!: BiquadFilterNode;
  private driver!: WaveShaperNode;
  private exhaustGain!: GainNode;
  private turboGain!: GainNode;
  private tireGain!: GainNode;
  private windGain!: GainNode;
  private started = false;
  enabled = true;

  constructor() {
    const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = 0.004;
    this.master.connect(comp).connect(this.ctx.destination);
  }

  start() {
    if (this.started) return;
    this.started = true;
    const ctx = this.ctx;

    // ---- núcleo do motor: 3 osciladores + saturação ----
    this.driver = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 3.1);
    }
    this.driver.curve = curve;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 1.4;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.3;
    this.driver.connect(this.filter).connect(this.engineGain).connect(this.master);

    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscC = ctx.createOscillator(); this.oscC.type = 'triangle';
    const gB = ctx.createGain(); gB.gain.value = 0.42;
    const gC = ctx.createGain(); gC.gain.value = 0.7;
    this.oscA.connect(this.driver);
    this.oscB.connect(gB).connect(this.driver);
    this.oscC.connect(gC).connect(this.driver);
    this.oscA.start(); this.oscB.start(); this.oscC.start();

    // ---- camadas de ruído ----
    const buf = noiseBuffer(ctx);
    const mk = (freq: number, type: BiquadFilterType, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return g;
    };
    this.exhaustGain = mk(220, 'lowpass', 0.9);
    this.turboGain = mk(2600, 'bandpass', 3.4);
    this.tireGain = mk(4200, 'highpass', 1.2);
    this.windGain = mk(680, 'bandpass', 0.7);
  }

  resume() { if (this.ctx.state === 'suspended') void this.ctx.resume(); }

  /** chamado a cada frame do jogo */
  update(p: {
    rpm: number; throttle: number; load?: number; speed?: number; slip?: number;
    boost?: number; cylinders?: number; on?: boolean; vol?: number;
  }) {
    if (!this.started || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const cyl = p.cylinders ?? 4;
    const f = Math.max(18, (p.rpm / 60) * (cyl / 2));
    const thr = p.throttle;
    const set = (a: AudioParam, v: number, tau = 0.05) => a.setTargetAtTime(v, t, tau);

    set(this.oscA.frequency, f, 0.03);
    set(this.oscB.frequency, f * 2, 0.03);
    set(this.oscC.frequency, f * 0.5, 0.04);
    set(this.filter.frequency, 380 + p.rpm * 0.42 + thr * 900, 0.05);
    set(this.engineGain.gain, (p.on === false ? 0 : 0.1 + thr * 0.34 + p.rpm / 42000), 0.06);
    set(this.exhaustGain.gain, 0.02 + thr * 0.1 + (p.boost ?? 0) * 0.05, 0.07);
    set(this.turboGain.gain, (p.boost ?? 0) * 0.055 + (p.slip ?? 0) * 0.004, 0.08);
    set(this.tireGain.gain, Math.min(0.16, (p.slip ?? 0) * 0.0032), 0.05);
    set(this.windGain.gain, Math.min(0.08, (p.speed ?? 0) * 0.0006), 0.1);
    set(this.master.gain, (p.vol ?? 1) * (this.enabled ? 0.85 : 0), 0.08);
  }

  blowOff(power = 1) {
    if (!this.started) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.2 * power;
    g.connect(this.master);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 2.2;
    f.connect(g);
    impulse(this.ctx, 0.34, x => Math.exp(-x * 9) * (1 - x) * Math.sin(x * 90), f);
  }

  shiftClack(power = 1) {
    if (!this.started) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.26 * power;
    g.connect(this.master);
    impulse(this.ctx, 0.1, x => Math.exp(-x * 42) * (Math.random() * 2 - 1), g);
  }

  knock() {
    if (!this.started) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.18;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 6;
    f.connect(g).connect(this.master);
    impulse(this.ctx, 0.09, x => Math.exp(-x * 50) * Math.sin(x * 900), f);
  }

  backfire(power = 1) {
    if (!this.started) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.5 * power;
    g.connect(this.master);
    impulse(this.ctx, 0.28, x => Math.exp(-x * 16) * (Math.random() * 2 - 1), g);
  }

  explode() {
    if (!this.started) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.85;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 420;
    f.connect(g).connect(this.master);
    impulse(this.ctx, 1.5, x => Math.exp(-x * 4.5) * (Math.random() * 2 - 1), f);
    impulse(this.ctx, 0.5, x => Math.exp(-x * 12) * Math.sin(x * 140), g);
  }

  setMuted(m: boolean) {
    this.enabled = !m;
    if (this.started) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }

  dispose() { try { void this.ctx.close(); } catch { /* ok */ } }
}

let single: EngineAudio | null = null;
export function engineAudio() {
  if (!single) {
    try { single = new EngineAudio(); } catch { single = null; }
  }
  return single;
}
