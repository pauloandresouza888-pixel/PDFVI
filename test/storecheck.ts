/* Fumaça do estado do jogo: roda a store inteira em Node (sem React) e percorre o
   ciclo completo — comprar → desmontar até o miolo do motor → montar peça →
   fechar o carro → dyno → corrida → caixa → reabrir (o grafo tem que permitir).  */
const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
};
(globalThis as any).window = globalThis;
(globalThis as any).window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const { useGame } = await import('../src/state/store');
const { OPS } = await import('../src/sim/teardown');
const { PART_BY_ID } = await import('../src/sim/parts');
import type { RaceResult } from '../src/sim/types';

let fail = 0;
const T = (c: boolean, m: string) => { if (!c) fail++; console.log(`${c ? '✓' : '✗ FALHA'} ${m}`); };
const G = () => useGame.getState();
const OW = () => G().owned as unknown as Record<string, string | undefined>;
const has = (...f: string[]) => f.every(x => G().hasFlag(x));
const done = (id: string) => G().doneOps.includes(id);
const tick = () => { let g = 0; while (G().runningOp && g++ < 12000) G().tickOp(0.5); };

/** roda operações livremente até o grafo parar (é assim que o jogador desmonta) */
function runOpen(max = 60): number {
  const seen = new Set<string>();
  let n = 0;
  while (n < max) {
    const op = OPS.find(o => o.group !== 'reassembly' && G().opState(o.id) === 'ready' && !seen.has(o.id));
    if (!op) break;
    seen.add(op.id);
    G().selectOp(op.id);
    G().startOp(op.id);
    tick();
    if (!done(op.id)) { console.log(`   ✗ ${op.id} não completou`); fail++; break; }
    n++;
  }
  return n;
}
function runGroup(group: string) {
  let n = 0;
  for (const pass of [0, 1]) {
    for (const op of OPS.filter(o => o.group === group)) {
      if (G().opState(op.id) !== 'ready') continue;
      G().selectOp(op.id);
      G().startOp(op.id);
      tick();
      if (!done(op.id)) { console.log(`   ✗ ${op.id} não fechou`); fail++; } else n++;
      if (pass === 0) break;
    }
  }
  return n;
}
const buy = (id: string) => { G().buyPart(id); G().installPart(id); };

G().resetAll();
T(G().cash > 0, `caixa inicial R$ ${G().cash} · autodeira = ${G().selfService}`);
G().runDynoNow();
await new Promise(r => setTimeout(r, 700));
const d0 = G().dyno!;
T(!!d0 && d0.peakHp > 60, `dyno de série: ${d0?.peakHp.toFixed(0)} cv @${d0?.peakHpRpm} · ${d0?.peakTorque.toFixed(0)} N·m`);
T(!G().hasFlag('engineOut'), 'começa com o motor montado');

// ---- acesso: peça interna não entra sem desmontar, e a barreira não cobra nada
G().buyPart('turbo-gt25');
T(G().inventory.includes('turbo-gt25'), 'GT25 comprado foi para a caixa de peças');
const cash0 = G().cash;
G().installPart('piston-forgery-90');
T(!OW().pistons, 'pistão NÃO entra sem abrir o bloco');
T(G().cash === cash0, 'e a instalação barrada não cobra mão de obra');
useGame.setState({ cash: 900000 });

// ---- desmontagem completa
const opened = runOpen();
const OPEN = ['hood', 'onLift', 'wiresOut', 'batteryOut', 'wheelsFOut', 'wheelsROut', 'frontOut', 'rearOut',
  'radiatorOut', 'seats', 'cabinOut', 'trim', 'intakeTube', 'intakeManifold', 'cover', 'timingOut',
  'manifoldOut', 'header', 'oilOut', 'sump', 'downpipeOut', 'axlesOut', 'shiftOut', 'gearboxOut',
  'diffOut', 'supported', 'mountsOut', 'engineOut', 'engineOnBench', 'head', 'deck', 'pistonsOut',
  'crankOut', 'flywheelSide', 'clutchOut', 'headWork'];
