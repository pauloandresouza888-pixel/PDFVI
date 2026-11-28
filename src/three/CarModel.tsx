import * as THREE from 'three';
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Html } from '@react-three/drei';
import { extrudeProfile, MAT, PaintMaterial, makeMeshTexture, damp } from './lib';
import { EngineAssembly } from './EngineAssembly';
import type { Spin } from '@/state/spin';
import { OPS, type OpDef } from '@/sim/teardown';
import type { EngineSpec } from '@/sim/types';

/* ============================================================
   CARRO PROCEDURAL
   eixo: frente = -Z  ·  largura = X  ·  cima = +Y
   A carroceria é um perfil lateral extrudado com chanfro (bordas
   arredondadas) e furos nos arcos de roda, então as rodas aparecem
   dentro do parachoque. Cada peça é um Hotspot clicável na garagem.
   ============================================================ */

/** Perfil lateral (x = comprimento, y = altura) para a extrusão. */
export const BODY_PROFILE: [number, number][] = [
  [-1.88, 0.34], [-1.92, 0.56], [-1.86, 0.72], [-1.5, 0.79], [-1.28, 0.83],
  [-1.02, 1.16], [-0.56, 1.36], [0.3, 1.35], [0.66, 1.12], [0.86, 0.95],
  [1.36, 0.9], [1.72, 0.86], [1.88, 0.74], [1.93, 0.5], [1.88, 0.3],
  [1.6, 0.2], [0.9, 0.16], [-0.9, 0.16], [-1.6, 0.2],
];
export const CABIN_PROFILE: [number, number][] = [
  [-1.06, 0.9], [-1.0, 1.14], [-0.56, 1.34], [0.3, 1.33], [0.66, 1.1], [0.86, 0.92],
];
export const WHEELBASE_Z = 1.34;
export const TRACK_X = 0.76;

/** Caixa de clique de cada operação, no espaço do carro. */
const BENCH_X = 1.42, BENCH_Y = 0.02, BENCH_Z = 2.35;

/** Fallback: se aparecer operação nova sem hot spot definido, a cena não pode quebrar inteira. */
const PICK_FALLBACK: { pos: [number, number, number]; size: [number, number, number] } =
  { pos: [0, 0.75, -0.1], size: [0.4, 0.3, 0.4] };

