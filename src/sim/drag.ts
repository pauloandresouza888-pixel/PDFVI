import type { Ambient, DynoResult, EngineSpec, RaceResult, SplitRow, Tune } from './types';
import { boostTargetAt, cylinderTorque, airDensity, powerFromTorque, runDyno } from './engine';

/* ============================================================
   SOLVER DE ARRANCADA (1D longitudinal, dt fixo)
   - força na roda limitada pelo círculo de tração (Pacejka em slip ratio)
   - transferência de peso: carro de tração dianteira PERDE carga no
     eixo motriz ao acelerar (por isso FWD patina tanto em arrancada)
   - turbo: estado de boost integra com inércia do rotor → spool real
   - transbrake: prende o carro, turbo enche, solta e vai tudo pra roda
   - pneu: temperatura define μ, desgaste e queima reduzem
   - detonação sustentada acumula dano → quebra no meio da pista
   ============================================================ */

export const FT = 0.3048;
export const G = 9.80665;
export const RHO_STD = 1.225;
export const QTR_M = 1320 * FT;

export const SPLIT_FEET = [60, 330, 660, 1000, 1320];

export type Phase = 'idle' | 'staging' | 'tree' | 'launch' | 'running' | 'braking' | 'done' | 'foul' | 'broken';

export interface RaceInput {
  throttle: number;       // 0..1
  brake: number;          // 0..1
  clutch: number;         // 0..1 (1 = engatado)
  transBrake: boolean;
  nitrous: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  staged: boolean;        // quebrou o feixe de fundo (deep stage)
}

export interface Frame {
  phase: Phase;
  t: number;              // tempo de ET (desde a quebra do feixe)
  totalT: number;
  meters: number;
  feet: number;
  kmh: number;
  mph: number;
  rpm: number;
  gear: number;
  boostBar: number;
  slipPct: number;
  gForce: number;
  tireTemp: number;
  treadPct: number;
  wheelieDeg: number;
  shiftProgress: number;
  reaction: number;
  rt: number;
  treeBulbs: number[];    // 0 apagada 1 amarela 2 verde 3 vermelha
  opponentMeters: number;
  opponentT: number;
  hp: number;
  tq: number;
  knock: number;
  damage: number;
  clutchSlip: number;
  /** calor na embreagem (patinar demais queima o kit) */
  clutchHeat: number;
  /** 0..1 quanto da embreagem está transmitindo agora */
  engaging: number;
  /** pneu saturado, roda girando solta */
  spinning: boolean;
  /** fim da faixa de força deste motor (referência de troca) */
  bandTop: number;
  splits: SplitRow[];
  etaFinish: number;
  trapspeed: number;
  nitrousPct: number;
  lambda: number;
  egt: number;
  fuelLimit: boolean;
}

/**
 * Força longitudinal adimensional (0..1 de μ).
 * Modelo de pincel: F = μ·N·(2k/(1+k²)), k = B·slip.
 * Pico exatamente em k=1 (slip = 1/B) e depois cai suavemente — ao contrário do
 * "magic formula" clássico, que com E>0 inverte o sinal em patinagem alta e travava
 * a largada (bug que este arquivo tinha antes).
 */
function pacejkaLong(slip: number, mu: number, B: number) {
  const k = Math.abs(Math.max(-3, Math.min(3, slip))) * B;
  let shape = (2 * k) / (1 + k * k);
  if (k < 1e-4) shape = 0;
  return mu * Math.min(1, shape);
}

export class DragSim {
  spec: EngineSpec;
  tune: Tune;
  ambient: Ambient;