T(OPEN.every(f => G().flags.includes(f)), `motor inteiro desmontado no banco (${opened} operações; faltaram: ${OPEN.filter(f => !G().hasFlag(f)).join(',') || 'ninguém'})`);

// ---- mexer no interno, agora dá
for (const id of ['cam-304-semi', 'springs-race', 'piston-forgery-90', 'rods-hbeam', 'crank-stroker-2200',
  'flywheel-light', 'gasket-ms', 'clutch-single-disc-race', 'turbo-gt25', 'header-41', 'downpipe-3in',
  'intercooler-front', 'inj-1050', 'ecu-standalone', 'diff-spool', 'axles-metric', 'gear-close',
  'susp-launch', 'weight-strip', 'wheeliebars']) buy(id);
const slotsWanted = ['cam', 'valvesprings', 'pistons', 'rods', 'crank', 'flywheel', 'headgasket', 'clutch',
  'turbo', 'header', 'downpipe', 'intercooler', 'injectors', 'ecu', 'diff', 'axles', 'gearset',
  'suspension', 'weight', 'wheeliebars'];
const lost = slotsWanted.filter(sl => !OW()[sl]);
T(lost.length === 0, `todas as ${slotsWanted.length} peças montaram (faltando: ${lost.join(',') || 'nenhuma'})`);
T(G().inventory.length === 0, 'caixa de peças vazia: nada sobrou solto');

// ---- fechar o carro
runGroup('reassembly');
T(has('ready', 'drivable', 'engineIn'), 'fechou: carro marcado como pronto e com motor montado');
const sobras = G().flags.filter(f => OPEN.includes(f));
T(sobras.length === 0, `nenhum painel fica aberto depois de remontar (sobras: ${sobras.join(',') || 'nenhuma'})`);
T(OPS.every(o => G().opState(o.id) !== 'blocked'), 'nenhuma operação ficou inalcançável');
T(G().drivable(), 'liberado pra pista');

// ---- dyno da preparação
G().setTune({ boostTargetBar: 1.4, timingDeg: 4, lambdaWot: 0.8 });
const d1 = G().runDynoSync();
T(d1.peakHp > d0.peakHp * 1.5, `preparação rendeu ${(d1.peakHp / d0.peakHp).toFixed(2)}× a potência (${d0.peakHp.toFixed(0)} → ${d1.peakHp.toFixed(0)} cv @${d1.peakHpRpm})`);
T(d1.peakTorque > d0.peakTorque * 1.4, `torque ${d0.peakTorque.toFixed(0)} → ${d1.peakTorque.toFixed(0)} N·m @${d1.peakTorqueRpm}`);
T(d1.risk < 0.6, `risco de detonação ${(d1.risk * 100).toFixed(0)}% com fundo forjado · banda ${d1.powerBand[0]}-${d1.powerBand[1]}`);

// ---- erro de principiante: muito boost sem etanol → risco sobe
G().setTune({ boostTargetBar: 2.6, timingDeg: 14, lambdaWot: 0.85 });
const dHot = G().runDynoSync();
G().setTune({ lambdaWot: 0.72, timingDeg: 4 });
G().buyPart('fuel-ethanol'); G().installPart('fuel-ethanol');
const dEth = G().runDynoSync();
T(dHot.risk > dEth.risk, `etanol + mistura rica derrubaram o risco: ${(dHot.risk * 100).toFixed(0)}% → ${(dEth.risk * 100).toFixed(0)}%`);
T(dEth.peakHp > d1.peakHp, `e ainda fez mais força: ${d1.peakHp.toFixed(0)} → ${dEth.peakHp.toFixed(0)} cv`);