export const PICKS: Record<string, { pos: [number, number, number]; size: [number, number, number] }> = {
  openHood: { pos: [0, 0.93, -1.28], size: [1.3, 0.1, 0.95] },
  rampUp: { pos: [0, 0.1, 0], size: [3.4, 0.14, 4.6] },
  removeBattery: { pos: [0.5, 0.95, 0.95], size: [0.3, 0.22, 0.34] },
  removeWheelsR: { pos: [TRACK_X, 0.34, WHEELBASE_Z], size: [0.34, 0.72, 0.72] },
  removeWheelsF: { pos: [TRACK_X, 0.34, -WHEELBASE_Z], size: [0.34, 0.72, 0.72] },
  removeBumperRear: { pos: [0, 0.5, 1.92], size: [1.62, 0.36, 0.24] },
  removeBumperFront: { pos: [0, 0.46, -1.92], size: [1.62, 0.34, 0.24] },
  removeRadiator: { pos: [0, 0.78, -1.66], size: [0.92, 0.44, 0.16] },
  removeSeatsTrim: { pos: [0, 0.92, 0.3], size: [1.2, 0.5, 1.0] },
  removeStrippedInterior: { pos: [0, 0.86, 1.0], size: [1.3, 0.4, 0.9] },
  removeAirbox: { pos: [0.24, 1.0, 0.35], size: [0.3, 0.26, 0.3] },
  removeIntakeTube: { pos: [0.2, 1.03, -0.1], size: [0.28, 0.2, 0.6] },
  removeValveCover: { pos: [0, 1.09, 0.02], size: [0.36, 0.12, 0.4] },
  removeCamshaft: { pos: [0.24, 1.05, -0.3], size: [0.16, 0.18, 0.24] },
  removeManifoldIntake: { pos: [-0.02, 1.02, 0.28], size: [0.4, 0.16, 0.22] },
  removeManifoldExhaust: { pos: [0, 1.0, -0.34], size: [0.42, 0.2, 0.24] },
  drainOil: { pos: [0, 0.18, 0.3], size: [0.3, 0.1, 0.2] },
  removeOilPan: { pos: [0, 0.16, 0.02], size: [0.42, 0.16, 0.44] },
  removeHeader: { pos: [0.06, 0.34, -0.5], size: [0.24, 0.2, 0.4] },
  removeAxles: { pos: [0.4, 0.32, -WHEELBASE_Z], size: [0.5, 0.18, 0.3] },
  removeShiftRods: { pos: [0.12, 0.66, 0.5], size: [0.2, 0.2, 0.4] },
  removeGearbox: { pos: [-0.05, 0.42, 0.62], size: [0.44, 0.36, 0.4] },
  removeDiffs: { pos: [0, 0.36, 1.34], size: [0.6, 0.24, 0.3] },
  supportEngine: { pos: [0, 0.24, -0.35], size: [0.6, 0.2, 0.5] },
  unboltMounts: { pos: [0.34, 0.52, -0.2], size: [0.24, 0.22, 0.24] },
  engineOut: { pos: [0, 0.72, -0.1], size: [0.6, 0.5, 0.7] },
  closeBlock: { pos: [0, 0.72, -0.1], size: [0.6, 0.5, 0.7] },
  /* ---------- serviços no banco de trabalho (motor fora do carro) ---------- */
  benchDeck: { pos: [BENCH_X, BENCH_Y + 0.34, BENCH_Z], size: [0.44, 0.16, 0.5] },
  benchRodCaps: { pos: [BENCH_X, BENCH_Y + 0.24, BENCH_Z + 0.1], size: [0.4, 0.14, 0.34] },
  benchMainCaps: { pos: [BENCH_X, BENCH_Y + 0.16, BENCH_Z - 0.06], size: [0.46, 0.14, 0.3] },
  benchFlywheel: { pos: [BENCH_X - 0.34, BENCH_Y + 0.3, BENCH_Z], size: [0.16, 0.34, 0.34] },
  benchSump: { pos: [BENCH_X, BENCH_Y + 0.1, BENCH_Z + 0.02], size: [0.42, 0.14, 0.44] },
  benchHeadStrip: { pos: [BENCH_X + 0.1, BENCH_Y + 0.52, BENCH_Z - 0.1], size: [0.46, 0.2, 0.36] },
  engineBack: { pos: [0, 0.72, -0.1], size: [0.6, 0.5, 0.7] },
  closeTop: { pos: [0, 1.02, -0.2], size: [0.6, 0.3, 0.6] },
  closeDrivetrain: { pos: [0, 0.4, 0.4], size: [1.0, 0.4, 0.8] },
  bodyBack: { pos: [0, 0.7, -1.5], size: [1.2, 0.4, 0.6] },
};

/** Onde cada peça vive no cofre: offset do grupo do motor no carro. */
export const ENGINE_IN_CAR: [number, number, number] = [0, 0.62, -0.12];

function Hotspot({ op, state, onPick, enabled }:
  { op: OpDef; state: 'done' | 'ready' | 'blocked'; onPick: (id: string) => void; enabled: boolean }) {
  const [hover, setHover] = useState(false);
  const pick = PICKS[op.id] ?? PICK_FALLBACK;
  const ref = useRef<THREE.LineSegments>(null);
  const geo = useMemo(() => {
    const box = new THREE.BoxGeometry(...(pick.size ?? [0.4, 0.3, 0.4]));
    return new THREE.EdgesGeometry(box);
  }, [pick]);
  useFrame((s, dt) => {
    const m = ref.current?.material as THREE.LineBasicMaterial | undefined;
    if (!m) return;
    const pulse = 0.5 + Math.sin(s.clock.elapsedTime * 3.4) * 0.5;
    m.opacity = damp(m.opacity, hover ? 1 : (state === 'ready' ? 0.28 + pulse * 0.22 : 0.08), 8, dt);
  });
  if (!enabled || state === 'done') return null;
  const col = state === 'ready' ? (hover ? '#7ce0a0' : '#4fd6ff') : '#5a626e';
  return (
    <group position={pick.pos}>
      <lineSegments ref={ref} geometry={geo}>
        <lineBasicMaterial color={col} transparent opacity={0.2} depthTest={false} />
      </lineSegments>
      <mesh
        visible={false}
        onPointerOver={e => { if (state !== 'blocked') { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = 'auto'; }}
        onClick={e => { e.stopPropagation(); if (state === 'ready') onPick(op.id); }}
      >
        <boxGeometry args={pick.size} />
      </mesh>
      {hover && (
        <Html center distanceFactor={5.4} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`tip tip-${state}`}>
            <b>{op.label}</b>
            <span>
              {op.tool !== 'manual' ? `${op.tool}${op.bolts ? ` · ${op.bolts} parafusos` : ''}` : 'mão'} · {op.minutes} min
            </span>
            {op.hazard && <em>⚠ {op.hazard}</em>}
          </div>
        </Html>
      )}
    </group>
  );
}

