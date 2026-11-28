import { compileSpec, CAR_BASE } from '../src/sim/parts';
import { runDyno, powerFromTorque } from '../src/sim/engine';
import { DragSim, rollAmbient, FT, QTR_M } from '../src/sim/drag';
import { OPS, OP_BY_ID } from '../src/sim/teardown';
import type { Tune } from '../src/sim/types';

const TUNE = (boost: number, timing = 0, lam = 0.85, rev = 6800): Tune => ({
  boostTargetBar: boost, timingDeg: timing, lambdaWot: lam, revLimit: rev,
  shiftAuto: true, autoShiftRpm: rev - 220, transBrake: false, throttleControl: 'full',
  preloadPct: 40, launchRpm: 3200,
});

function dyno(name: string, owned: Record<string, string | undefined>, tune: Tune) {
  const spec = compileSpec(owned);
  const amb = rollAmbient(0.42);
  const d = runDyno(spec, tune, amb);
  console.log(
    `${name.padEnd(30)} ${d.peakHp.toFixed(0).padStart(4)} cv @${d.peakHpRpm} · ${d.peakTorque.toFixed(0)} Nm @${d.peakTorqueRpm}` +
    ` · banda ${d.powerBand[0]}-${d.powerBand[1]} · risco ${(d.risk * 100).toFixed(0)}%` +
    `${d.fuelLimitRpm ? ' · FOME@' + d.fuelLimitRpm : ''}${d.turboLimitRpm ? ' · TURBO-LIM@' + d.turboLimitRpm : ''}`,
  );
  return { spec, d };
}

function race(name: string, spec: ReturnType<typeof compileSpec>, tune: Tune, opts: { tb?: boolean } = {}) {
  const amb = rollAmbient(0.42);
  const sim = new DragSim(spec, { ...tune, transBrake: !!opts.tb, launchRpm: opts.tb ? 3800 : tune.launchRpm }, amb);
  sim.setOpponent({ name: 'rival', et: 11.6, speedKmh: 190 });
  sim.beginRace();
  sim.phase = 'running'; sim.etClock = 0; sim.tireTemp = 78;
  const dt = 1 / 240;
  const input = {
    throttle: 1, brake: 0, clutch: 1, transBrake: !!opts.tb, nitrous: false,
    shiftUp: false, shiftDown: false, staged: true,
  };
  let guard = 0;
  while (!sim.finished && guard++ < 240 * 40) {
    if (opts.tb && sim.t < 0.35) { input.transBrake = true; input.brake = 0; } else input.transBrake = false;
    sim.step(dt, input);
  }
  const r = sim.result ?? (sim as any).finish?.() ?? sim.frame();
  console.log(
    `${name.padEnd(30)} ET ${r.et.toFixed(3)} s · ${r.trapSpeedKmh?.toFixed(1) ?? 0} km/h · ` +
    `60' ${r.splits[0]?.timeS.toFixed(2) ?? '—'} · spin ${r.spinS?.toFixed(2) ?? 0}s · dano ${r.damage?.toFixed(0) ?? 0}% · ` +
    `${r.finished ? 'ok' : 'NAO ACABOU'}${r.reason ? ' (' + r.reason + ')' : ''}`,
  );
  return r;
}

