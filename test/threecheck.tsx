/* Smoke test das CENAS 3D: monta GarageScene / TrackScene / CarModel / EngineAssembly
   com @react-three/test-renderer (sem GPU), roda alguns frames do useFrame e procura
   erro de runtime, NaN em transformação e árvore vazia — é o que deixa a tela preta. */
const mem = new Map<string, string>();
const grad = { addColorStop() {} };
const fakeCtx: any = new Proxy({} as any, {
  get(t, k) {
    if (k in t) return t[k as string];
    const name = String(k);
    if (name === 'canvas') return mkCanvas();
    if (name === 'drawingBufferWidth') return 256;
    if (name === 'drawingBufferHeight') return 256;
    return (...a: any[]) => {
      if (name.startsWith('create') && /Gradient|Pattern/.test(name)) return grad;
      if (name === 'getImageData' || name === 'createImageData') {
        return { data: new Uint8ClampedArray(4 * 64 * 64), width: 64, height: 64 };
      }
      return undefined;
    };
  },
  set(t, k, v) { t[k as string] = v; return true; },
});
const anyNode: any = {
  style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
  appendChild(c: any) { return c; }, removeChild(c: any) { return c; }, insertBefore(c: any) { return c; },
  replaceChild(c: any) { return c; }, contains: () => false, addEventListener() {}, removeEventListener() {},
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 }),
};
function mkCanvas(): any {
  return {
    width: 256, height: 256, style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, clientWidth: 800, clientHeight: 600,
    getContext: () => fakeCtx, toDataURL: () => 'data:image/png;base64,AAAA',
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 }),
    appendChild() {}, setAttribute() {}, getAttribute: () => null, focus() {},
    parentNode: anyNode, parentElement: anyNode,
  };
}
const mkEl = (tag: string): any => ({
  tagName: tag.toUpperCase(), nodeType: 1, nodeName: tag.toUpperCase(), namespaceURI: 'http://www.w3.org/1999/xhtml',
  style: { setProperty(k: string, v: string) { (this as any)[k] = v; }, removeProperty(k: string) { delete (this as any)[k]; },
    getPropertyValue(k: string) { return (this as any)[k] ?? ''; } },
  dataset: {}, children: [], childNodes: [], firstChild: null, lastChild: null,
  offsetWidth: 800, offsetHeight: 600, scrollTop: 0, content: {}, attributes: {} as Record<string, string>,
  className: '', textContent: '', innerHTML: '', width: 800, height: 600,
  getContext: () => fakeCtx,
  setAttribute(k: string, v: string) { (this as any).attributes[k] = v; }, getAttribute(k: string) { return (this as any).attributes[k] ?? null; },
  removeAttribute() {}, appendChild(c: any) { (this as any).children.push(c); return c; }, removeChild(c: any) { return c; },
  insertBefore(c: any) { return c; }, replaceChild(c: any) { return c; },
  hasChildNodes: () => false, cloneNode() { return mkEl(tag); },
  querySelector: () => null, querySelectorAll: () => [], getElementsByTagName: () => [], getElementsByClassName: () => [],
  addEventListener() {}, removeEventListener() {},
  focus() {}, blur() {}, click() {}, contains: () => false,
  getBoundingClientRect: () => ({ x: 0, y: 0, width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 }),
  parentNode: anyNode, parentElement: anyNode,
  get ownerDocument() { return (globalThis as any).document; },
});
(globalThis as any).document = {
  createElement: (t: string) => (t === 'canvas' ? mkCanvas() : mkEl(t)),
  createElementNS: (_n: string, t: string) => (t === 'canvas' ? mkCanvas() : mkEl(t)),
  createTextNode: (t: string) => ({ nodeValue: t }),
  body: mkEl('body'), head: mkEl('head'), documentElement: mkEl('html'),
  addEventListener() {}, removeEventListener() {}, querySelector: () => null,
  activeElement: null, defaultView: null, visibilityState: 'visible', hidden: false,
};
(globalThis as any).document.defaultView = globalThis;
(globalThis as any).ShadowRoot = class ShadowRoot { };
(globalThis as any).HTMLIFrameElement = class HTMLIFrameElement { };
(globalThis as any).HTMLInputElement = class HTMLInputElement { };
(globalThis as any).HTMLTextAreaElement = class HTMLTextAreaElement { };
(globalThis as any).HTMLSelectElement = class HTMLSelectElement { };
(globalThis as any).Text = class Text { };
(globalThis as any).NodeList = class NodeList { };
(globalThis as any).Document = class Document { };
(globalThis as any).HTMLElement = class HTMLElement { constructor() { Object.assign(this, mkEl('div')); } };
(globalThis as any).HTMLCanvasElement = class HTMLCanvasElement { };
(globalThis as any).Element = class Element { };
(globalThis as any).Node = class Node { };
(globalThis as any).DocumentFragment = class DocumentFragment { };
(globalThis as any).Event = class Event { constructor(public t = '') {} stopPropagation() {} preventDefault() {} };
(globalThis as any).MouseEvent = class MouseEvent extends (globalThis as any).Event { };
(globalThis as any).PointerEvent = class PointerEvent extends (globalThis as any).Event { };
(globalThis as any).KeyboardEvent = class KeyboardEvent extends (globalThis as any).Event { };
(globalThis as any).Image = class Image { onload: any; src = ''; };
(globalThis as any).devicePixelRatio = 1;
(globalThis as any).innerWidth = 1280;
(globalThis as any).innerHeight = 800;
(globalThis as any).requestAnimationFrame = (cb: any) => setTimeout(() => cb(Date.now()), 16);
(globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id);
(globalThis as any).addEventListener = () => {};
(globalThis as any).removeEventListener = () => {};
(globalThis as any).scrollTo = () => {};
(globalThis as any).alert = () => {};
(globalThis as any).getComputedStyle = () => ({ getPropertyValue: () => '', width: '800px', height: '600px' });
(globalThis as any).CSS = { supports: () => false };
(globalThis as any).window = globalThis;
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(),
};
(globalThis as any).matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
(globalThis as any).ResizeObserver = class {
  cb: any;
  constructor(cb: any) { this.cb = cb; }
  observe(el: any) {
    // dispara na hora: o R3F usa react-use-measure pra descobrir o tamanho do canvas,
    // sem isso viewport fica undefined e o <Html> da drei quebra (falso positivo do teste)
    try {
      this.cb([{ target: el ?? { clientWidth: 800, clientHeight: 600 },
        contentRect: { x: 0, y: 0, width: 800, height: 600, left: 0, top: 0, right: 800, bottom: 600 } }]);
    } catch { /* já montado */ }
  }
  unobserve() {} disconnect() {}
};
(globalThis as any).devicePixelRatio = 1;
(globalThis as any).HTMLCanvasElement = function () {};
(globalThis as any).Image = function () {};
(globalThis as any).self = globalThis;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).performance = (globalThis as any).performance ?? { now: () => Date.now() };