  // estado
  v = 0;              // m/s
  omega = 0;          // rad/s roda motriz
  s = 0;              // m
  rpm = 0;
  boost = 0;
  gear = 0;
  tireTemp = 22;
  tread = 100;
  damage = 0;
  spinS = 0;
  wheelieS = 0;
  wheelieDeg = 0;
  shiftTimer = 0;
  shiftFlash = 0;
  clutchHeat = 0;
  nitrousLeft = 100;
  nitrousActive = 0;
  bestRpm = 0;
  shifts = 0;
  t = 0;
  etClock = -1;
  phase: Phase = 'idle';
  // árvore
  treeT = 0;
  greenAt = 0.5;
  bulbs = [0, 0, 0];     // 3 amarelas + verde (usamos 3 estágios visuais)
  reaction = -1;
  stagedAt = -1;
  preTime = 0;
  splits: SplitRow[] = [];
  nextSplit = 0;
  private prevBoost = 0;
  private oppSpeed = 0;
  private oppT = 0;
  private oppV = 0;
  oppTarget: { name: string; et: number; speedKmh: number; metersPer: number } | null = null;
  lastKnock = 0;
  lastLambda = 1;
  lastEgt = 620;
  fuelLimit = false;
  finished = false;
  result: RaceResult | null = null;
  events: string[] = [];

  /** curva do motor deste acerto: é o que diz onde trocar e onde segurar a largada */
  dyno: DynoResult | null = null;

  constructor(spec: EngineSpec, tune: Tune, ambient: Ambient) {
    this.spec = spec; this.tune = tune; this.ambient = ambient;
    this.rpm = tune.launchRpm;
    try { this.dyno = runDyno(spec, tune, ambient); } catch { this.dyno = null; }
  }

  /** fim da faixa de potência (trocar depois disso é perder tempo pra nada) */
  get bandTop() {
    const d = this.dyno;
    if (!d || !d.peakHpRpm) return this.spec.redline - 300;
    return Math.max(this.spec.idleRpm + 1200, Math.min(this.spec.redline, d.peakHpRpm + 320));
  }

  get rho() { return airDensity(this.ambient); }
  get surfaceMu() { return this.ambient.trackMuBase; }
  get totalRatio() {
    const g = this.spec.gears[Math.min(this.gear, this.spec.gears.length - 1)] ?? 1;
    return g * this.spec.finalDrive;
  }

  setOpponent(o: { name: string; et: number; speedKmh: number }) {
    // aceleração média do adversário derivada de ET e velocidade de chegada
    const a = QTR_M / (o.et * o.et) * 2;
    this.oppTarget = { ...o, metersPer: a };
  }

  /** árvore de natal: amarelas em sequência, verde 0,5 s depois da última */
  startTree(burnout = false) {
    this.phase = 'tree';
    this.treeT = 0;
    this.bulbs = [0, 0, 0];
    this.reaction = -1;
  }

  stage() {
    if (this.phase !== 'idle' && this.phase !== 'staging') return;
    this.phase = 'staging';
    this.stagedAt = this.t;
  }

  beginRace() {
    this.phase = 'tree';
    this.greenAt = 1.2;
    this.t = 0;
    this.treeT = 0;
    this.etClock = -1;
    this.s = 0; this.v = 0; this.omega = 0;
    this.rpm = this.tune.launchRpm;
    this.boost = 0; this.gear = 0; this.shiftTimer = 0;
    this.splits = []; this.nextSplit = 0;
    this.finished = false; this.result = null;
    this.oppV = 0; this.oppT = 0;
  }

  private frontLoad(a: number) {
    const { massKg: m, cgHeightM: h, wheelbaseM: wb, rearStaticPct } = this.spec;
    const frontPct = 1 - rearStaticPct / 100;
    // dianteira macia (pré-carga alta) afunda menos na aceleração: segura carga no
    // eixo motriz, que num FWD É a frente — por isso suspensão de arrancada vale tanto
    const keep = Math.max(0.45, 1 - this.tune.preloadPct * 0.0055);
    const n = m * G * frontPct - m * a * (h / wb) * keep;
    return Math.max(0, n);
  }

  private muTire() {
    // borracha: fria não agarra, quente de mais escorre
    const topt = this.spec.tireMuPeak > 1.4 ? 78 : 52;
    const d = (this.tireTemp - topt) / 60;
    const f = Math.max(0.32, 1 - 0.34 * d * d);
    const wear = 1 - Math.max(0, (100 - this.tread) * 0.0026);
    return this.spec.tireMuPeak * f * wear * this.surfaceMu;
  }

