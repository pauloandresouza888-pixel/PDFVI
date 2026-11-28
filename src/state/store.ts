import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { DynoResult, EngineSpec, PartSlot, RaceResult, Tune, Ambient } from '@/sim/types';
import { CAR_BASE, PARTS, PART_BY_ID, compileSpec } from '@/sim/parts';
import { OP_BY_ID, OPS, laborCost, type OpDef } from '@/sim/teardown';
import { runDyno } from '@/sim/engine';
import { CAR_CLASSES, rollAmbient } from '@/sim/drag';

/* ============================================================
   ESTADO DO JOGO
   dinheiro · peças compradas · caixa de peças fora do carro ·
   operações de desmontagem feitas · flags derivadas · ajuste do ECU ·
   saúde do motor · tread dos pneus · recordes por categoria
   ============================================================ */

const NOT_DRIVABLE = ['engineOut', 'gearboxOut', 'axlesOut', 'wheelsROut', 'wheelsFOut',
  'batteryOut', 'radiatorOut', 'oilOut', 'mountsOut', 'shiftOut', 'sump'];

const ACCESS_ALIASES: Record<string, string[]> = {
  wheelsR: ['wheelsROut'], wheelsF: ['wheelsFOut'], bumperF: ['frontOut'],
  intakeManifold: ['manifoldOut', 'intakeManifold'], header: ['header', 'downpipeOut'],
  deck: ['deck', 'head'], engineOnBench: ['engineOnBench', 'engineOut'],
  trunk: ['trunk', 'rearOut'], seats: ['seats', 'cabinOut'],
};

export type Mode = 'garage' | 'dyno' | 'shop' | 'track' | 'setup';

export interface BestEntry { et: number; speed: number; ts: number }

interface GameState {
  cash: number;
  selfService: boolean;
  owned: Partial<Record<PartSlot, string>>;
  inventory: string[];
  doneOps: string[];
  flags: string[];
  damage: number;
  tread: number;
  nitrousPct: number;
  paint: string;
  mode: Mode;
  camera: 'chase' | 'hood' | 'trackside' | 'free';
  setCamera: (c: 'chase' | 'hood' | 'trackside' | 'free') => void;

  /* --- enquadramento da garagem: o 3D é o prato principal --- */
  showPanels: boolean;
  turntable: boolean;
  explode: number;
  camShot: string | null;
  togglePanels: () => void;
  setTurntable: (v: boolean) => void;
  setExplode: (v: number) => void;
  setCamShot: (v: string | null) => void;
  selectedOp: string | null;
  runningOp: { id: string; t: number; dur: number } | null;
  tune: Tune;
  ambient: Ambient;
  classId: string;
  dyno: DynoResult | null;
  dynoRunning: boolean;
  lastResult: RaceResult | null;
  best: Record<string, BestEntry>;
  races: number;
  wins: number;
  log: { t: number; msg: string; kind: 'info' | 'warn' | 'good' | 'bad' }[];
  toast: string | null;
  mute: boolean;
  setMute: (v: boolean) => void;

  // derived helpers
  hasFlag: (f: string) => boolean;
  canAccess: (acc?: string[]) => boolean;
  drivable: () => boolean;
  opState: (id: string) => 'done' | 'ready' | 'blocked';

  // actions
  setMode: (m: Mode) => void;
  selectOp: (id: string | null) => void;
  startOp: (id: string) => void;
  tickOp: (dt: number) => void;
  buyPart: (partId: string) => void;
  sellPart: (partId: string) => void;
  installPart: (partId: string) => void;
  uninstallPart: (slot: PartSlot) => void;
  setPaint: (id: string) => void;
  setTune: (patch: Partial<Tune>) => void;
  setClass: (id: string) => void;
  setSelfService: (v: boolean) => void;
  runDynoNow: () => void;
  /** versão síncrona, pra teste e pra cálculo instantâneo de classe/entry */
  runDynoSync: () => DynoResult;
  applyRaceResult: (r: RaceResult) => void;
  repairEngine: () => void;
  resetAll: () => void;
  pushLog: (msg: string, kind?: 'info' | 'warn' | 'good' | 'bad') => void;
}