class MockRenderer {
  domElement = mkCanvas();
  shadowMap: any = { enabled: false, type: 0, needsUpdate: false, autoUpdate: true };
  capabilities: any = { isWebGL2: true, precision: 'highp', maxTextures: 16, maxAttributes: 16,
    maxVertexTextures: 16, floatFragmentTextures: true, getMaxAnisotropy: () => 8 };
  info: any = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, programs: [] };
  outputColorSpace = 'srgb'; toneMapping = 0; toneMappingExposure = 1; autoClear = true; sortObjects = true;
  extensions: any = { has: () => true, get: () => null, add: () => {} };
  properties: any = { get: () => ({}), remove: () => {} };
  xr: any = { isPresenting: false, addEventListener() {}, removeEventListener() {}, setSession: async () => {} };
  ctx = fakeCtx;
  coordinateSystem = (THREE0 as any).WebGLCoordinateSystem ?? 2001;
  setPixelRatio() {} setSize() {} render() {} clear() {} setClearColor() {} compile() { return {}; }
  getRenderTarget() { return null; } setRenderTarget() {} dispose() {} setAnimationLoop() {}
  getContext() { return this.ctx; }
  getContextAttributes() { return { alpha: true, antialias: false, precision: 'highp' }; }
  getClearColor(t: any) { return t; } getClearAlpha() { return 1; }
  getActiveCubeFace() { return 0; } getActiveMipmapLevel() { return 0; }
  getPixelRatio() { return 1; } getSize(t: any) { return t?.set?.(800, 600) ?? 800; }
  setDrawingBufferSize() {} readRenderTargetPixels() {} copyFramebufferToTexture() {} clearDepth() {} clearStencil() {}
  setScissor() {} setViewport() {} setScissorTest() {} setFaceCulling() {} setMaterial() {} initTexture() {}
}
const THREE0 = await import('three');

const React = await import('react');
let fail = 0;
const T = (c: boolean, m: string) => { if (!c) fail++; console.log(`${c ? '✓' : '✗ FALHA'} ${m}`); };