function Wheel({ position, r, w, accent, spinning, off, brakeGlow, alloy }:
  { position: [number, number, number]; r: number; w: number; accent: string;
    spinning?: number; off?: boolean; brakeGlow?: number; alloy?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current && spinning !== undefined) {
      ref.current.rotation.z -= spinning * dt;
    }
  });
  const spokes = useMemo(() => Array.from({ length: alloy ? 5 : 6 }, (_, i) => (i / (alloy ? 5 : 6)) * Math.PI * 2), [alloy]);
  if (off) return null;
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      <group ref={ref}>
        {/* pneu: corpo + ombro arredondado */}
        <mesh castShadow rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[r, r, w, 30, 1, false]} />
          <meshPhysicalMaterial {...MAT.tire} sheen={0.5} sheenColor="#2a2d33" />
        </mesh>
        <mesh position={[0, 0, w * 0.34]} rotation-x={0}>
          <torusGeometry args={[r * 0.86, w * 0.16, 8, 30]} />
          <meshPhysicalMaterial {...MAT.tire} />
        </mesh>
        <mesh position={[0, 0, -w * 0.34]}>
          <torusGeometry args={[r * 0.86, w * 0.16, 8, 30]} />
          <meshPhysicalMaterial {...MAT.tire} />
        </mesh>
        {/* faixa da banda de rodagem */}
        <mesh>
          <cylinderGeometry args={[r * 1.002, r * 1.002, w * 0.62, 30, 1, true]} />
          <meshStandardMaterial color="#1a1c20" roughness={0.96} metalness={0.02} side={THREE.DoubleSide} />
        </mesh>
        {/* aro */}
        <mesh>
          <cylinderGeometry args={[r * 0.6, r * 0.6, w * 0.86, 26]} />
          <meshPhysicalMaterial {...MAT.alloy} color={alloy ? '#b9c1cc' : '#8a9199'} roughness={0.26} metalness={0.98} />
        </mesh>
        {spokes.map((a, i) => (
          <mesh key={i} rotation={[a, 0, 0]} position={[Math.cos(a) * 0, Math.sin(a) * 0, 0]}>
            <boxGeometry args={[r * 1.02, w * 0.14, w * 0.2]} />
            <meshPhysicalMaterial color={alloy ? '#cfd6de' : accent} metalness={0.95} roughness={0.3} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[r * 0.18, r * 0.18, w * 0.95, 14]} />
          <meshStandardMaterial color={accent} metalness={0.6} roughness={0.35} />
        </mesh>
        {/* disco + pinça */}
        <mesh position={[0, 0, -w * 0.1]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[r * 0.5, r * 0.5, w * 0.1, 24]} />
          <meshStandardMaterial color="#585f69" metalness={0.85} roughness={0.45} />
        </mesh>
        <mesh position={[r * 0.34, r * 0.3, -w * 0.16]}>
          <boxGeometry args={[w * 0.16, r * 0.24, r * 0.24]} />
          <meshStandardMaterial color={brakeGlow && brakeGlow > 0.2 ? '#ff6a2b' : '#c2161d'}
            emissive={brakeGlow && brakeGlow > 0.2 ? '#ff3d00' : '#000'} emissiveIntensity={brakeGlow ?? 0}
            metalness={0.5} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

interface CarProps {
  spec: EngineSpec;
  flags: string[];
  owned: Record<string, string | undefined>;
  paintHex: string;
  paintMetal?: number;
  paintRough?: number;
  mode: 'garage' | 'track';
  spin: MutableRefObject<Spin>;
  rpm?: number;
  opState?: (id: string) => 'done' | 'ready' | 'blocked';
  /** 0..1 — abre o carro em camadas (capô, rodas, motor) */
  explode?: number;
  onPick: (id: string) => void;
  runningOp?: string | null;
  wheelSpin?: number;
  pitch?: number;
  liftF?: number;
  brakeGlow?: number;
  /** distância percorrida (roda livre / eixo não motriz) */
  groundSpin?: number;
}

export function CarModel(p: CarProps) {
  const g = useRef<THREE.Group>(null);
  const hood = useRef<THREE.Group>(null);
  const engine = useRef<THREE.Group>(null);
  const bodyGeo = useMemo(() => extrudeProfile(BODY_PROFILE, 1.66, 0.055, 3), []);
  const cabinGeo = useMemo(() => extrudeProfile(CABIN_PROFILE, 1.44, 0.05, 2), []);
  const grilleTex = useMeshTex();

  const hoodOpen = p.flags.includes('hood');
  const engineOut = p.flags.includes('engineOut');
  const wheelsFOff = p.flags.includes('wheelsFOut');
  const wheelsROff = p.flags.includes('wheelsROut');
  const onLift = p.flags.includes('onLift');
  const stripped = p.flags.includes('cabinOut');
  const r = p.spec.tireRadiusM, w = p.spec.tireWidthM + 0.06;
  const ex = Math.max(0, Math.min(1, p.explode ?? 0));
  const exW = 0.3 * ex, exH = 0.16 * ex;

  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 20);
    if (hood.current) hood.current.rotation.x = damp(hood.current.rotation.x, hoodOpen ? 1.12 : 0, 7, d);
    if (engine.current) {
      const ty = engineOut ? 0.02 : ENGINE_IN_CAR[1];
      const tx = engineOut ? 1.42 : ENGINE_IN_CAR[0];
      const tz = engineOut ? 2.35 : ENGINE_IN_CAR[2];
      engine.current.position.x = damp(engine.current.position.x, tx, 3.2, d);
      engine.current.position.y = damp(engine.current.position.y, ty, 3.2, d);
      engine.current.position.z = damp(engine.current.position.z, tz, 3.2, d);
      engine.current.rotation.z = damp(engine.current.rotation.z, engineOut ? 0.28 : 0, 3.2, d);
    }
    if (g.current) {
      g.current.position.y = damp(g.current.position.y, onLift ? 0.62 : 0, 6, d) + (p.liftF ?? 0);
      g.current.rotation.x = damp(g.current.rotation.x, p.pitch ?? 0, 9, d);
    }
  });

  return (
    <group ref={g} name="carRoot" position={[0, 0, 0]}>
      {/* ---------------- carroceria ---------------- */}
      <group rotation-y={Math.PI / 2}>
        <mesh geometry={bodyGeo} castShadow receiveShadow>
          <PaintMaterial hex={p.paintHex} metalness={p.paintMetal ?? 0.9} roughness={p.paintRough ?? 0.26} />
        </mesh>
        <mesh geometry={cabinGeo} position={[0, 0.02, 0]} castShadow>
          <PaintMaterial hex={p.paintHex} metalness={(p.paintMetal ?? 0.9) * 0.9} roughness={0.22} />
        </mesh>
        {/* vidros do habitáculo */}
        <mesh geometry={useMemo(() => extrudeProfile(CABIN_PROFILE.map(([x, y]) => [x * 0.995, y - 0.03]), 1.5, 0.02, 1), [])}
          position={[0, 0.035, 0]}>
          <meshPhysicalMaterial {...MAT.glass} color="#08131a" transmission={0.72} opacity={0.72} />
        </mesh>
      </group>

      {/* capô articulável */}
      <group ref={hood} position={[0, 0.9 + exH, -0.78 - 0.05 * ex]}>
        <mesh position={[0, 0.012, -0.5]} castShadow>
          <boxGeometry args={[1.46, 0.05, 1.0]} />
          <PaintMaterial hex={p.paintHex} metalness={p.paintMetal ?? 0.9} roughness={0.2} />
        </mesh>
        {!hoodOpen && p.owned.hood?.includes('carbon') && (
          <mesh position={[0, -0.02, -0.5]}>
            <boxGeometry args={[1.3, 0.02, 0.9]} />
            <meshPhysicalMaterial color="#16181c" roughness={0.34} metalness={0.35} clearcoat={1} />
          </mesh>
        )}
      </group>

      {/* ---------------- detalhes externos ---------------- */}
      {/* faróis */}
      {[-0.52, 0.52].map((x, i) => (
        <group key={i} position={[x, 0.68, -1.88]}>
          <RoundedBox args={[0.34, 0.19, 0.06]} radius={0.03} smoothness={2}>
            <meshPhysicalMaterial color="#e9f3ff" roughness={0.06} metalness={0.1} transmission={0.55}
              thickness={0.2} emissive="#9fc7ff" emissiveIntensity={p.mode === 'track' ? 1.9 : 0.35} />
          </RoundedBox>
          <mesh position={[0, 0, -0.02]}>
            <boxGeometry args={[0.28, 0.13, 0.01]} />
            <meshStandardMaterial color="#dfe8f5" emissive="#cfe3ff"
              emissiveIntensity={p.mode === 'track' ? 2.4 : 0.15} />
          </mesh>
        </group>
      ))}
      {/* grade */}
      <mesh position={[0, 0.62, -1.9]} rotation-x={0.06}>
        <boxGeometry args={[0.72, 0.13, 0.03]} />
        <meshStandardMaterial map={grilleTex} color="#22262c" metalness={0.6} roughness={0.5} />
      </mesh>
      {/* parachoque dianteiro */}
      {!p.flags.includes('frontOut') && (
        <group>
          <RoundedBox args={[1.6, 0.26, 0.26]} radius={0.07} smoothness={3} position={[0, 0.4, -1.94]} castShadow>
            <PaintMaterial hex={p.paintHex} metalness={(p.paintMetal ?? 0.9) * 0.7} roughness={0.34} />
          </RoundedBox>
          {[-0.62, 0.62].map((x, i) => (
            <mesh key={i} position={[x, 0.38, -2.06]}>
              <cylinderGeometry args={[0.05, 0.05, 0.03, 14]} />
              <meshStandardMaterial color="#f6f2e0" emissive="#ffe6a8"
                emissiveIntensity={p.mode === 'track' ? 1.4 : 0.1} roughness={0.2} />
            </mesh>
          ))}
        </group>
      )}
      {/* parachoque traseiro */}
      {!p.flags.includes('rearOut') && (
        <RoundedBox args={[1.6, 0.24, 0.22]} radius={0.06} smoothness={3} position={[0, 0.42, 1.94]} castShadow>
          <PaintMaterial hex={p.paintHex} metalness={(p.paintMetal ?? 0.9) * 0.7} roughness={0.34} />
        </RoundedBox>
      )}
      {/* lanternas */}
      {[-0.66, 0.66].map((x, i) => (
        <group key={i} position={[x, 0.63, 1.9]}>
          <RoundedBox args={[0.26, 0.16, 0.05]} radius={0.02} smoothness={2}>
            <meshStandardMaterial color="#7d0b12" emissive="#ff2436"
              emissiveIntensity={p.mode === 'track' ? (p.brakeGlow ?? 0) * 3.2 + 0.25 : 0.3} roughness={0.25} />
          </RoundedBox>
        </group>
      ))}
      {/* retrovisores */}
      {[-0.86, 0.86].map((x, i) => (
        <mesh key={i} position={[x, 0.95, -0.62]} rotation-y={i ? -0.3 : 0.3}>
          <boxGeometry args={[0.14, 0.07, 0.05]} />
          <meshPhysicalMaterial color={p.paintHex} metalness={0.9} roughness={0.24} clearcoat={1} />
        </mesh>
      ))}
      {/* escapamento */}
      <mesh position={[0.46, 0.26, 1.94]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.038, 0.042, 0.2, 14]} />
        <meshPhysicalMaterial {...MAT.chrome} color={p.owned.exhaust ? '#d9d3c4' : '#c8ccd4'} envMapIntensity={1.6} />
      </mesh>
      {/* asa traseira se tirou o parachoque / intercooler à vista */}
      {p.flags.includes('rearOut') && (
        <group position={[0, 0.86, 1.74]}>
          <mesh>
            <boxGeometry args={[1.28, 0.035, 0.24]} />
            <meshPhysicalMaterial color="#141619" roughness={0.4} metalness={0.3} clearcoat={0.8} />
          </mesh>
          {[-0.5, 0.5].map((x, i) => (
            <mesh key={i} position={[x, -0.06, 0]}>
              <boxGeometry args={[0.04, 0.14, 0.16]} />
              <meshStandardMaterial color="#6b7280" metalness={0.9} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )}
      {/* intercooler frontal visível */}
      {p.owned.intercooler && p.flags.includes('frontOut') && (
        <group position={[0, 0.7, -1.74]}>
          <RoundedBox args={[0.86, 0.4, 0.1]} radius={0.02} smoothness={2}>
            <meshStandardMaterial color="#8f97a1" metalness={0.85} roughness={0.4} />
          </RoundedBox>
          {Array.from({ length: 10 }, (_, i) => (
            <mesh key={i} position={[0, -0.17 + i * 0.038, -0.055]}>
              <boxGeometry args={[0.84, 0.008, 0.008]} />
              <meshStandardMaterial color="#5c636d" metalness={0.8} roughness={0.5} />
            </mesh>
          ))}
        </group>
      )}
      {/* garfo de wheelie + para-freio */}
      {p.owned.wheeliebars && (
        <group position={[0, 0.3, 1.86]}>
          {[-0.24, 0.24].map((x, i) => (
            <group key={i}>
              <mesh position={[x, 0, 0.24]} rotation-y={Math.PI / 2}>
                <cylinderGeometry args={[0.018, 0.018, 0.5, 10]} />
                <meshStandardMaterial color="#9aa2ac" metalness={0.9} roughness={0.3} />
              </mesh>
              <mesh position={[x, -0.055, 0.46]}>
                <cylinderGeometry args={[0.035, 0.035, 0.03, 12]} />
                <meshStandardMaterial color="#23272d" roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {p.owned.parachute && (
        <mesh position={[0, 0.72, 1.94]}>
          <cylinderGeometry args={[0.05, 0.05, 0.2, 12]} />
          <meshStandardMaterial color="#d8d8d8" metalness={0.9} roughness={0.24} />
        </mesh>
      )}
      {p.owned.nitrous && (
        <group position={[0.3, 0.6, 1.5]}>
          <mesh rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.075, 0.075, 0.34, 16]} />
            <meshStandardMaterial color={p.owned.nitrous.includes('250') ? '#8a1f1f' : '#1c6b3a'}
              metalness={0.55} roughness={0.36} />
          </mesh>
          <mesh position={[0.19, 0, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.022, 0.022, 0.06, 10]} />
            <meshStandardMaterial {...MAT.gold} />
          </mesh>
        </group>
      )}
      {/* interior / gaiola */}
      {!stripped && (
        <group>
          {[-0.33, 0.33].map((x, i) => (
            <group key={i} position={[x, 0.62, 0.18]}>
              <RoundedBox args={[0.3, 0.1, 0.34]} radius={0.03} smoothness={2}>
                <meshStandardMaterial color="#2b2f36" roughness={0.86} metalness={0.06} />
              </RoundedBox>
              <RoundedBox args={[0.3, 0.42, 0.09]} radius={0.03} smoothness={2} position={[0, 0.24, 0.13]} rotation-x={-0.14}>
                <meshStandardMaterial color="#2b2f36" roughness={0.86} metalness={0.06} />
              </RoundedBox>
            </group>
          ))}
          <mesh position={[-0.42, 0.88, -0.34]} rotation-x={1.2}>
            <torusGeometry args={[0.11, 0.016, 6, 18]} />
            <meshStandardMaterial color="#1b1e23" roughness={0.7} />
          </mesh>
        </group>
      )}
      {stripped && (
        <group>
          {[-0.4, 0.4].map((x, i) => (
            <mesh key={`v${i}`} position={[x, 0.7, 0.4]}>
              <boxGeometry args={[0.03, 0.03, 1.4]} />
              <meshStandardMaterial color="#8d949d" metalness={0.95} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.98, 0.2]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.022, 0.022, 0.86, 10]} />
            <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.86, -0.52]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 0.9, 10]} />
            <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.32} />
          </mesh>
        </group>
      )}

      {/* ---------------- rodas ---------------- */}
      <Wheel position={[-TRACK_X - exW, r, -WHEELBASE_Z - 0.06 * ex]} r={r} w={w} accent={p.paintHex}
        spinning={p.wheelSpin ?? (p.mode === 'track' ? p.groundSpin! / r : undefined)} off={wheelsFOff}
        brakeGlow={p.brakeGlow} alloy={!!p.owned.wheels} />
      <Wheel position={[TRACK_X + exW, r, -WHEELBASE_Z - 0.06 * ex]} r={r} w={w} accent={p.paintHex}
        spinning={p.wheelSpin ?? (p.mode === 'track' ? p.groundSpin! / r : undefined)} off={wheelsFOff}
        brakeGlow={p.brakeGlow} alloy={!!p.owned.wheels} />
      <Wheel position={[-TRACK_X - exW, r, WHEELBASE_Z + 0.06 * ex]} r={r} w={w} accent={p.paintHex}
        spinning={p.mode === 'track' ? (p.groundSpin ?? 0) / r : undefined} off={wheelsROff}
        brakeGlow={p.brakeGlow} alloy={!!p.owned.wheels} />
      <Wheel position={[TRACK_X + exW, r, WHEELBASE_Z + 0.06 * ex]} r={r} w={w} accent={p.paintHex}
        spinning={p.mode === 'track' ? (p.groundSpin ?? 0) / r : undefined} off={wheelsROff}
        brakeGlow={p.brakeGlow} alloy={!!p.owned.wheels} />

      {/* ---------------- motor ---------------- */}
      <group ref={engine} position={[ENGINE_IN_CAR[0], ENGINE_IN_CAR[1] + 0.06 * ex, ENGINE_IN_CAR[2]]}>
        <EngineAssembly spec={p.spec} flags={p.flags} owned={p.owned} spin={p.spin}
          rpm={p.rpm} onBench={engineOut} explode={ex} />
      </group>

      {/* câmbio embaixo */}
      {!p.flags.includes('gearboxOut') && (
        <group position={[-0.02, 0.34, 0.62]}>
          <RoundedBox args={[0.34, 0.26, 0.4]} radius={0.05} smoothness={2}>
            <meshStandardMaterial {...MAT.castAlu} color="#7d858f" />
          </RoundedBox>
          {!p.flags.includes('diffOut') && (
            <mesh position={[0, -0.02, 0.7]} rotation-x={Math.PI / 2}>
              <sphereGeometry args={[0.1, 14, 10]} />
              <meshStandardMaterial color="#6d747e" metalness={0.8} roughness={0.42} />
            </mesh>
          )}
        </group>
      )}
      {!p.flags.includes('axlesOut') && !wheelsFOff && [-1, 1].map(s => (
        <mesh key={s} position={[s * 0.42, 0.32, -WHEELBASE_Z]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.026, 0.026, 0.55, 10]} />
          <meshStandardMaterial color="#7f8792" metalness={0.92} roughness={0.28} />
        </mesh>
      ))}
      {/* radiador */}
      {!p.flags.includes('radiatorOut') && (
        <group position={[0, 0.78, -1.66]}>
          <RoundedBox args={[0.9, 0.42, 0.09]} radius={0.02} smoothness={2}>
            <meshStandardMaterial color="#7f8792" metalness={0.82} roughness={0.42} />
          </RoundedBox>
          <mesh position={[0.3, 0.16, 0.06]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.03, 0.03, 0.5, 10]} />
            <meshStandardMaterial {...MAT.hose} />
          </mesh>
        </group>
      )}
      {/* bateria */}
      {!p.flags.includes('batteryOut') && (
        <group position={[0.5, 0.95, 0.95]}>
          <RoundedBox args={[0.2, 0.18, 0.24]} radius={0.012} smoothness={2}>
            <meshStandardMaterial color="#191d23" roughness={0.6} metalness={0.15} />
          </RoundedBox>
          {[-0.05, 0.05].map((x, i) => (
            <mesh key={i} position={[x, 0.1, 0]}>
              <cylinderGeometry args={[0.014, 0.014, 0.03, 10]} />
              <meshStandardMaterial color={i ? '#c2161d' : '#cfd4da'} metalness={0.9} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )}

      {/* ---------------- hotspots da garagem ---------------- */}
      {p.mode === 'garage' && OPS.map(op => (
        <Hotspot key={op.id} op={op} state={(p.opState ?? (() => 'ready' as const))(op.id)} onPick={p.onPick}
          enabled={!p.runningOp} />
      ))}
    </group>
  );
}

function useMeshTex() {
  return useMemo(() => makeMeshTexture(), []);
}