const DEFAULT_TUNE: Tune = {
  boostTargetBar: 0.9, timingDeg: 0, lambdaWot: 0.85, revLimit: 6800,
  shiftAuto: true, autoShiftRpm: 6400, transBrake: false,
  throttleControl: 'full', preloadPct: 40, launchRpm: 3200,
    launchControl: true,
};

function computeFlags(doneOps: string[]) {
  const flags = new Set<string>();
  for (const id of doneOps) {
    const op = OP_BY_ID.get(id);
    if (!op) continue;
    op.sets?.forEach(f => flags.add(f));
    op.clears?.forEach(f => flags.delete(f));
  }
  return [...flags];
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      cash: 6500,
      selfService: true,
      owned: {},
      inventory: [],
      doneOps: [],
      flags: [],
      damage: 0,
      tread: 100,
      nitrousPct: 100,
      paint: 'azul-metálico',
      mode: 'garage',
      camera: 'chase',
      setCamera: c => set({ camera: c }),
      showPanels: true,
      turntable: false,
      explode: 0,
      camShot: null,
      togglePanels: () => set(v => ({ showPanels: !v.showPanels })),
      setTurntable: v => set({ turntable: v }),
      setExplode: v => set({ explode: Math.max(0, Math.min(1, v)) }),
      setCamShot: v => set({ camShot: v }),
      selectedOp: null,
      runningOp: null,
      tune: { ...DEFAULT_TUNE },
      ambient: rollAmbient(0.42),
      classId: 'turbo-c',
      dyno: null,
      dynoRunning: false,
      lastResult: null,
      best: {},
      races: 0,
      wins: 0,
      log: [],
      toast: null,
      mute: false,
      setMute: v => set({ mute: v }),

      hasFlag: f => get().flags.includes(f),
      canAccess: acc => {
        if (!acc || acc.length === 0) return true;
        const fl = get().flags;
        return acc.every(a => fl.includes(a) || (ACCESS_ALIASES[a] ?? []).some(x => fl.includes(x)));
      },
      drivable: () => {
        const fl = get().flags;
        if (fl.some(f => NOT_DRIVABLE.includes(f))) return false;
        const s = get().owned;
        return !!s && !fl.includes('engineOut');
      },
      opState: (id: string) => {
        const { doneOps, flags } = get();
        const op = OP_BY_ID.get(id);
        if (!op) return 'blocked';
        if (!op.requires.every(r => doneOps.includes(r))) return 'blocked';
        // Um serviço não fica "feito" pra sempre: se o efeito dele foi desfeito por
        // outra operação (fechei o capô, tirei o carro do elevador), ele volta a ficar
        // disponível. Sem isso a garagem travava depois de remontar o carro inteiro.
        const inEffect = (op.sets ?? []).length > 0 && (op.sets ?? []).every(f => flags.includes(f));
        if (doneOps.includes(id) && inEffect) return 'done';
        return 'ready';
      },

      setMode: m => set({ mode: m }),
      selectOp: id => set({ selectedOp: id }),

      startOp: id => {
        const st = get();
        const op = OP_BY_ID.get(id);
        if (!op) return;
        if (st.runningOp) return;
        if (st.opState(id) === 'done') return;
        if (!op.requires.every(r => st.doneOps.includes(r))) {
          st.pushLog(`Falta: ${op.requires.filter(r => !st.doneOps.includes(r)).map(r => OP_BY_ID.get(r)?.label ?? r).join(', ')}`, 'warn');
          return;
        }
        const cost = laborCost(op.minutes, st.selfService);
        if (cost > st.cash) { st.pushLog('Dinheiro insuficiente para a mão de obra', 'bad'); return; }
        set({ runningOp: { id, t: 0, dur: opDurationFor(op) }, cash: st.cash - cost });
      },

      tickOp: dt => {
        const st = get();
        const r = st.runningOp;
        if (!r) return;
        const t = r.t + dt;
        if (t < r.dur) { set({ runningOp: { ...r, t } }); return; }
        const op = OP_BY_ID.get(r.id)!;
        // move pro fim da lista: o replay de flags é ordenado, então refazer um
        // serviço precisa valer mais que o fechamento que tinha desfeito ele
        const doneOps = [...st.doneOps.filter(x => x !== r.id), r.id];
        const flags = computeFlags(doneOps);
        const selfMiss = st.selfService && Math.random() < 0.05 ? 180 : 0;
        set({
          runningOp: null, doneOps, flags, selectedOp: null,
          cash: st.cash - selfMiss,
        });
        st.pushLog(
          selfMiss ? `${op.label}: você rascunhou a rosca e perdeu ${selfMiss} minutos refazendo`
            : `Concluído: ${op.label}`,
          selfMiss ? 'warn' : 'good',
        );
      },

      buyPart: partId => {
        const st = get();
        const p = PART_BY_ID.get(partId);
        if (!p) return;
        if (st.owned[p.slot] === p.id) { st.pushLog('Essa peça já está no carro', 'warn'); return; }
        if (st.inventory.includes(p.id)) { st.pushLog('Já está na sua caixa de peças', 'warn'); return; }
        if (p.price > st.cash) { st.pushLog(`Faltam R$ ${(p.price - st.cash).toLocaleString('pt-BR')}`, 'bad'); return; }
        set({ cash: st.cash - p.price, inventory: [...st.inventory, p.id] });
        st.pushLog(`Comprado: ${p.name}`, 'good');
      },

      sellPart: partId => {
        const st = get();
        const p = PART_BY_ID.get(partId);
        if (!p) return;
        set({
          inventory: st.inventory.filter(i => i !== partId),
          cash: st.cash + Math.round(p.price * 0.6),
          owned: Object.fromEntries(Object.entries(st.owned).filter(([, v]) => v !== partId)),
        });
        st.pushLog(`Vendido (60%): ${p.name}`, 'info');
      },

      installPart: partId => {
        const st = get();
        const p = PART_BY_ID.get(partId);
        if (!p) return;
        if (!st.canAccess(p.access)) {
          st.pushLog(`Preciso desmontar: ${(p.access ?? []).map(a => labelFor(a)).join(' + ')}`, 'warn');
          return;
        }
        const cost = laborCost(p.installMinutes, st.selfService);
        if (cost > st.cash) { st.pushLog('Sem dinheiro para a mão de obra', 'bad'); return; }
        const owned = { ...st.owned, [p.slot]: p.id } as Partial<Record<PartSlot, string>>;
        set({
          owned, cash: st.cash - cost,
          inventory: st.inventory.filter(i => i !== partId),
          dyno: null,
        });
        st.pushLog(`Instalado: ${p.name}`, 'good');
      },

      uninstallPart: slot => {
        const st = get();
        const id = st.owned[slot];
        if (!id) return;
        const p = PART_BY_ID.get(id)!;
        if (!st.canAccess(p.access)) {
          st.pushLog(`Para tirar, preciso de acesso: ${(p.access ?? []).map(labelFor).join(' + ')}`, 'warn');
          return;
        }
        const owned = { ...st.owned } as Partial<Record<PartSlot, string>>;
        delete owned[slot];
        set({ owned, inventory: [...st.inventory, id], dyno: null });
        st.pushLog(`Removido do carro e posto na caixa: ${p.name}`, 'info');
      },

      setPaint: id => set({ paint: id }),
      setTune: patch => set(s => ({ tune: { ...s.tune, ...patch }, dyno: null })),
      setClass: id => set({ classId: id }),
      setSelfService: v => set({ selfService: v }),

      runDynoNow: () => {
        if (get().dynoRunning) return;
        set({ dynoRunning: true });
        // pequeno atraso pra dar sensação de bancada rodando. LEMBRAR de reler o
        // estado dentro do timeout: senão o resultado é do acerto ANTERIOR ao clique.
        setTimeout(() => {
          const st = get();
          const spec = specWithHealth(st);
          const d = runDyno(spec, st.tune, st.ambient);
          set({ dyno: d, dynoRunning: false });
          if (d.risk > 0.55) {
            st.pushLog(`Bancada: ${(d.risk * 100).toFixed(0)}% de risco de detonação — forje o fundo ou alivia o ponto`, 'bad');
            set({ damage: Math.min(100, get().damage + d.risk * 9) });
          }
        }, 520);
      },

      runDynoSync: () => {
        const st = get();
        const d = runDyno(specWithHealth(st), st.tune, st.ambient);
        set({ dyno: d });
        return d;
      },

      applyRaceResult: r => {
        const st = get();
        const won = r.payout > 2400;
        const best = { ...st.best };
        if (r.finished && (!best[st.classId] || r.et < best[st.classId].et)) {
          best[st.classId] = { et: r.et, speed: r.trapSpeedKmh, ts: Date.now() };
        }
        set({
          cash: st.cash + r.payout,
          lastResult: r,
          damage: Math.min(100, st.damage + r.damage),
          tread: Math.max(8, st.tread - r.tiresUsedPct * 0.55),
          races: st.races + 1,
          wins: st.wins + (won ? 1 : 0),
          best,
          mode: 'track',
        });
        if (r.finished) st.pushLog(`ET ${r.et.toFixed(3)} s · ${r.trapSpeedKmh.toFixed(1)} km/h · +R$ ${r.payout}`, won ? 'good' : 'info');
        else st.pushLog(r.reason ?? 'Corrida não completada', 'bad');
      },

      repairEngine: () => {
        const st = get();
        const cost = Math.round(900 + st.damage * 62);
        if (st.cash < cost) { st.pushLog(`Conserto custa R$ ${cost.toLocaleString('pt-BR')}`, 'bad'); return; }
        set({ cash: st.cash - cost, damage: Math.max(0, st.damage > 60 ? 18 : 0), tread: Math.min(100, st.tread + 30) });
        st.pushLog('Motor reaberto na bancada: bronzinas, junta do cabeçote e retentores novos', 'good');
      },

      resetAll: () => set({
        cash: 6500, owned: {}, inventory: [], doneOps: [], flags: [], damage: 0, tread: 100,
        nitrousPct: 100, tune: { ...DEFAULT_TUNE }, dyno: null, lastResult: null, best: {},
        races: 0, wins: 0, mode: 'garage', log: [],
      }),

      pushLog: (msg, kind = 'info') => set(s => ({
        log: [{ t: Date.now(), msg, kind }, ...s.log].slice(0, 60),
        toast: msg,
      })),
    }),
    {
      name: 'arrancadao3d-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: s => ({
        cash: s.cash, owned: s.owned, inventory: s.inventory, doneOps: s.doneOps,
        flags: s.flags, damage: s.damage, tread: s.tread, paint: s.paint, tune: s.tune,
        classId: s.classId, best: s.best, races: s.races, wins: s.wins, selfService: s.selfService,
      }),
      /* Save de sessão antiga nunca pode derrubar o boot: valida tipo por tipo e
         completa o que faltar com o estado inicial. Sem isso um localStorage
         velho = tela preta no navegador do jogador. */
      merge: (persisted: unknown, current: unknown): GameState => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        const c = current as GameState;
        const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
        const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
        const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
        const list = <T,>(v: unknown, d: T[]) => (Array.isArray(v) ? (v as T[]) : d);
        const obj = <T,>(v: unknown, d: T): T =>
          (v && typeof v === 'object' && !Array.isArray(v) ? ({ ...(d as object), ...(v as object) } as T) : d);
        return {
          ...c,
          cash: num(p.cash, c.cash),
          damage: num(p.damage, c.damage),
          tread: num(p.tread, c.tread),
          races: num(p.races, c.races),
          wins: num(p.wins, c.wins),
          paint: str(p.paint, c.paint),
          classId: str(p.classId, c.classId),
          selfService: bool(p.selfService, c.selfService),
          owned: obj(p.owned, c.owned),
          tune: obj(p.tune, c.tune),
          best: obj(p.best, c.best),
          inventory: list(p.inventory, c.inventory),
          doneOps: list(p.doneOps, c.doneOps),
          flags: list(p.flags, c.flags),
        };
      },
    },
  ),
);