// ---- corrida: resultado, caixa, recorde e desgaste
const res: RaceResult = {
  finished: true, foul: false, et: 11.4, reaction: 0.24, trapSpeedKmh: 198, topSpeedKmh: 201,
  bestRpm: 6600, shifts: 4, wheelieS: 0.2, spinS: 0.4, tiresUsedPct: 6, damage: 6,
  splits: [{ feet: 60, timeS: 1.9, speedKmh: 105 }, { feet: 330, timeS: 7.2, speedKmh: 168 }, { feet: 660, timeS: 11.4, speedKmh: 198 }],
  opponent: { name: 'Fiuza', et: 11.8, speed: 190 }, delta: 0.4, payout: 3200,
};
const cash1 = G().cash, r1 = G().races, dmg = G().damage, tr0 = G().tread;
G().applyRaceResult(res);
T(G().races === r1 + 1, 'contador de corridas subiu');
T(G().wins === 1, 'vitória registrada (delta positivo)');
T(G().cash > cash1, `prêmio pago: R$ ${cash1.toFixed(0)} → R$ ${G().cash.toFixed(0)}`);
T(G().damage > dmg, `dano acumulado no motor: ${dmg} → ${G().damage}`);
T(G().tread < tr0, `pneu gastou: ${tr0} → ${G().tread}`);
T(!!(G().best as Record<string, unknown>)[G().classId], `recorde salvo na classe ${G().classId}`);

// ---- queimada / quebra não paga
G().applyRaceResult({ ...res, foul: true, payout: 0, finished: false, damage: 100, reason: 'queimou a embreagem' });
T(G().lastResult?.finished === false, 'quebra/queimada registrada como DNQ');
G().repairEngine();
T(G().damage < 40, `reparo baixou o dano para ${G().damage}`);

// ---- dá pra reabrir o carro depois de fechar? (a garagem não pode travar)
G().startOp('openHood'); tick();
T(G().opState('openHood') === 'done' && G().hasFlag('hood'), 'reabriu o capô depois de fechar tudo');
runOpen();                       // e dá pra reabrir a trilha inteira, não só o capô
const cash2 = G().cash;
G().uninstallPart('turbo' as never);
T(G().inventory.includes('turbo-gt25') && !OW().turbo, 'com o capô aberto deu pra tirar o turbo');
G().sellPart('turbo-gt25');
T(G().cash > cash2, 'venda devolveu 60%');
void PART_BY_ID;

// ---- reset
G().resetAll();
T(G().races === 0 && !G().hasFlag('engineOut') && G().damage === 0, 'resetAll limpou tudo');
T(Object.keys(G().owned).length === 0, 'e zerou as peças do carro');

/* boot com save corrompido/velho não pode quebrar: rehidratar lixo tem que
   resultar em estado são (o merge do persist é a única defesa). */
{
  const bad = JSON.stringify({
    state: { cash: 'muitos', tune: null, owned: [1, 2], doneOps: 'x', flags: undefined, damage: NaN, best: 7 },
    version: 0,
  });
  localStorage.setItem('arrancadao3d-v1', bad);
  const st: any = useGame as any;
  let threw = '';
  try { await st.persist?.rehydrate?.(); } catch (e: any) { threw = String(e?.message); }
  const now = useGame.getState();
  T(!threw, `reidratar save corrompido não lançou (${threw || 'ok'})`);
  T(!!st.persist, 'store expõe persist.rehydrate (merge instalado)');
  T(Number.isFinite(now.cash) && now.cash > 0, `cash sobreviveu são: ${now.cash}`);
  T(!!now.tune && typeof now.tune === 'object' && 'launchControl' in now.tune, 'tune voltou completo');
  T(Array.isArray(now.doneOps) && Array.isArray(now.flags), 'doneOps/flags são arrays');
  T(!Array.isArray(now.owned) && typeof now.owned === 'object', 'owned é objeto');
  T(Number.isFinite(now.damage) && Number.isFinite(now.tread), `dano/pneu finitos: ${now.damage}/${now.tread}`);
  useGame.getState().resetAll();
}

console.log(fail ? `\n${fail} FALHA(S) NA STORE` : '\nstore ok');
if (fail) process.exit(1);