  private shiftUp() {
    if (this.shiftTimer > 0) return;
    if (this.gear >= this.spec.gears.length - 1) return;
    this.gear++;
    this.shifts++;
    this.shiftTimer = this.spec.shiftTimeS * (this.tune.shiftAuto ? 0.55 : 1);
    this.shiftFlash = 0.18;
    // o motor tem inércia própria: a troca abre a embreagem (cap = 0) e o giro cai
    // sozinho conforme o vínculo do próximo engate. Aqui só confere se estourou.
    const rpmNext = (this.omega * this.totalRatio * 60) / (2 * Math.PI);
    if (rpmNext > this.spec.redline + 250) {
      this.damage += 6; this.events.push('passou do giro na troca (1ª marcha longa demais)');
    }
  }

  private shiftDown() {
    if (this.shiftTimer > 0 || this.gear <= 0) return;
    this.gear--;
    this.shiftTimer = this.spec.shiftTimeS;
    const rpmNext = (this.omega * this.totalRatio * 60) / (2 * Math.PI);
    if (rpmNext > this.spec.redline + 200) { this.damage += 9; this.events.push('downshift acima do corte'); }
  }

  burnout(dt: number, throttle: number) {
    // queima de borra: aquece pneu, consome tread, gasta combustível
    const power = throttle * 118000;
    const r = Math.max(0.05, this.spec.tireRadiusM);
    const rt = this.totalRatio;
    const targetW = ((this.spec.idleRpm + throttle * (this.tune.launchRpm - this.spec.idleRpm) * 0.75) * Math.PI * 2) / 60 / rt;
    this.omega += (targetW - this.omega) * Math.min(1, dt * 3.4);
    this.v = 0;
    this.tireTemp += (power * 0.00021 * dt) - (this.tireTemp - this.ambient.tempC) * 0.06 * dt;
    this.tread = Math.max(6, this.tread - throttle * dt * 2.4);
    this.tireTemp = Math.min(190, this.tireTemp);
  }

