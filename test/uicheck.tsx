/* Smoke test de UI: renderiza os painéis HTML (SSR) e chama os geradores de
   textura/geometria procedurais com um canvas falso. Pega undefined, hook fora de
   ordem e NaN em geometria — coisas que o tsc não vê e o preview mostra como tela preta. */
const mem = new Map<string, string>();
const fakeCtx = new Proxy({} as any, {
  get(t, k) {
    if (k in t) return t[k as string];
    return (...a: any[]) => {
      if (String(k).startsWith('create') || String(k) === 'createImageData' || String(k) === 'getImageData') {
        const data = new Uint8ClampedArray(4 * 64 * 64);
        return { addColorStop() {}, data, width: 64, height: 64,
          // gradientes devolvem objeto com addColorStop; o resto devolve ImageData-ish
          ...(String(k) === 'createLinearGradient' || String(k) === 'createRadialGradient' ? {} : {}) };
      }
      return undefined;
    };
  },
  set(t, k, v) { t[k as string] = v; return true; },
});
const mkCanvas = () => ({
  width: 256, height: 256, style: {},
  getContext: () => fakeCtx,
  toDataURL: () => 'data:image/png;base64,AAAA',
  addEventListener() {}, removeEventListener() {},
});
(globalThis as any).document = {
  createElement: (tag: string) => (tag === 'canvas' ? mkCanvas() : mkEl(tag)),
  createTextNode: (t: string) => ({ nodeValue: t }),
  createElementNS: () => mkCanvas(),
  body: { appendChild() {}, removeChild() {} },
};
const mkEl = (tag: string): any => ({
  tagName: tag.toUpperCase(), style: {}, dataset: {}, children: [], attributes: {} as Record<string, string>,
  className: '', id: '', textContent: '', innerHTML: '',
  setAttribute(k: string, v: string) { this.attributes[k] = v; },
  getAttribute(k: string) { return this.attributes[k] ?? null; },
  removeAttribute(k: string) { delete this.attributes[k]; },
  appendChild(c: any) { this.children.push(c); return c; }, removeChild(c: any) { return c; },
  insertBefore(c: any) { return c; }, addEventListener() {}, removeEventListener() {},
  focus() {}, blur() {}, click() {}, contains() { return false; },
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 100, height: 100, top: 0, left: 0, right: 100, bottom: 100 }),
});
(globalThis as any).document.documentElement = mkEl('html');
(globalThis as any).document.head = mkEl('head');

(globalThis as any).window = globalThis;
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(),
};
(globalThis as any).window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
(globalThis as any).window.devicePixelRatio = 1;
(globalThis as any).HTMLCanvasElement = function () {};
(globalThis as any).Image = function () {};
(globalThis as any).self = globalThis;

const React = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const THREE = await import('three');

let fail = 0;
const T = (c: boolean, m: string) => { if (!c) fail++; console.log(`${c ? '✓' : '✗ FALHA'} ${m}`); };

const { useGame } = await import('../src/state/store');
useGame.getState().resetAll();

// ---------- texturas e geometria procedurais ----------
const lib = await import('@/three/lib');
for (const [name, fn] of Object.entries(lib)) {
  if (/texture|Texture/i.test(name) && typeof fn === 'function') {
    try {
      const r = (fn as any)(undefined as any);
      T(!!r, `textura procedural ${name}() construiu`);
    } catch (e: any) { T(false, `textura ${name}: ${e.message}`); }
  }
}
try {
  const g = lib.tubeFrom ? lib.tubeFrom([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.4, 0.2, 0), new THREE.Vector3(0.8, 0, 0.2)] as any, 0.05, 12) : null;
  const pos = g?.attributes?.position;
  const nan = pos ? Array.from(pos.array as any).filter((x: number) => !Number.isFinite(x)).length : 0;
  T(!g || nan === 0, `tubeFrom gerou ${pos ? pos.count : 0} vértices sem NaN`);
} catch (e: any) { T(false, `tubeFrom: ${e.message}`); }
try {
  const prof: [number, number][] = [[0, 0], [0.2, 0], [0.2, 0.1], [0, 0.1]];
  const g2 = lib.extrudeProfile ? lib.extrudeProfile(prof, 0.5) : null;
  const p2 = g2?.attributes?.position;
  const nan2 = p2 ? Array.from(p2.array as any).filter((x: number) => !Number.isFinite(x)).length : 0;
  T(!g2 || nan2 === 0, `extrudeProfile gerou ${p2 ? p2.count : 0} vértices sem NaN`);
} catch (e: any) { T(false, `extrudeProfile: ${e.message}`); }

// ---------- painéis HTML ----------
const panels: [string, () => any][] = [];
const { TrackHUD } = await import('../src/ui/TrackHUD');
const { GaragePanel, SpecCard } = await import('../src/ui/GaragePanel');
const { DynoPanel } = await import('../src/ui/DynoPanel');
const { Shop } = await import('../src/ui/Shop');
const bits = await import('../src/ui/bits');

