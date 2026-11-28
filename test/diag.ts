import { compileSpec } from '../src/sim/parts';
import { DragSim, rollAmbient } from '../src/sim/drag';
import type { Tune } from '../src/sim/types';

const CAR = process.env.CASE ?? 'stock';
const owned: Record<string, string> = {
  stock: {},
  gt25: {
    turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', intake: 'intake-63',
    injectors: 'inj-550', ecu: 'ecu-standalone', intercooler: 'intercooler-front', tires: 'tires-drag-radial',
    clutch: 'clutch-stage3', suspension: 'susp-launch', exhaust: 'exhaust-3in',
  },
  pro: {
    turbo: 'turbo-g35', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
    intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
    fuel: 'fuel-race', cam: 'cam-304-semi', headgasket: 'gasket-ms', crank: 'crank-stroker-2200', valvesprings: 'springs-race',
    tires: 'tires-slick-r', clutch: 'clutch-single-disc-race', transbrake: 'transbrake', diff: 'diff-spool',
    suspension: 'susp-launch', weight: 'weight-strip', wheeliebars: 'wheeliebars', axles: 'axles-metric',
    gearset: 'gear-close', flywheel: 'flywheel-light', hood: 'hood-carbon',
  },
}[CAR] ?? {};

const spec = compileSpec(owned as any);
const boost = CAR === 'stock' ? 0 : CAR === 'gt25' ? 1.5 : 3.0;
const TUNE: Tune = {
  boostTargetBar: boost, timingDeg: CAR === 'stock' ? 0 : 14, lambdaWot: CAR === 'stock' ? 0.86 : 0.74,
  revLimit: spec.redline + 200, shiftAuto: true, autoShiftRpm: spec.redline - 220, transBrake: CAR === 'pro',
  throttleControl: 'full', preloadPct: 40, launchRpm: CAR === 'stock' ? 3000 : 4200, launchControl: true,
} as Tune;
const LC = process.env.LC !== 'off';
const DUMP_AT = Number(process.env.DUMP ?? 1.2);
const tune = { ...TUNE, launchControl: LC } as Tune;
const sim = new DragSim(spec, tune, rollAmbient(0.42));
sim.beginRace();
sim.phase = 'running'; sim.etClock = 0; sim.tireTemp = 78; sim.greenAt = 0;
const dt = 1 / 240;
let n = 0;
console.log(`${CAR} LC=${LC} dump=${DUMP_AT}: ${spec.displacementCc} cc · ${spec.turboFlowLbMin ? 'turbo ' + spec.turboFlowLbMin + ' lb/min' : 'aspirado'} · ${spec.massKg} kg · ${spec.gears.map(g => g.toFixed(2)).join('/')} · ${spec.finalDrive.toFixed(2)} · μ${spec.tireMuPeak} r${spec.tireRadiusM.toFixed(3)} capEmbre${spec.clutchCapacityNm} Irot${spec.rotatingInertiaKgM2}`);
while (!sim.finished && n++ < 240 * 45) {
  const before = sim.v;
  const tb = sim.t < 0.4 && CAR === 'pro';
  const manual = !LC && sim.t < DUMP_AT;
  sim.step(dt, { throttle: 1, brake: 0, clutch: manual ? 0.03 : 1, transBrake: tb, nitrous: false, shiftUp: false, shiftDown: false, staged: true });
  if (n % 120 === 0) {
    const a = (sim.v - before) / dt;
    console.log(`t=${sim.t.toFixed(2)} v=${(sim.v * 3.6).toFixed(0).padStart(3)} a=${a.toFixed(2)} g${(sim.gear + 1)} rpm=${sim.rpm.toFixed(0)} b=${sim.boost.toFixed(2)} | Te=${sim.lastTe.toFixed(0)} Tc=${sim.lastTc.toFixed(0)} F=${sim.lastForce.toFixed(0)}/${sim.lastMaxT.toFixed(0)} spin=${sim.spinning ? 'S' : '-'} st=${sim.shiftTimer.toFixed(2)} ch=${sim.clutchHeat.toFixed(0)} ws=${sim.omega.toFixed(1)}`);
  }
}
const r = sim.result;
console.log(`  => ET ${r ? r.et.toFixed(3) : '—'} @ ${r ? r.trapSpeedKmh.toFixed(1) : '—'} km/h · spin ${r?.spinS.toFixed(2)} · dano ${r?.damage.toFixed(0)}% · s=${sim.s.toFixed(0)}m`, r?.reason ?? sim.events.slice(-2).join('|'));