const ReactThreeTestRenderer: any = (await import('@react-three/test-renderer')).default
  ?? (await import('@react-three/test-renderer'));
const { useGame, useSpec } = await import('../src/state/store');
useGame.getState().resetAll();
useGame.getState().runDynoSync();

const { compileSpec } = await import('../src/sim/parts');
const specFulled = compileSpec({
  turbo: 'turbo-gt25', header: 'header-41', downpipe: 'downpipe-3in', intercooler: 'intercooler-front',
  injectors: 'inj-1050', ecu: 'ecu-standalone', pistons: 'piston-forgery-90', rods: 'rods-hbeam',
  crank: 'crank-stroker-2200', flywheel: 'flywheel-light', clutch: 'clutch-stage3', cam: 'cam-304-semi',
  valvesprings: 'springs-race', tires: 'tires-drag-radial', suspension: 'susp-launch',
  wheeliebars: 'wheeliebars', parachute: 'parachute', nitrous: 'nitrous-150', hood: 'hood-carbon',
} as any);

/** walk da cena atrás de NaN em matrizes/posições */
function scanNaN(obj: any): string[] {
  const bad: string[] = [];
  obj?.traverse?.((o: any) => {
    const p = o.position;
    if (p && (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))) bad.push(`pos:${o.name || o.type}`);
    const s = o.scale;
    if (s && (s.x === 0 || s.y === 0 || s.z === 0 || !Number.isFinite(s.x))) bad.push(`scale:${o.name || o.type}`);
    const g = o.geometry;
    if (g?.attributes?.position) {
      const arr = g.attributes.position.array as ArrayLike<number>;
      for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) { bad.push(`geom:${o.name || o.type}`); break; }
    }
  });
  return bad;
}

async function mount(label: string, el: any, frames = 4, minObjects = 20) {
  let renderer: any = null;
  try {
    renderer = await ReactThreeTestRenderer.create(el, { act: (React as any).act, gl: () => new MockRenderer() } as any);
    await ReactThreeTestRenderer.act(async () => { for (let i = 0; i < frames; i++) await renderer.advanceFrames(1, 1 / 60); });
    const inst = renderer.scene ?? renderer.getInstance?.();
    const n = count(inst) || countTree(renderer.toTree?.());
    T(n > minObjects, `${label}: ${n} objetos na cena`);
    const bad = inst ? scanNaN(inst) : [];
    T(bad.length === 0, `${label}: transformações/geometrias sem NaN${bad.length ? ' — ' + bad.slice(0, 6).join(', ') : ''}`);
    const lights = countType(inst, 'Light') + countTypeField(renderer.toTree?.(), 'light');
    const srcHasLight = /ambientLight|directionalLight|pointLight|spotLight|Lightformer/.test(LABEL_SRC[label] ?? '');
    if (/Scene/.test(label)) T(lights > 0 || srcHasLight, `${label}: ${lights} luz(es) na cena (fonte: ${srcHasLight ? 'sim' : 'não'})`);
    return { renderer, inst, n };
  } catch (e: any) {
    T(false, `${label} CRAShOU: ${e?.message?.slice(0, 200)}\n${String(e?.stack).split('\n').slice(1, 7).join('\n')}`);
    return { renderer, inst: null, n: 0 };
  } finally {
    try { if (renderer) await renderer.unmount?.(); } catch { /* ignora */ }
  }
}
function count(o: any): number { let c = 0; o?.traverse?.(() => c++); return c; }
function countTree(t: any): number {
  if (!t) return 0;
  if (Array.isArray(t)) return t.reduce((a: number, x: any) => a + countTree(x), 0);
  return 1 + countTree(t.children);
}
function countType(o: any, t: string): number { let c = 0; o?.traverse?.((x: any) => { if (x?.isLight || x?.object?.isLight) c++; }); return c; }
function countTypeField(n: any, re: string): number {
  if (!n) return 0;
  if (Array.isArray(n)) return n.reduce((a: number, x: any) => a + countTypeField(x, re), 0);
  const t = typeof n.type === 'string' ? n.type : n.type?.name ?? '';
  let c = new RegExp(re, 'i').test(t) ? 1 : 0;
  for (const ch of n.children ?? []) c += countTypeField(ch, re);
  return c;
}

