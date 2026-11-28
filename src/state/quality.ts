import { useSyncExternalStore } from 'react';

/* ============================================================
   QUALIDADE GRÁFICA adaptativa. A janela de preview do Arena
   roda sem GPU (software GL). Reflexo em tempo real + bloom +
   shadow map juntos podem deixar tudo preto ou travar em 1 fps,
   então detectamos o contexto e caímos pra um modo leve — e o
   botão da barra de cima permite forçar na mão.
   ============================================================ */

export type GfxMode = 'alta' | 'media' | 'baixa';

export interface GfxInfo {
  ok: boolean;
  webgl2: boolean;
  renderer: string;
  software: boolean;
  mode: GfxMode;
}

function probe(): GfxInfo {
  if (typeof document === 'undefined') return { ok: false, webgl2: false, renderer: 'sem DOM', software: true, mode: 'baixa' };
  let gl: any = null;
  try {
    const c = document.createElement('canvas');
    gl = c.getContext('webgl2') ?? c.getContext('webgl') ?? c.getContext('experimental-webgl');
  } catch { gl = null; }
  // libera o contexto de sonda — navegador tem teto de contexts WebGL vivos
  try { gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.(); } catch { /* tanto faz */ }
  if (!gl) return { ok: false, webgl2: false, renderer: 'nenhum contexto WebGL', software: true, mode: 'baixa' };
  let renderer = '—';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '—');
  } catch { /* alguns navegadores bloqueiam */ }
  const software = /swiftshader|software|llvmpipe|basic render|mesa offscreen/i.test(renderer)
    || renderer === '—' && !/angle|nvidia|amd|radeon|intel|apple|adreno|mali|vivante/i.test(renderer);
  const webgl2 = typeof (gl as any).getParameter === 'function' && Number((gl as any).getParameter(0x1f02)) >= 200;
  try { const ctxLost = gl.isContextLost?.(); if (ctxLost) return { ok: false, webgl2, renderer: 'contexto perdido', software: true, mode: 'baixa' }; } catch { /* ignora */ }
  const mode: GfxMode = software ? 'baixa' : webgl2 ? 'alta' : 'media';
  return { ok: true, webgl2, renderer, software, mode };
}

/** lido pelos componentes 3D fora do ciclo do React */
export const gfx = {
  mode: 'baixa' as GfxMode,
  get high() { return this.mode === 'alta'; },
  get mid() { return this.mode !== 'baixa'; },
  get reflect() { return this.mode === 'alta'; },
  get post() { return this.mode === 'alta'; },
  get shadows() { return this.mode !== 'baixa'; },
  get dpr(): [number, number] { return this.mode === 'alta' ? [1, 1.7] : this.mode === 'media' ? [1, 1.35] : [1, 1]; },
  apply(m: GfxMode) { this.mode = m; },
};

export const gfxInfo = (() => {
  const info = probe();
  gfx.apply(info.mode);
  return () => info;
})();

/* store minúsculo: trocar a qualidade tem que REMONTAR o Canvas (as opções de
   `gl` só são lidas no mount), então todo consumidor precisa re-renderizar junto.
   Com useState local cada componente tinha um valor próprio — bug de tela preta. */
let version = 0;
const listeners = new Set<() => void>();
function subscribe(cb: () => void) { listeners.add(cb); return () => void listeners.delete(cb); }

/** estado React da qualidade: `{ info, set, mode }` — compartilhado entre App e TopBar */
export function useGfx() {
  const v = useSyncExternalStore(subscribe, () => version, () => version);
  void v;
  const info: GfxInfo = { ...gfxInfo(), mode: gfx.mode };
  const set = (m: GfxMode) => {
    if (m === gfx.mode) return;
    gfx.apply(m);
    version++;
    listeners.forEach(l => l());
  };
  return { info, set, mode: gfx.mode };
}