  step(dt: number, input: RaceInput) {
    this.t += dt;
    const spec = this.spec, tune = this.tune;

    /* ---------------- árvore / reação ---------------- */
    if (this.phase === 'tree') {
      this.treeT += dt;
      const seq = [0.0, 0.4, 0.8];
      this.bulbs = seq.map((s, i) => (this.treeT >= s ? (this.treeT >= this.greenAt + 0.8 ? 2 : 1) : 0));
      if (this.treeT >= 1.2 && this.v < 0.35) { // saiu antes do verde = vermelho
        if (input.throttle > 0.6 && !tune.transBrake) {
          const rolling = this.s > 0.02 || input.brake < 0.2;
          if (rolling) { this.phase = 'foul'; this.bulbs = [3, 3, 3]; this.finished = true; this.finish(Math.max(0.01, this.t), true, 'Queimou a largada'); return; }
        }
      }
      if (this.treeT >= 1.2) { this.greenAt = 1.2; if (this.phase === 'tree') { this.phase = 'launch'; } }
    }
    if (this.phase === 'launch' && this.reaction < 0 && this.v > 0.4) {
      this.reaction = Math.max(0, this.t - this.greenAt - (this.stagedAt ? 0 : 0));
      this.etClock = this.t;
      this.phase = 'running';
      this.events.push(`RT ${this.reaction.toFixed(3)} s`);
    }
    const racing = this.phase === 'running' || this.phase === 'launch';


    /* ---------------- regime do motor / limitador ---------------- */
    const tbHeld = input.transBrake && tune.transBrake && spec.hasTransBrake
      && this.v < 0.6 && input.throttle > 0.5;
    // giro de largada: o controle segura em cima do spool, não abaixo dele.
    // (largar um turbo grande a 3.000 rpm = carro parado vendo o adversário ir embora)
    const launchHold = Math.max(tune.launchRpm, spec.turboFlowLbMin > 0 ? spec.spoolRpm * 1.02 : tune.launchRpm);
    if (!this.warnedSpool && spec.turboFlowLbMin > 0 && tune.launchRpm < spec.spoolRpm * 0.92) {
      this.warnedSpool = true;
      this.events.push(`giro de largada baixo: o turbo enche a partir de ${spec.spoolRpm} rpm`);
    }
    const brakeHeld = input.brake > 0.55 && this.v < 0.6;
    const held = tbHeld || brakeHeld;
    const twoPi = Math.PI * 2;
    const cutAt = held ? Math.max(spec.idleRpm, launchHold)
      : Math.min(tune.revLimit, spec.redline + 120);
    if (this.rpm >= cutAt) this.cutTimer = 0.085; else this.cutTimer = Math.max(0, this.cutTimer - dt);
    const revCut = held ? this.rpm > cutAt : this.cutTimer > 0 || this.rpm > cutAt;
    if (racing) this.bestRpm = Math.max(this.bestRpm, this.rpm);

    /* ---------------- boost: inércia do rotor do turbo ---------------- */
    let tgt = boostTargetAt(spec, tune, this.rpm) * input.throttle;
    if (tbHeld) tgt = boostTargetAt(spec, tune, launchHold);
    if (revCut) tgt *= 0.3;
    // na troca o pedal fecha, mas a turbina continua girando: segura a maior parte
    if (this.shiftTimer > 0) tgt = Math.max(tgt, this.boost * 0.86);
    const tau = 0.05 + spec.turboInertiaKgM2 * 190 + (spec.turboFlowLbMin > 40 ? 0.13 : 0)
      - (this.rpm > spec.spoolRpm ? 0.02 : 0);
    const rate = tgt > this.boost ? 1 / Math.max(0.03, tau) : 1 / 0.05;
    this.boost += (tgt - this.boost) * Math.min(1, dt * rate);
    this.boost = Math.max(0, this.boost);
    this.prevBoost = this.boost;

    /* ---------------- combustão ---------------- */
    const nitroOn = input.nitrous && this.nitrousLeft > 0 && spec.nitrousHp > 0 && this.rpm > 2600;
    this.nitrousActive = nitroOn ? 1 : 0;
    if (nitroOn) this.nitrousLeft = Math.max(0, this.nitrousLeft - dt * 28);
    const comb = cylinderTorque(spec, tune, this.rpm, this.boost, this.rho, {
      nitrous: nitroOn ? spec.nitrousHp : 0, revCut: revCut || (held && this.rpm > cutAt),
    });
    this.lastKnock = comb.knockPull;
    this.lastLambda = comb.lambda;
    this.lastEgt = comb.egt;
    this.fuelLimit = comb.fuelLimit;
    if (comb.knockPull > 0.26 && racing) {
      const kk = (comb.knockPull - 0.26) / 0.74;
      this.damage += kk * kk * dt * 27;
    }
    if (comb.fuelLimit && comb.lambda > 1.04 && racing) this.damage += dt * (comb.lambda - 1) * 46;
    const Te = comb.torqueNm;

    /* ============================================================
       LINHA DE FORÇA — três graus de liberdade:
         motor --embreagem--> rodas/tensão --> pneu --> carro
       Cada junção escorrega com limite físico:
         · embreagem: torque máximo transmitido (se passar, patina e vira calor)
         · pneu: μ·carga (modelo de pincel sobre o slip ratio)
       É disso que saem o bog, a patinagem da largada, o windup do
       transbrake e o limitador domando a roda livre. Integração em
       3 sub-passos pra manter o vínculo estável em dt grande.
       ============================================================ */
    const inShift = this.shiftTimer > 0;
    if (inShift) this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    const wheelR = spec.tireRadiusM;
    const Rtot = this.totalRatio * 1;
    const eff = spec.drivetrainEff;
    const Ie = Math.max(0.06, spec.rotatingInertiaKgM2 + 0.02);
    const Iwheel = this.Iwheel;
    const upAt = Math.min(
      tune.autoShiftRpm > 1000 ? tune.autoShiftRpm : spec.redline - 200, this.bandTop);
    const capBase = spec.clutchCapacityNm
      * (1 - Math.min(0.4, this.clutchHeat * 0.0016))
      * (this.clutchFried ? 0.3 : 1);
    const cap = inShift ? 0 : capBase;
    const mu = this.muTire();
    const aPrev = (this.prevForce ?? 0) / spec.massKg;
    const nFront = this.frontLoad(Math.max(0, aPrev));
    const driveLoad = Math.max(0, Math.min(nFront, spec.massKg * G * 0.94));
    const maxT = mu * driveLoad;
    const brakeT = input.brake * 3600 * (1 - (tbHeld ? 0.4 : 0));
    const brakeF = brakeT / wheelR;
    const dragF = 0.5 * this.rho * spec.dragCd * spec.frontalAreaM2 * this.v * this.v
      - this.ambient.windMs * 4.2;
    const rollF = spec.massKg * G * 0.016 * (this.v > 0.1 ? 1 : 0);

    let we = (this.rpm * twoPi) / 60;
    let ww = this.omega;
    let F = 0;
    let Tc = 0;
    let clutchSlip = 0;
    // torque de embreagem que igualaria os dois corpos no passo h ( Vínculo de
    // impulso: |Tc| grande = gruda; limitado pela capacidade = patina )
    const deltaImp = (we: number, ww: number, R: number, Te: number, Fw: number,
      rw: number, Ie: number, Iw: number, eff: number, h: number) => {
      const denom = 1 / Ie + (R * R * eff) / Iw;
      return ((we - ww * R) / h + Te / Ie + (Fw * rw * R * eff) / Iw) / denom;
    };
    const SUB = 3;
    const h = dt / SUB;
    for (let i = 0; i < SUB; i++) {
      const ground = ww * wheelR;
      const slip = (ground - this.v) / Math.max(Math.abs(ground), Math.abs(this.v), 0.9);

      /* ---- embreagem dosada (pedal do jogador ou controle de largada) ---- */
      const syncRpm = (ww * Rtot * 60) / twoPi;
      /* EMBREAGEM = atrito seco com capacidade: ou sincroniza os dois corpos, ou
         patina transmitindo o máximo. O que o piloto (ou o launch control) faz é
         DOSAR o pedal — aí nasce a largada sem bog e sem queimar o pneu. */
      // controle de largada existe só na primeira marcha (é onde o carro precisa
      // de torque sem afogar o motor). Depois do primeiro engate a caixa gruda.
      const lcOn = tune.launchControl !== false && this.gear === 0 && this.shifts === 0
        && this.v < 21 && input.throttle > 0.85 && syncRpm < upAt - 30;
      const holdAt = Math.min(cutAt, this.bandTop);
      const target = Math.max(held ? launchHold : lcOn ? holdAt : 0, Math.min(cutAt, syncRpm));
      const err = (this.rpm - target) / Math.max(900, target);
      let eng = 0.5 + err * 7;                       // dosagem automática do pedal
      if (!lcOn && !held && input.throttle < 0.35) eng = 1;   // pé fora: gruda
      eng = Math.max(0.04, Math.min(1, eng));
      // o pedal do jogador manda por baixo: segurar a embreagem (Shift) deixa o
      // motor livre pra encher o turbo; soltar na hora certa é o que faz o carro sair
      const pedal = input.clutch >= 0.99 ? 1 : Math.max(0, input.clutch);
      // o pedal não é um interruptor: do assoalho até o ponto de engate leva um
      // tempo, e é nessa janela que se ganha ou se perde a corrida — engate bruto
      // queima o pneu, engate mole afoga o motor
      const engWant = Math.min(eng, pedal);
      const ramp = lcOn ? 0.07 : 0.16;   // controle de largada engata rápido; o pedal é humano
      this.engNow += (engWant - this.engNow) * Math.min(1, h / ramp);
      if (tbHeld) this.engNow = 0;
      eng = Math.max(0.004, this.engNow);
      this.lastEng = eng;
      // impulso que sincronizaria motor e rodas neste passo
      // com o pneu grudado, a roda carrega o carro inteiro: é essa inércia refletida
      // que o vínculo da embreagem precisa sincronizar (senão o motor "flutua")
      const IwSide = this.spinning ? Iwheel : Iwheel + spec.massKg * wheelR * wheelR;
      const TcSync = deltaImp(we, ww, Rtot, Te, F, wheelR, Ie, IwSide, eff, h);
      let lim = cap * eng;
      if (lcOn) lim = Math.min(lim, (maxT * wheelR) / Math.max(0.4, Rtot * eff) * 1.02);
      if (!tbHeld && this.windup > 0.05) lim *= 1 + this.windup * 0.4;
      Tc = Math.max(-cap * 0.9, Math.min(lim, TcSync));
      clutchSlip = Math.max(clutchSlip, Math.min(1, Math.abs(we - ww * Rtot) / 120));

      we += (Te - Tc) * h / Ie;
      const idleW = (spec.idleRpm * twoPi) / 60;
      if (we < idleW) we = idleW;
      if (we > (cutAt * twoPi) / 60) we = (cutAt * twoPi) / 60;

      const Twheel = Tc * Rtot * eff;
      const gripT = maxT * wheelR;
      if (tbHeld) {
        // transbrake: o carro está preso, o torque se acumula no cardã/cone
        ww = 0; F = 0;
        this.windup = Math.min(1, this.windup + h * 6);
      } else if (this.spinning || Twheel > gripT * 1.02) {
        // pneu saturado: a roda vira grau de liberdade e o carro recebe o μ dinâmico
        this.spinning = true;
        const shape = (1 - Math.exp(-Math.abs(slip) / 0.055)) * (1 - 0.24 * Math.min(1, Math.abs(slip)));
        F = maxT * shape * (Te < 0 ? -1 : 1);
        ww += (Twheel - F * wheelR - Math.sign(ww) * Math.min(brakeT, Math.abs(Twheel))) * h / Iwheel;
        if (ww < 0) ww = 0;
        if (slip < 0.05 && Twheel < gripT * 0.75) this.spinning = false;
      } else {
        // pneu grudado: sem patinagem, a força é exatamente o que a transmissão entrega
        this.spinning = false;
        F = Math.min(Math.abs(Twheel) / wheelR, maxT) * (Twheel < 0 ? -1 : 1);
        ww = Math.max(0, this.v / wheelR);
        ww += (-Math.sign(brakeT) * Math.min(brakeT, Math.abs(Twheel)) / Iwheel) * h;
        if (ww < 0) ww = 0;
      }

      const netF = F - dragF - rollF;
      if (this.v < 0.6 && Math.abs(netF) <= brakeF) this.v = 0;
      else this.v = Math.max(0, this.v + (netF / spec.massKg) * h);
      this.s += this.v * h;
      const slipNow = (ww * wheelR - this.v) / Math.max(ww * wheelR, this.v, 0.9);
      if (slipNow > 0.07) this.spinS += h;
      if (Math.abs(slipNow) > 0.13) this.tread = Math.max(4, this.tread - Math.abs(slipNow) * h * 13);
      const slipPower = Math.abs(ww * wheelR - this.v) * Math.abs(F);
      this.tireTemp += slipPower * 0.00006 * h - (this.tireTemp - this.ambient.tempC) * 0.05 * h;
    }
    this.rpm = Math.max(spec.idleRpm * 0.8, (we * 60) / twoPi);
    this.omega = ww;
    this.prevForce = Math.abs(F);
    this.clutchHeat = Math.max(0, this.clutchHeat + clutchSlip * 92 * dt - this.clutchHeat * 0.05 * dt);
    if (this.clutchHeat > 2600 && !this.clutchFried) {
      this.clutchFried = true;
      this.events.push('EMBREAGEM QUEIMADA — perdeu transferência, troque o kit na loja');
    }
    if (!tbHeld) this.windup = Math.max(0, this.windup - dt * 3.4);
    if (held && input.throttle > 0.6 && !tbHeld) this.damage += dt * 0.5; // segurar giro na embreagem
    this.tireTemp = Math.min(215, Math.max(this.ambient.tempC - 4, this.tireTemp));
    this.lastClutchSlip = clutchSlip;
    this.lastForce = F;
    this.lastTe = Te;
    this.lastTc = Tc;
    this.lastMaxT = maxT;
    this.lastDrive = driveLoad;

    // wheelie: o eixo dianteiro descarga quando o torque empurra o CG pra trás
    const liftT = nFront / (spec.massKg * G * 0.5);
    this.wheelieDeg = Math.max(0, 0.22 - liftT) * 46 * (this.v > 20 ? 0.4 : 1);
    if (this.wheelieDeg > 3) this.wheelieS += dt;
    if (this.wheelieDeg > 14) this.damage += dt * 26;

    /* ---------------- troca de marcha ---------------- */
    if (!tune.shiftAuto) {
      if (input.shiftUp) this.shiftUp();
      if (input.shiftDown) this.shiftDown();
    } else if (racing) {
      const maxG = spec.gears.length - 1;
      // troca olhando a RODA, não o giro do motor: com launch control o motor vive no
      // corte, e trocar por giro faria a caixa pular marcha atrás de marcha.
      const sync = (this.omega * this.totalRatio * 60) / (2 * Math.PI);
      if (this.gear < maxG && !inShift && sync >= upAt) {
        const inNext = sync * (spec.gears[this.gear + 1] / spec.gears[this.gear]);
        // só sobe se na marcha nova o giro cair dentro da faixa (senão afoga no engate)
        if (inNext >= tune.launchRpm * 0.7) this.shiftUp();
      }
    }

    /* ---------------- linha / splits ---------------- */
    if (this.phase === 'running') {
      const et = this.t - this.etClock;
      const ft = this.s / FT;
      while (this.nextSplit < SPLIT_FEET.length && ft >= SPLIT_FEET[this.nextSplit]) {
        const f = SPLIT_FEET[this.nextSplit];
        this.splits.push({ feet: f, timeS: et, speedKmh: this.v * 3.6 });
        this.nextSplit++;
      }
      if (this.s >= QTR_M) {
        this.finished = true;
        this.phase = 'done';
        this.finish(et);
      }
      if (this.damage >= 100) {
        this.finished = true; this.phase = 'broken';
        this.events.push('QUEBROU: biela foi embora pela lateral do bloco');
        this.finish(Math.max(et, this.splits.at(-1)?.timeS ?? this.v), true);
      }
    }

    /* ---------------- adversário ---------------- */
    if (this.oppTarget && this.phase === 'running') {
      this.oppT += dt;
      const a0 = this.oppTarget.metersPer;
      const vmax = this.oppTarget.speedKmh / 3.6;
      this.oppV = Math.min(vmax, this.oppV + a0 * dt * (1 - this.oppV / vmax));
      this.s_opp = Math.min(QTR_M, (this.s_opp ?? 0) + this.oppV * dt);
    }
    this.shiftFlash = Math.max(0, this.shiftFlash - dt);
  }