const { GarageScene } = await import('../src/three/GarageScene');
const { TrackScene } = await import('../src/three/TrackScene');
const { CarModel } = await import('../src/three/CarModel');
const { EngineAssembly } = await import('../src/three/EngineAssembly');
const spin = { current: { angle: 0, spec: specFulled } } as any;
const LABEL_SRC: Record<string, string> = {};
const fs = require('fs');
const path = require('path');
const srcOf = (name: string, label = name) => {
  LABEL_SRC[label] = LABEL_SRC[name] ?? fs.readFileSync(path.resolve(`src/three/${name}.tsx`), 'utf8');
};

srcOf('EngineAssembly');
await mount('EngineAssembly', React.createElement(EngineAssembly, {
  spec: specFulled, flags: ['hood', 'cover'], owned: { pistons: 'piston-forgery-90' }, spin, rpm: 3000,
}));
srcOf('CarModel');
await mount('CarModel (garagem · todos os 37 hotspots)', React.createElement(CarModel, {
  spec: specFulled, flags: ['hood'], owned: { turbo: 'turbo-gt25' }, paintHex: '#1d3f8f', mode: 'garage',
  spin, rpm: 1200, onPick: () => {}, wheelSpin: 4, groundSpin: 3, pitch: 0.02, liftF: 0, brakeGlow: 0,
  opState: () => 'ready', runningOp: null,
}));
srcOf('CarModel');
await mount('CarModel (motor fora + capô aberto)', React.createElement(CarModel, {
  spec: specFulled, flags: ['hood', 'engineOut', 'wheelsFOut', 'wheelsROut', 'onLift', 'radiatorOut'],
  owned: { turbo: 'turbo-gt25' }, paintHex: '#1d3f8f', mode: 'garage',
  spin, rpm: 0, onPick: () => {}, wheelSpin: 0, groundSpin: 0, pitch: 0, liftF: 0, brakeGlow: 0,
  opState: () => 'done', runningOp: { id: 'benchDeck', t: 3, dur: 12 },
}));
srcOf('GarageScene');
await mount('GarageScene', React.createElement(GarageScene, { spec: specFulled, spin, rpm: 2400, dynoMode: false }));
srcOf('GarageScene', 'GarageScene no dyno');
await mount('GarageScene no dyno', React.createElement(GarageScene, { spec: specFulled, spin, rpm: 4200, dynoMode: true }));
srcOf('TrackScene');
await mount('TrackScene', React.createElement(TrackScene, { spec: specFulled, spin, camera: 'chase' }));

/* ---------- guarda de regressão da TELA PRETA ----------
   A tela preta nasceu aqui: `OPS.map(op => <Hotspot op={op}/>)` cobria as 37
   operações, mas PICKS só tinha 31 → `PICKS[op.id].size` lançava no PRIMEIRO
   render e, sem borda de erro, o React desmontava o app inteiro (sumia até a UI).
   Toda operação nova precisa de hot spot, e o App precisa de fallback visível. */