function opDurationFor(op: OpDef) {
  const st = useGame.getState();
  const base = 0.7 + (op.minutes / 60) * (st.selfService ? 1.5 : 1.1);
  return Math.min(6.5, base);
}

function labelFor(flag: string) {
  const byFlag = OPS.find(o => o.sets?.includes(flag));
  if (byFlag) return byFlag.label.toLowerCase();
  const map: Record<string, string> = {
    wheelsR: 'rodas traseiras fora', wheelsF: 'rodas dianteiras fora',
    bumperF: 'parachoque dianteiro fora', trunk: 'porta-malas aberto',
    deck: 'bloco aberto', head: 'cabeçote fora', sump: 'cárter fora',
    flywheelSide: 'lado do volante', engineOnBench: 'motor no banco de trabalho',
    engineOut: 'motor fora do carro', onLift: 'carro no elevador', hood: 'capô aberto',
    header: 'coletor de escapamento fora', intakeManifold: 'coletor de admissão fora',
    seats: 'bancos fora', axlesOut: 'semieixos fora',
  };
  return map[flag] ?? flag;
}

/** spec final com penalidade de saúde do motor (detonação e falta de manutenção) */
export function specWithHealth(s: { owned: Partial<Record<PartSlot, string>>; damage: number }): EngineSpec {
  const spec = compileSpec(s.owned as Record<string, string | undefined>);
  const wear = Math.max(0, s.damage) / 100;
  spec.strengthBar *= 1 - wear * 0.34;
  spec.compressionRatio -= wear * 0.25;
  spec.headFlowPct -= wear * 8;
  spec.clutchCapacityNm *= 1 - wear * 0.18;
  return spec;
}