  s_opp = 0;
  private prevForce = 0;
  /** torção acumulada no conjunto com transbrake (dá o "tapa" na saída) */
  warnedSpool = false;
  windup = 0;
  /** pneu saturado (roda girando livre) */
  spinning = false;
  /** embreagem queimou no passada: não transmite mais nada */
  clutchFried = false;
  /** inércia de rotação do conjunto de rodas/diffs na tração (kg·m²) */
  Iwheel = 2.4;
  /** fração de embreagem realmente transmitida (0 patinando, 1 grudada) */
  lastEng = 1;
  /** posição atual do pedal, com a rampa de engate */
  engNow = 1;
  lastClutchSlip = 0;
  lastForce = 0;
  lastTe = 0;
  lastTc = 0;
  lastMaxT = 0;
  lastDrive = 0;
  heldRpmTarget = 0;
  /** janela de corte do limitador (histerese) */
  cutTimer = 0;

  private finish(et: number, broken = false, why?: string) {
    const opp = this.oppTarget ?? { name: '—', et: 0, speedKmh: 0 };
    const oppFinished = (this.s_opp ?? 0) >= QTR_M - 0.5;
    const won = !broken && et > 0 && (!oppFinished || (this.s_opp ?? 0) < QTR_M);
    const delta = oppFinished ? et - opp.et : -(1 - (this.s_opp ?? 0) / QTR_M) * 4;
    const payout = broken ? 0
      : this.phase === 'foul' ? 0
      : Math.round((won ? 1 : 0) * 2400 + Math.max(0, -delta) * 320 + (this.v * 3.6) * 4);
    this.result = {
      finished: !broken, foul: why !== undefined, reason: why ?? (broken ? 'motor quebrado' : undefined),
      et, reaction: Math.max(0, this.reaction), trapSpeedKmh: this.v * 3.6,
      splits: this.splits, topSpeedKmh: this.v * 3.6, bestRpm: this.bestRpm,
      shifts: this.shifts, wheelieS: this.wheelieS, spinS: this.spinS,
      tiresUsedPct: 100 - this.tread, damage: Math.min(100, this.damage),
      opponent: { name: opp.name, et: opp.et, speed: opp.speedKmh },
      delta, payout,
    };
  }