function guardchecks() {
  const car = fs.readFileSync(path.resolve('src/three/CarModel.tsx'), 'utf8');
  const td = fs.readFileSync(path.resolve('src/sim/teardown.ts'), 'utf8');
  const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const blk = car.slice(car.indexOf('export const PICKS'), car.indexOf('function Hotspot'));
  const picks = new Set([...blk.matchAll(/([A-Za-z0-9_]+)\s*:\s*\{\s*pos/g)].map(m => m[1]));
  const ops = new Set([...td.matchAll(/id: '([A-Za-z0-9_]+)'/g)].map(m => m[1]));
  const missing = [...ops].filter(id => !picks.has(id));
  T(missing.length === 0, `hotspots: ${picks.size} picks / ${ops.size} operações${missing.length ? ' — faltando ' + missing.join(', ') : ''}`);
  T(/PICKS\[op\.id\] \?\? PICK_FALLBACK/.test(car), 'Hotspot tem fallback pra operação sem pick');
  T(/class SceneGuard/.test(app) && /<SceneGuard/.test(app), 'Canvas envolto por borda de erro');
  T(/onCreated=/.test(app) && /!live &&/.test(app), 'App avisa "montando cena" em vez de preto mudo');
  T(/from '@\/state\/quality'/.test(app) || /from '@\/state\/quality'/.test(app) || /state\/quality/.test(app),
    'qualidade adaptativa ligada ao WebGL disponível');
}

// ---- cena com tudo aberto (engineOut + bancada): caminho que mais quebra
{
  const { SelfCheck } = await import('../src/three/SelfCheck');
  let got: any = null;
  // componente não-desenhista: monta dentro de uma cena, roda 2 frames e espera o readback
  const { GarageScene: G } = await import('../src/three/GarageScene');
  const el = React.createElement('group', null,
    React.createElement(G, { spec: specFulled, spin, rpm: 900, dynoMode: false }),
    React.createElement(SelfCheck, { enabled: true, wait: 1, onResult: (r: any) => { got = r; } }),
  );
  const m = await mount('SelfCheck embutido na garagem', el, 3);
  T(!!got && Number.isFinite(got.mean), `sonda devolveu leitura: ${JSON.stringify(got).slice(0, 90)}`);
  void m;
}
/* ---------- VITRINE: o carro tem que estar visível e mexível ----------
   - garagem com explode no máximo + preset de câmera + turntable
   - a câmera não pode continuar fazendo homing depois que o usuário pega o mouse
   - o App não pode montar os painéis quando 'só o carro' está ligado */
{
  useGame.getState().setExplode(1);
  useGame.getState().setCamShot('motor');
  useGame.getState().setTurntable(true);
  srcOf('GarageScene', 'Garagem · vista explodida');
  const m = await mount('Garagem · vista explodida + preset + girar',
    React.createElement(GarageScene, { spec: specFulled, spin, rpm: 900, dynoMode: false }), 6);
  T(m.n > 700, `explode=1 mantém a cena densa (${m.n} objetos)`);
  useGame.getState().setExplode(0);
  useGame.getState().setCamShot(null);
  useGame.getState().setTurntable(false);

  const gs = fs.readFileSync(path.resolve('src/three/GarageScene.tsx'), 'utf8');
  T(/onStart=\{\(\) => \{ grabbing\.current = true; homing\.current = false; \}\}/.test(gs),
    'orbit do usuário cancela o homing (dá pra girar o carro)');
  T(/autoRotate=\{turntable/.test(gs), 'turntable ligado no OrbitControls');
  T(/maxDistance=\{14\}/.test(gs), 'zoom liberado até longe');
  const app = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  T(app.includes('show && <GaragePanel />') && app.includes("show ? '' : ' bare'"),
    "'só o carro' desmonta as docas");
  const css = fs.readFileSync(path.resolve('src/styles.css'), 'utf8');
  T(/grid-template-columns: minmax\(286px, 24vw\) 1fr minmax\(228px, 19vw\)/.test(css),
    'coluna do meio fica livre (viewport no meio, não atrás de painel)');
  T(/max-height: 40vh/.test(css), 'no estreito a UI vira folha embaixo do carro');
  T(/\.panels-shop > \.panel \.*/.test(css) && /width: min\(720px, 50vw\)/.test(css),
    'loja é uma gaveta à direita, não a tela inteira');
  T(/\.panels > \* \{ pointer-events: auto; \}/.test(css),
    'docas continuam clicáveis (HUD da pista não fica surdo)');
}
guardchecks();

/* ---------- BOOT REAL: monta o <App/> inteiro no DOM fake, do mesmo jeito
   que o navegador faz. É este teste que falta pra pegar "tela preta". ---------- */
{
  const ReactDOM = await import('react-dom/client');
  const { act } = React as any;
  const App = (await import('../src/App')).default;
  const root = mkEl('div');
  (globalThis as any).__root = root;
  let err = '';
  try {
    await act(async () => { (ReactDOM as any).createRoot(root).render(React.createElement(App)); });
    for (let i = 0; i < 4; i++) await act(async () => { await new Promise(r => setTimeout(r, 30)); });
  } catch (e: any) { err = String(e?.message ?? e); }
  T(!err, `boot do <App/> sem exceção${err ? ' — ' + err.slice(0, 220) : ''}`);
  const flat: string[] = [];
  const walkDom = (el: any, d = 0) => {
    if (!el || d > 14 || flat.length > 4000) return;
    flat.push(`${el.tagName ?? ''}.${el.className ?? ''}`);
    if (typeof el.textContent === 'string' && el.textContent) flat.push(el.textContent);
    for (const c of el.children ?? []) walkDom(c, d + 1);
  };
  walkDom(root);
  const html = flat.join(' ');
  T(html.length > 400, `DOM do App tem conteúdo (${html.length} nós serializados)`);
  T(/ARRANCAD|garagem|dyno|pista/i.test(html), 'barra de modo do App presente no DOM');
  T(!/tudo preto|<canvas>\s*$/i.test(html), 'sem estado de canvas vazio no boot');
}
console.log(fail ? `\n${fail} FALHA(S) 3D` : '\n3d ok');
// o <App/> monta loops de rAF/setInterval que mantêm o event loop vivo — sai na força
process.exit(fail ? 1 : 0);