console.log('=== DYNOS (base = 2.0 8v aspirado de série) ===');
console.log('base spec cv/L:', (runDyno(CAR_BASE, TUNE(0), rollAmbient(0.42)).peakHp / 2).toFixed(1));
const stock = dyno('série', {}, TUNE(0));
dyno('escape livre + filtro', { exhaust: 'exhaust-3in', airfilter: 'filter-cone', downpipe: 'downpipe-3in' }, TUNE(0));
dyno('apira + IC/canhão', {
  cam: 'cam-284', header: 'header-41', downpipe: 'downpipe-3in', exhaust: 'exhaust-3in',
  airfilter: 'filter-cone', intake: 'intake-63', throttle: 'tb-70', plugs: 'plugs-race',
}, TUNE(0, 4));
dyno('GT25 0,9 bar (sem forja)', { turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-550', ecu: 'ecu-standalone' }, TUNE(0.9));
const g2 = dyno('GT25 1,5 bar + IC', { turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-550', ecu: 'ecu-standalone', intercooler: 'intercooler-front', wastegate: 'wg-44mm' }, TUNE(1.5, 28));
const g3 = dyno('GT25 1,5 forjado etanol', {
  turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-550', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-ethanol', cam: 'cam-284', headgasket: 'gasket-ms', crank: 'crank-stroker-2200',
}, TUNE(1.6, 2));
dyno('GT30 2,2 bar SEM forja', {
  turbo: 'turbo-gt30', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm',
}, TUNE(2.2));
dyno('G35 3,0 forjado etanol', {
  turbo: 'turbo-g35', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-ethanol', cam: 'cam-304-semi', headgasket: 'gasket-ms', crank: 'crank-stroker-2200', valvesprings: 'springs-race',
}, TUNE(3.0, -2, 0.78, 7400));
dyno('G35 3,6 (fora do limite)', {
  turbo: 'turbo-g35', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-ethanol', cam: 'cam-304-semi', headgasket: 'gasket-ms', crank: 'crank-stroker-2200', valvesprings: 'springs-race',
}, TUNE(3.6, 4, 0.8, 7600));

console.log('\n=== ARRANCADAS (1/4 de milha, FWD, pneu de rua 1,05 μ) ===');
race('série, pneu de rua', stock.spec, TUNE(0));
race('série + drag radial', compileSpec({ tires: 'tires-drag-radial' }), TUNE(0));
const spec = compileSpec({
  turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-550', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', tires: 'tires-drag-radial', wheels: 'wheels-15-slim',
  clutch: 'clutch-stage3', diff: 'diff-spool', suspension: 'susp-launch', weight: 'weight-strip',
});
race('GT25 1,5 + pneu drag', spec, TUNE(1.5));
race('GT25 1,5 + transbrake', spec, TUNE(1.5), { tb: true });
const bigSpec = compileSpec({
  turbo: 'turbo-gt30', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-ethanol', cam: 'cam-284', headgasket: 'gasket-ms', tires: 'tires-drag-radial',
  clutch: 'clutch-single-disc-race', transbrake: 'transbrake', diff: 'diff-spool', suspension: 'susp-launch',
  weight: 'weight-strip', wheeliebars: 'wheeliebars', axles: 'axles-metric', gearset: 'gear-close', flywheel: 'flywheel-light',
});
race('GT30 2,2 forjado + tb', bigSpec, TUNE(2.2, 1, 0.8, 7200), { tb: true });
race('GT30 sem pneu bom', { ...compileSpec({
  turbo: 'turbo-gt30', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-ethanol', cam: 'cam-284',
}) }, TUNE(2.2, 1, 0.8, 7200));
const proSpec = compileSpec({
  turbo: 'turbo-g35', header: 'header-41', downpipe: 'downpipe-3in', injectors: 'inj-1050', ecu: 'ecu-standalone',
  intercooler: 'intercooler-front', wastegate: 'wg-44mm', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  fuel: 'fuel-race', cam: 'cam-304-semi', headgasket: 'gasket-ms', crank: 'crank-stroker-2200', valvesprings: 'springs-race',
  tires: 'tires-slick-r', clutch: 'clutch-single-disc-race', transbrake: 'transbrake', diff: 'diff-spool',
  suspension: 'susp-launch', weight: 'weight-strip', wheeliebars: 'wheeliebars', axles: 'axles-metric',
  gearset: 'gear-close', flywheel: 'flywheel-light', hood: 'hood-carbon', parachute: 'parachute',
});
race('PRO MOD G35 3,0 slick', proSpec, TUNE(3.0, -2, 0.78, 7400), { tb: true });

console.log('\n=== GRAFO DE DESMONTAGEM ===');
const ids = new Set(OPS.map(o => o.id));
let bad = 0;
for (const o of OPS) for (const r of o.requires) if (!ids.has(r)) { console.log('  ✗', o.id, 'requer inexistente', r); bad++; }
// todas as dependências devem ser atingíveis (sem ciclo)
const done = new Set<string>();
let progress = true;
while (progress) {
  progress = false;
  for (const o of OPS) if (!done.has(o.id) && o.requires.every(r => done.has(r))) { done.add(o.id); progress = true; }
}
for (const o of OPS) if (!done.has(o.id)) { console.log('  ✗ bloqueado para sempre:', o.id, o.requires); bad++; }
// flags cobradas pelas peças precisam existir em alguma op
const flagSet = new Set<string>();
for (const o of OPS) o.sets?.forEach(f => flagSet.add(f));
console.log(`  ${OPS.length} operações, requires válidos: ${bad === 0 ? 'sim' : 'NÃO'}, flags produzidas: ${flagSet.size}`);

console.log('\n=== CINEMÁTICA / SANIDADE ===');
const s = CAR_BASE;
const p1 = powerFromTorque(118, 6000);
console.log(`  118 N·m @6000 rpm = ${p1.kW.toFixed(1)} kW = ${p1.hp.toFixed(1)} cv (esperado ~160 cv/2L? não: ~100cv/L → 200 cv métrico)`);
console.log(`  quarto de milha = ${QTR_M.toFixed(2)} m · 1 pé = ${FT} m`);
console.log(`  peso série: ${s.massKg} kg · carga estática frente ${((1 - s.rearStaticPct / 100) * 100).toFixed(1)}%`);
const aMax = (1.05 * 9.81 * (1 - s.rearStaticPct / 100)) / (1 + 1.05 * s.cgHeightM / s.wheelbaseM);
console.log(`  aceleração máxima teórica com μ=1,05 (FWD, transf. de peso): ${aMax.toFixed(2)} m/s² = ${(aMax / 9.81).toFixed(2)} g`);
console.log(`  → 0-402 m partindo do zero com a constante: t = ${Math.sqrt(2 * QTR_M / aMax).toFixed(2)} s`);