export function useSpec(): EngineSpec {
  const owned = useGame(s => s.owned);
  const damage = useGame(s => s.damage);
  return compileSpecWithDamage(owned, damage);
}

function compileSpecWithDamage(owned: Partial<Record<PartSlot, string>>, damage: number) {
  return specWithHealth({ owned, damage });
}

/** peças disponíveis no catálogo separadas por categoria, com estado de compra/instalação */
export function shopGroups() {
  const groups: { key: string; title: string; slots: PartSlot[] }[] = [
    { key: 'intake', title: 'Indução & turbo', slots: ['airfilter', 'intake', 'throttle', 'manifold', 'turbo', 'intercooler', 'wastegate'] },
    { key: 'exhaust', title: 'Escapamento', slots: ['header', 'downpipe', 'exhaust'] },
    { key: 'internals', title: 'Dentro do motor', slots: ['pistons', 'rods', 'crank', 'cam', 'valvesprings', 'headgasket', 'flywheel'] },
    { key: 'fuel', title: 'Combustível & ignição', slots: ['injectors', 'fuelpump', 'regulator', 'fuel', 'ecu', 'plugs', 'coil', 'nitrous'] },
    { key: 'drive', title: 'Transmissão', slots: ['clutch', 'transbrake', 'gearset', 'diff', 'axles'] },
    { key: 'chassis', title: 'Chassi, pneu e peso', slots: ['tires', 'wheels', 'suspension', 'weight', 'wheeliebars', 'parachute', 'hood', 'bumperF', 'battery'] },
  ];
  return groups.map(g => ({
    ...g,
    items: g.slots.flatMap(sl => PARTS.filter(p => p.slot === sl)),
  }));
}

export { CAR_BASE, CAR_CLASSES };
