import { create } from 'zustand';
import { DragSim, FT, QTR_M, type Frame, type RaceInput } from '@/sim/drag';
import type { Ambient, EngineSpec, RaceResult, Tune } from '@/sim/types';

/* ============================================================
   ÔNIBUS da corrida. A física roda a 60/120 Hz e escreve num objeto
   mutável (bus) que os componentes 3D leem direto no useFrame — sem
   re-render do React. O HUD lê um snapshot a ~20 Hz via zustand.
   ============================================================ */

export const bus = {
  sim: null as DragSim | null,
  spec: null as EngineSpec | null,
  frame: null as Frame | null,
  /** dados puros pra animação 3D */
  car: {
    s: 0, groundSpin: 0, wheelSpin: 0, pitch: 0, roll: 0,
    brake: 0, throttle: 0, smoke: 0, boost: 0, rpm: 0, gear: 1,
    lane2: 0, running: false, burnout: 0, shake: 0,
  },
  input: {
    throttle: 0, brake: 0, transBrake: false, nitrous: false,
    shiftUp: false, shiftDown: false, staged: false, clutchIn: false,
  } as { [k: string]: number | boolean },
  keys: new Set<string>(),
};

export const readInput = (): RaceInput => ({
  throttle: bus.input.throttle as number,
  brake: bus.input.brake as number,
  // Shift (ou o pad EMBREAGEM) puxa o disco; sem isso o sim sincroniza sozinho
  clutch: bus.input.transBrake || bus.input.clutchIn ? 0 : 1,
  transBrake: bus.input.transBrake as boolean,
  nitrous: bus.input.nitrous as boolean,
  shiftUp: bus.input.shiftUp as boolean,
  shiftDown: bus.input.shiftDown as boolean,
  staged: bus.input.staged as boolean,
});

export interface HudState {
  phase: string;
  frame: Frame | null;
  message: string;
  countdown: number;
  result: RaceResult | null;
  events: string[];
}

export const useRace = create<HudState>(() => ({
  phase: 'idle', frame: null, message: 'Pise em W (acelerador) + S (freio) pra queimar borracha. Espaço = subir no feixe.',
  countdown: 0, result: null, events: [],
}));

export function configureRun(spec: EngineSpec, tune: Tune, ambient: Ambient,
  opponent: { name: string; et: number; speedKmh: number }) {
  const sim = new DragSim(spec, tune, ambient);
  sim.setOpponent(opponent);
  sim.phase = 'idle';
  sim.tireTemp = 26;
  bus.sim = sim;
  bus.spec = spec;
  bus.car.running = false;
  bus.car.s = 0; bus.car.smoke = 0; bus.car.rpm = spec.idleRpm;
  useRace.setState({ phase: 'idle', result: null, events: [], countdown: 0,
    message: 'Queime borracha (W + S). Quando o pneu passar de 60 °C, suba no feixe.' });
  return sim;
}

export function stageTree() {
  const sim = bus.sim;
  if (!sim) return false;
  sim.stage();
  sim.beginRace();
  useRace.setState({ phase: 'tree', message: 'Árvore acesa: segure o acelerador, solte no verde.' });
  return true;
}

export function abortRun() {
  if (!bus.sim) return;
  bus.sim.phase = 'idle';
  bus.sim.t = 0; bus.sim.s = 0; bus.sim.v = 0; bus.sim.boost = 0;
  bus.sim.etClock = -1; bus.sim.finished = false; bus.sim.result = null;
  bus.sim.splits = []; bus.sim.nextSplit = 0;
  bus.sim.damage = Math.min(100, bus.sim.damage);
  useRace.setState({ phase: 'idle', result: null, message: 'De novo: queima de borracha e sobe no feixe.' });
}

export function clearRun() {
  bus.sim = null;
  bus.frame = null;
  bus.car.running = false;
  bus.car.s = 0; bus.car.groundSpin = 0; bus.car.wheelSpin = 0; bus.car.pitch = 0;
  bus.car.smoke = 0; bus.car.boost = 0; bus.car.rpm = 0; bus.car.lane2 = 0; bus.car.shake = 0;
  useRace.setState({ phase: 'idle', result: null, message: 'Pronto pra queimar borracha e largar.' });
}