  /** ET e velocidade de chegada da última corrida terminada */
  get lastEt() { return this.result?.et ?? 0; }
  get lastTrap() { return this.result?.trapSpeedKmh ?? 0; }

  frame(): Frame {
    const { hp, kW } = powerFromTorque(
      cylinderTorque(this.spec, this.tune, this.rpm, this.boost, this.rho).torqueNm, this.rpm,
    );
    return {
      phase: this.phase,
      t: this.etClock < 0 ? 0 : Math.max(0, this.t - this.etClock),
      totalT: this.t,
      meters: this.s, feet: this.s / FT,
      kmh: this.v * 3.6, mph: this.v * 3.6 / 1.60934,
      rpm: this.rpm, gear: this.gear + 1, boostBar: this.boost,
      slipPct: Math.abs(((this.omega * this.spec.tireRadiusM - this.v) / Math.max(this.omega * this.spec.tireRadiusM, this.v, 1.4)) * 100),
      gForce: (this.prevForce ?? 0) / this.spec.massKg / G,
      tireTemp: this.tireTemp, treadPct: this.tread,
      wheelieDeg: this.wheelieDeg,
      shiftProgress: this.shiftTimer > 0 ? 1 - this.shiftTimer / this.spec.shiftTimeS : 0,
      reaction: Math.max(0, this.reaction), rt: Math.max(0, this.reaction),
      treeBulbs: this.bulbs,
      opponentMeters: this.s_opp ?? 0, opponentT: this.oppT,
      hp, tq: cylinderTorque(this.spec, this.tune, this.rpm, this.boost, this.rho).torqueNm,
      knock: this.lastKnock, damage: Math.min(100, this.damage),
      clutchSlip: this.lastClutchSlip,
      clutchHeat: this.clutchHeat, engaging: this.lastEng, spinning: this.spinning,
      bandTop: this.bandTop, splits: this.splits,
      etaFinish: this.result?.et ?? 0,
      trapspeed: this.result?.trapSpeedKmh ?? this.v * 3.6,
      nitrousPct: this.nitrousLeft, lambda: this.lastLambda, egt: this.lastEgt,
      fuelLimit: this.fuelLimit,
    };
  }
}

/** Condições do dia em Marataízes — litoral, nível do mar: ar denso e úmido. */
export function rollAmbient(seed = Math.random()): Ambient {
  const r = (a: number, b: number) => a + (b - a) * seed;
  return {
    tempC: r(23, 33), altitudeM: 6 + Math.floor(seed * 40),
    humidityPct: r(72, 92), trackMuBase: r(0.92, 1.1), windMs: r(-3, 3),
  };
}

export const CAR_CLASSES = [
  { id: 'aspirado', name: 'Aspirado Nacional', cap: 135, et: 16.4, speed: 132, entry: 300 },
  { id: 'turbo-c', name: 'Turbo C (até 250 cv)', cap: 250, et: 13.4, speed: 164, entry: 700 },
  { id: 'turbo-b', name: 'Turbo B (até 400 cv)', cap: 400, et: 11.4, speed: 194, entry: 1400 },
  { id: 'turbo-a', name: 'Turbo A (até 620 cv)', cap: 620, et: 9.9, speed: 226, entry: 2600 },
  { id: 'promod', name: 'Pro Mod FWD', cap: 9999, et: 8.6, speed: 258, entry: 5200 },
] as const;
