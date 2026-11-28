import * as THREE from 'three';
import { useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';

/* ============================================================
   Utilitários 3D 100% procedurais — nenhum arquivo externo é
   baixado: texturas vêm de <canvas>, reflexos vêm de Lightformers.
   ============================================================ */

export const damp = (cur: number, tgt: number, lambda: number, dt: number) =>
  THREE.MathUtils.damp(cur, tgt, lambda, dt);

export const damp3 = (v: THREE.Vector3, t: THREE.Vector3, lambda: number, dt: number) => {
  v.x = THREE.MathUtils.damp(v.x, t.x, lambda, dt);
  v.y = THREE.MathUtils.damp(v.y, t.y, lambda, dt);
  v.z = THREE.MathUtils.damp(v.z, t.z, lambda, dt);
  return v;
};

function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

function noiseFill(g: CanvasRenderingContext2D, size: number, amount: number, base: number) {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    const v = Math.max(0, Math.min(255, base + n));
    d[i] = v; d[i + 1] = v * 0.985; d[i + 2] = v * 0.96; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

/** Asfalto de pista de arrancada: agregado miúdo, manchas de borracha, linha branca. */
export function makeAsphaltTexture(prep = true) {
  const size = 1024;
  const { c, g } = makeCanvas(size);
  g.fillStyle = prep ? '#26282c' : '#3a3c40';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 26000; i++) {
    const v = 40 + Math.random() * 120;
    g.fillStyle = `rgba(${v},${v},${v * 0.94},${0.12 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2.6, 1 + Math.random() * 2.6);
  }
  // borracha de queima em faixas
  for (let i = 0; i < 44; i++) {
    const y = Math.random() * size;
    g.fillStyle = `rgba(9,9,10,${0.05 + Math.random() * 0.14})`;
    g.fillRect(0, y, size, 4 + Math.random() * 26);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Roughness map: faz o asfalto ter brilho irregular molhado/seco. */
export function makeAsphaltRough() {
  const size = 512;
  const { c, g } = makeCanvas(size);
  noiseFill(g, size, 120, 190);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.35})`;
    g.beginPath();
    g.arc(Math.random() * size, Math.random() * size, 4 + Math.random() * 34, 0, 7);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Piso de garagem: concreto polido com juntas e manchas de óleo. */
export function makeConcreteTexture() {
  const size = 1024;
  const { c, g } = makeCanvas(size);
  g.fillStyle = '#7d8085';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 16000; i++) {
    const v = 110 + Math.random() * 70;
    g.fillStyle = `rgba(${v},${v},${v + 4},0.25)`;
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(30,30,32,${0.1 + Math.random() * 0.2})`;
    g.beginPath();
    g.ellipse(Math.random() * size, Math.random() * size, 40 + Math.random() * 130, 26 + Math.random() * 90, Math.random() * 3, 0, 7);
    g.fill();
  }
  g.strokeStyle = 'rgba(40,42,46,0.55)';
  g.lineWidth = 4;
  for (let i = 1; i < 4; i++) {
    g.beginPath(); g.moveTo((size / 4) * i, 0); g.lineTo((size / 4) * i, size); g.stroke();
    g.beginPath(); g.moveTo(0, (size / 4) * i); g.lineTo(size, (size / 4) * i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Sprite de fumaça (pneus / escapamento), radial suave. */
export function makeSmokeTexture() {
  const size = 256;
  const { c, g } = makeCanvas(size);
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,0.92)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.36)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Letreiro pintado no chão / placas, desenhado em canvas. */
export function makeDecalTexture(text: string, opts: {
  color?: string; bg?: string; w?: number; h?: number; font?: string; opacity?: number;
} = {}) {
  const w = opts.w ?? 1024, h = opts.h ?? 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = opts.color ?? '#f4f6f8';
  g.globalAlpha = opts.opacity ?? 1;
  g.font = `900 ${Math.floor(h * 0.62)}px ${opts.font ?? 'system-ui, "Arial Black", Impact, sans-serif'}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Malha de grade/colmeia para parachoque e intercooler. */
export function makeMeshTexture() {
  const size = 128;
  const { c, g } = makeCanvas(size);
  g.fillStyle = '#05060a';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = '#2f3540';
  g.lineWidth = 9;
  for (let i = -size; i < size * 2; i += 18) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + size, size); g.stroke();
    g.beginPath(); g.moveTo(i, size); g.lineTo(i + size, 0); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------------- materiais reutilizáveis ---------------- */

export const MAT = {
  tire: { color: '#111316', roughness: 0.92, metalness: 0.02, clearcoat: 0.08 },
  chrome: { color: '#e8ecf2', roughness: 0.08, metalness: 1 },
  alloy: { color: '#8d949e', roughness: 0.3, metalness: 0.95 },
  steel: { color: '#6a707a', roughness: 0.44, metalness: 0.85 },
  castAlu: { color: '#9aa1aa', roughness: 0.62, metalness: 0.72 },
  iron: { color: '#3e4249', roughness: 0.7, metalness: 0.5 },
  paintedMetal: { roughness: 0.28, metalness: 0.88, clearcoat: 1, clearcoatRoughness: 0.08 },
  hose: { color: '#15171b', roughness: 0.72, metalness: 0.1 },
  glass: { color: '#0a1014', roughness: 0.05, metalness: 0, transmission: 0.82, thickness: 0.4, ior: 1.5, transparent: true, opacity: 0.55 },
  gold: { color: '#c9a227', roughness: 0.25, metalness: 1 },
  copper: { color: '#b5651d', roughness: 0.35, metalness: 1 },
  hotInconel: { color: '#8a6f4a', roughness: 0.4, metalness: 0.9 },
} as const;

export function PaintMaterial({ hex, metalness = 0.9, roughness = 0.26, ...rest }:
  { hex: string; metalness?: number; roughness?: number } & Record<string, unknown>) {
  return (
    <meshPhysicalMaterial
      color={hex} metalness={metalness} roughness={roughness}
      clearcoat={1} clearcoatRoughness={0.06} envMapIntensity={1.35}
      reflectivity={0.62} {...rest}
    />
  );
}

/* ---------------- iluminação / ambiente ---------------- */

export function StudioEnv({ intensity = 1 }: { intensity?: number }) {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#05070a']} />
      <Lightformer form="rect" intensity={4.2 * intensity} color="#e8f0ff" position={[0, 5.2, -2]} scale={[9, 2.2, 1]} />
      <Lightformer form="rect" intensity={2.6 * intensity} color="#ffd7a8" position={[-5.5, 3, 1]} rotation-y={Math.PI / 2} scale={[6, 1.4, 1]} />
      <Lightformer form="rect" intensity={2.2 * intensity} color="#a8c8ff" position={[5.5, 3.4, 1.5]} rotation-y={-Math.PI / 2} scale={[6, 1.2, 1]} />
      <Lightformer form="rect" intensity={1.4 * intensity} color="#ffffff" position={[0, 2.2, 5]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} />
      <Lightformer form="circle" intensity={3 * intensity} color="#fff3d0" position={[2.4, 4.4, -3.4]} scale={[1.6, 1.6, 1]} />
    </Environment>
  );
}

export function NightEnv({ intensity = 1 }: { intensity?: number }) {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#04060b']} />
      <Lightformer form="rect" intensity={2.6 * intensity} color="#ffb257" position={[-6, 5.5, -14]} scale={[3, 1.4, 1]} />
      <Lightformer form="rect" intensity={2.6 * intensity} color="#ffb257" position={[6, 5.5, 12]} scale={[3, 1.4, 1]} />
      <Lightformer form="rect" intensity={1.5 * intensity} color="#4c7bd6" position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} />
      <Lightformer form="rect" intensity={2.1 * intensity} color="#ff2d55" position={[0, 2.4, -9]} scale={[5, 0.5, 1]} />
      <Lightformer form="rect" intensity={0.6 * intensity} color="#0d1420" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
    </Environment>
  );
}

/* ---------------- geometria assistida ---------------- */

/** Tubo ao longo de pontos (linhas de combustível, escapamento, mangueiras). */
export function tubeFrom(points: [number, number, number][], radius: number, tubular = 14, radial = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', 0.28);
  return new THREE.TubeGeometry(curve, Math.max(12, points.length * 9), radius, radial, closed);
}

/** Silhueta lateral (perfil) extrudada — usada para a carroceria. */
export function extrudeProfile(
  pts: [number, number][], depth: number,
  bevel = 0.055, bevelSeg = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelOffset: -bevel * 0.35, bevelSegments: bevelSeg, curveSegments: 6, steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Cilindro com furo (polias, aros de roda). */
export function washerGeo(rOuter: number, rInner: number, h: number, seg = 28) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, -h / 2);
  return g;
}

export function useDisposable<T extends { dispose(): void }>(factory: () => T, deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(factory, deps);
  useMemo(() => () => obj.dispose(), [obj]);
  return obj;
}