for (const [name, El] of [['TrackHUD', TrackHUD], ['GaragePanel', GaragePanel], ['DynoPanel', DynoPanel], ['Shop', Shop]] as [string, any][]) {
  try {
    const html = renderToStaticMarkup(React.createElement(El));
    T(html.length > 400, `${name} renderizou (${html.length} chars de markup)`);
    T(!/NaN|undefined/.test(html.replace(/undefined\?\?/g, '')) || !/NaN/.test(html), `${name} sem NaN no HTML`);
  } catch (e: any) {
    T(false, `${name} CRASROU: ${e.message}`);
  }
}
try {
  // (o hook useSpec() não pode ser chamado fora de componente — renderiza direto)
  const html = renderToStaticMarkup(React.createElement(SpecCard));
  T(html.length > 400, `SpecCard renderizou (${html.length} chars)`);
  T(/Ficha do motor/.test(html), 'SpecCard mostra a ficha do motor');
} catch (e: any) { T(false, `SpecCard: ${e.message}`); }
void panels;

// ---------- bits isolados ----------
for (const [name, props] of [
  ['Bar', { v: 3, max: 10, label: 'x', tone: 'ok', unit: '%', w: '100%' }],
  ['Stat', { k: 'a', v: 'b', tone: 'good' }],
  ['Slider', { label: 's', value: 1, min: 0, max: 2, step: 0.1, onChange() {}, unit: '', digits: 2 }],
  ['Toggle', { on: true, onChange() {}, children: 't' }],
  ['Btn', { onClick() {}, kind: 'primary', children: 'b' }],
  ['Gauge', { rpm: 4200, redline: 6600, revLimit: 6800, gear: 3 }],
  ['Tree', { bulbs: [2, 1, 0], green: true, red: false }],
  ['DynoChart', { points: [], redline: 6600 }],
] as [string, any][]) {
  try {
    const C = (bits as any)[name];
    T(!!C && renderToStaticMarkup(React.createElement(C, props)).length > 10, `bits.${name} ok`);
  } catch (e: any) { T(false, `bits.${name}: ${e.message}`); }
}

// ---------- DynoChart com resultado real ----------
try {
  useGame.getState().runDynoSync();
  const d = useGame.getState().dyno!;
  const html = renderToStaticMarkup(React.createElement((bits as any).DynoChart, { points: d.points, redline: useGame.getState().dyno ? 6800 : 6600 }));
  const paths = (html.match(/<path/g) || []).length;
  T(paths >= 2, `DynoChart com dados: ${paths} paths, pico ${d.peakHp.toFixed(0)} cv`);
  T(!/NaN/.test(html), 'DynoChart sem NaN nas paths');
} catch (e: any) { T(false, `DynoChart: ${e.message}`); }

// ---------- estado de corrida de ponta a ponta (sim → HUD) ----------
try {
  const { configureRun, stageTree, stepSim, bus, readInput } = await import('../src/state/race');
  const st = useGame.getState();
  configureRun(st.owned ? (await import('../src/sim/parts')).compileSpec(st.owned as any) : null as any, st.tune, st.ambient, { name: 'teste', et: 12, speedKmh: 190 });
  T(!!bus.sim, 'configureRun criou o simulador');
  stageTree();
  let n = 0;
  let doneRun = false;
  while (n++ < 60 * 26 && !doneRun) {
    bus.input.throttle = 1;
    doneRun = stepSim(1 / 60).done;
  }
  const f = bus.frame!;
  T(!!f, `HUD recebeu frame (kmh ${f.kmh.toFixed(1)} · marcha ${f.gear} · embreagem ${f.clutchHeat.toFixed(0)})`);
  T(Number.isFinite(f.kmh) && Number.isFinite(f.rpm) && Number.isFinite(f.feet), 'telemetria sem NaN');
  T(doneRun, 'corrida terminou sozinha no passo de 60 Hz');
  const html = renderToStaticMarkup(React.createElement(TrackHUD));
  T(!/NaN/.test(html), 'TrackHUD sem NaN depois de uma corrida completa');
  void readInput;
} catch (e: any) { T(false, `fluxo de corrida: ${e.message}`); }

// ---------- módulos 3D: import sem crash + exportações presentes ----------
const specs: [string, Promise<any>, string[]][] = [
  ['three/lib', import('@/three/lib'), ['MAT', 'PaintMaterial', 'StudioEnv', 'NightEnv', 'tubeFrom', 'extrudeProfile', 'makeAsphaltTexture']],
  ['three/CarModel', import('@/three/CarModel'), ['CarModel']],
  ['three/EngineAssembly', import('@/three/EngineAssembly'), ['EngineAssembly', 'BORE']],
  ['three/GarageScene', import('@/three/GarageScene'), ['GarageScene']],
  ['three/TrackScene', import('@/three/TrackScene'), ['TrackScene']],
];
for (const [name, pr, names] of specs) {
  try {
    const m: any = await pr;
    const missing = names.filter(n => m[n] === undefined);
    if (m.BORE) {
      const b = m.BORE as { r: number; stroke: number; rod: number; spacing: number };
      const okDims = b.r > 0.02 && b.r < 0.08 && b.stroke > 0.05 && b.stroke < 0.14 && b.rod > b.stroke / 2;
      T(okDims, `BORE do motor coerente: Ø${(b.r * 2000).toFixed(1)} mm · curso ${(b.stroke * 1000).toFixed(1)} mm · biela ${(b.rod * 1000).toFixed(0)} mm`);
    }
    T(missing.length === 0, `${name} importa e exporta ${names.length} itens${missing.length ? ' — faltando: ' + missing.join(',') : ''}`);
  } catch (e: any) { T(false, `${name} não importa: ${e.message}`); }
}

console.log(fail ? `\n${fail} FALHA(S) DE UI` : '\nui ok');
if (fail) process.exit(1);