/** passo de física chamado dentro do useFrame */
export function stepSim(dt: number): { done: boolean; res?: RaceResult } {
  const sim = bus.sim;
  if (!sim) return { done: false, res: undefined };
  const SUB = 4;
  const h = Math.min(dt, 1 / 45) / SUB;
  for (let i = 0; i < SUB; i++) {
    const inp = readInput();
    const idleBurn = (sim.phase === 'idle' || sim.phase === 'staging')
      && inp.throttle > 0.5 && inp.brake > 0.6;
    if (idleBurn) sim.burnout(h, inp.throttle as number);
    sim.step(h, inp);
    // queima de borracha também antes da árvore, com o carro parado
    if (sim.phase === 'tree' && inp.brake > 0.6 && inp.throttle > 0.5 && !bus.input.transBrake) {
      sim.burnout(h, inp.throttle as number);
    }
  }
  // largada queimada (antes do verde) = vermelha
  if (sim.phase === 'tree' && sim.v > 0.45 && sim.treeT < sim.greenAt) {
    sim.phase = 'foul';
    sim.finished = true;
    useRace.setState({ phase: 'foul', message: 'VERMELHA! Você quebrou o feixe antes do verde.', events: [...sim.events] });
  }
  const f = sim.frame();
  bus.frame = f;

  const c = bus.car;
  c.s = sim.s;
  c.rpm = sim.rpm;
  c.gear = sim.gear + 1;
  c.boost = sim.boost;
  c.throttle = bus.input.throttle as number;
  c.brake = bus.input.brake as number;
  c.wheelSpin = sim.omega;
  c.groundSpin = sim.v;
  c.smoke = Math.max(0, Math.min(1, (f.slipPct / 42) + (sim.phase === 'tree' && c.brake > 0.5 && c.throttle > 0.5 ? 1 : 0)));
  c.pitch = -Math.min(0.09, f.gForce * 0.026) + f.wheelieDeg * 0.0072;
  c.roll = (sim.s > 3 && sim.gear === 0 && f.slipPct > 18) ? Math.sin(sim.t * 11) * 0.012 : 0;
  c.shake = Math.min(1, (f.slipPct / 60) + (sim.lastKnock > 0.2 ? 0.4 : 0) + (c.throttle > 0.9 && sim.rpm > sim.spec.redline * 0.93 ? 0.25 : 0));
  c.lane2 = sim.s_opp ?? 0;
  c.running = sim.phase === 'running' || sim.phase === 'launch';

  const st = useRace.getState();
  if (st.phase !== sim.phase && sim.phase !== 'running') {
    useRace.setState({ phase: sim.phase });
  }
  if (sim.finished && !st.result) {
    const res = sim.result ?? {
      finished: false, foul: sim.phase === 'foul', et: 0, reaction: 0, trapSpeedKmh: f.kmh,
      splits: [], topSpeedKmh: f.kmh, bestRpm: sim.bestRpm, shifts: sim.shifts,
      wheelieS: sim.wheelieS, spinS: sim.spinS, tiresUsedPct: 100 - sim.tread,
      damage: sim.damage, opponent: { name: '—', et: 0, speed: 0 }, delta: 0, payout: 0,
    };
    useRace.setState({ result: res, phase: sim.phase, events: [...sim.events] });
    return { done: true, res };
  }
  return { done: false, res: undefined };
}

/** HUD: chamada em throttle de tempo, não em cada frame */
export function pushHud() {
  const sim = bus.sim, f = bus.frame;
  if (!sim || !f) return;
  useRace.setState({
    frame: { ...f },
    phase: sim.phase,
    message: simPhaseMessage(sim, f),
    events: [...sim.events],
  });
}

function simPhaseMessage(sim: DragSim, f: Frame) {
  switch (sim.phase) {
    case 'idle': case 'staging':
      return sim.tireTemp > 62 ? `Pneu a ${sim.tireTemp.toFixed(0)} °C — tá bom. Segura o freio e acelera pra esquentar mais.`
        : `Pneu frio (${sim.tireTemp.toFixed(0)} °C). Faça queima de borracha antes de subir no feixe.`;
    case 'tree':
      return sim.treeT < sim.greenAt ? 'Espere o verde…' : 'VÁ! Solte o freio.';
    case 'launch': return 'Solte o freio / transbrake!';
    case 'running':
      if (f.knock > 0.08) return `⚠ DETONAÇÃO — retrocedendo ponto ${(f.knock * 100).toFixed(0)}%`;
      if (f.fuelLimit) return '⚠ FOME DE COMBUSTÍVEL — bico/bomba insuficiente';
      if (f.slipPct > 34) return 'Tirando borracha — alivia ou sobe marcha mais cedo';
      if (f.rpm > 6300 && sim.gear < (sim.spec.gears.length - 1)) return 'TROCA!';
      return `${f.kmh.toFixed(0)} km/h · ${(f.meters / FT).toFixed(0)} pés`;
    case 'done': return `ET ${f.etaFinish.toFixed(3)} s · ${(sim.lastTrap).toFixed(1)} km/h`;
    case 'foul': return 'Queimou a largada (vermelha).';
    case 'broken': return 'QUEBROU O MOTOR na pista.';
    default: return '';
  }
}

export const metersToFeet = (m: number) => m / FT;
export { QTR_M, FT };
