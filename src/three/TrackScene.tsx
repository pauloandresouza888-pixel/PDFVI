import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox, Html, OrbitControls } from '@react-three/drei';
import { CarModel } from './CarModel';
import { NightEnv, makeAsphaltTexture, makeAsphaltRough, makeDecalTexture, makeSmokeTexture, damp, useDisposable } from './lib';
import { bus, stepSim, pushHud } from '@/state/race';
import { useGame } from '@/state/store';
import { gfx } from '@/state/quality';
import type { Spin } from '@/state/spin';
import { QTR_M, FT } from '@/sim/drag';
import type { EngineSpec } from '@/sim/types';

/* ============================================================
   PISTA DE ARRANCADA — 402 m, noite, postes de sódio, arquibancada,
   árvore de natal, caixa d'água e fumaça de pneu em partículas.
   frente do carro = -Z, então o mundo anda em z = -distância.
   ============================================================ */

const LANE_X = 0;
const LANE2_X = 3.4;

function Strip({ prepped }: { prepped: number }) {
  const asphalt = useDisposable(() => {
    const t = makeAsphaltTexture(prepped > 0.98);
    t.repeat.set(3, 110);
    return t;
  }, [prepped]);
  const rough = useDisposable(() => {
    const t = makeAsphaltRough();
    t.repeat.set(3, 110);
    return t;
  }, [prepped]);
  const finish = useDisposable(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? '#f2f5f8' : '#0d0f12';
      g.fillRect(i * 32, j * 32, 32, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const { t60, tqtr, tstart, tname } = useMemo(() => ({
    t60: makeDecalTexture('60 FT', { w: 1024, h: 160, color: '#f0f4f8' }),
    tqtr: makeDecalTexture('1320 FT - QUARTER MILE', { w: 1024, h: 160, color: '#f0f4f8' }),
    tstart: makeDecalTexture('START', { w: 1024, h: 160, color: '#ffd35a' }),
    tname: makeDecalTexture('AUTOBOLIDO DO POSTO  MARATAIZES', { w: 1024, h: 160, color: '#9fe8ff' }),
  }), []);

  return (
    <group>
      {/* pista: 12 m de largura, do estacionamento até 520 m */}
      <mesh rotation-x={-Math.PI / 2} position={[1.7, 0, -240]} receiveShadow>
        <planeGeometry args={[13, 520]} />
        <meshStandardMaterial map={asphalt} roughnessMap={rough} color="#8b8f96"
          roughness={0.82} metalness={0.16} />
      </mesh>
      {/* chão ao redor */}
      <mesh rotation-x={-Math.PI / 2} position={[1.7, -0.02, -120]}>
        <planeGeometry args={[130, 640]} />
        <meshStandardMaterial color="#0d1014" roughness={0.95} metalness={0.05} />
      </mesh>
      {/* faixas brancas das raias */}
      {[-1.6, 1.7, 5.0].map((x, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.006, -240]}>
          <planeGeometry args={[0.12, 420]} />
          <meshBasicMaterial color="#dfe6ee" toneMapped={false} />
        </mesh>
      ))}
      {/* linha de largada + xadrez de chegada */}
      <mesh rotation-x={-Math.PI / 2} position={[1.7, 0.007, 0.02]}>
        <planeGeometry args={[7.4, 0.22]} />
        <meshBasicMaterial color="#ffd35a" toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[1.7, 0.008, -QTR_M]}>
        <planeGeometry args={[7.4, 1.1]} />
        <meshBasicMaterial map={finish} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0.4, 0.0065, -20 * FT]}>
        <planeGeometry args={[2.8, 0.5]} />
        <meshBasicMaterial map={t60} transparent depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0.4, 0.0065, -QTR_M + 6]}>
        <planeGeometry args={[3.4, 0.55]} />
        <meshBasicMaterial map={tqtr} transparent depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0.4, 0.0065, 3.2]}>
        <planeGeometry args={[2.6, 0.42]} />
        <meshBasicMaterial map={tstart} transparent depthWrite={false} />
      </mesh>

      {/* caixa d'água (water box) atrás da linha */}
      <group position={[0.4, 0.012, 3.9]}>
        <mesh>
          <boxGeometry args={[1.5, 0.05, 1.0]} />
          <meshPhysicalMaterial color="#12181e" roughness={0.06} metalness={0.1} transmission={0.35} thickness={0.3} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[1.5, 0.02, 1.0]} />
          <meshStandardMaterial color="#1a2630" roughness={0.2} metalness={0.4} />
        </mesh>
      </group>

      {/* defensas de concreto + tela */}
      {[-1, 1].map(side => (
        <group key={side} position={[side < 0 ? -4.6 : 11.2, 0, -170]}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[0.7, 0.9, 360]} />
            <meshStandardMaterial color="#6b6f76" roughness={0.94} metalness={0.04} />
          </mesh>
          <mesh position={[0, 1.5, 0]}>
            <boxGeometry args={[0.06, 1.2, 360]} />
            <meshStandardMaterial color="#3b414a" roughness={0.7} metalness={0.6} wireframe />
          </mesh>
        </group>
      ))}

      {/* torre de cronometragem */}
      <group position={[13.5, 0, -QTR_M + 4]}>
        <mesh position={[0, 3, 0]}>
          <boxGeometry args={[4, 6, 3.4]} />
          <meshStandardMaterial color="#1b1f26" roughness={0.85} metalness={0.1} />
        </mesh>
        <RoundedBox args={[3.4, 1.2, 0.2]} radius={0.06} position={[0, 4.4, -1.8]}>
          <meshStandardMaterial color="#0a0d11" emissive="#ff8a3d" emissiveIntensity={0.9} />
        </RoundedBox>
        <mesh rotation-x={-Math.PI / 2} position={[0, 6.06, 0]}>
          <planeGeometry args={[5, 4]} />
          <meshStandardMaterial color="#252b33" roughness={0.8} />
        </mesh>
        <mesh position={[0, 6.4, 0]}>
          <boxGeometry args={[4.4, 0.7, 0.16]} />
          <meshBasicMaterial map={tname} transparent toneMapped={false} />
        </mesh>
      </group>

      {/* postes de sódio */}
      {Array.from({ length: 11 }, (_, i) => i).map(i => {
        const z = 20 - i * 46;
        return [-6.2, 12.6].map((x, k) => (
          <group key={`${i}-${k}`} position={[x, 0, z]}>
            <mesh position={[0, 3.6, 0]}>
              <cylinderGeometry args={[0.11, 0.15, 7.2, 8]} />
              <meshStandardMaterial color="#2d333b" metalness={0.6} roughness={0.6} />
            </mesh>
            <mesh position={[x < 0 ? 0.7 : -0.7, 7.1, 0]}>
              <boxGeometry args={[1.4, 0.16, 0.4]} />
              <meshStandardMaterial color="#ffcf8a" emissive="#ffb257" emissiveIntensity={3.4} toneMapped={false} />
            </mesh>
            <pointLight position={[x < 0 ? 1.4 : -1.4, 6.8, 0]} intensity={k === 0 && i < 3 ? 26 : 0}
              color="#ffb257" distance={26} decay={1.7} />
          </group>
        ));
      })}

      {/* arquibancada e gente */}
      {[-1, 1].map(side => (
        <group key={side} position={[side < 0 ? -9.6 : 16, 0, -34]} rotation-y={side < 0 ? 0.06 : -0.06}>
          <mesh position={[0, 1.1, 0]}>
            <boxGeometry args={[3.4, 2.2, 34]} />
            <meshStandardMaterial color="#232830" roughness={0.9} metalness={0.05} />
          </mesh>
          <Crowd count={side < 0 ? 46 : 40} side={side} />
        </group>
      ))}
      {/* carros estacionados no fundo */}
      {Array.from({ length: 12 }, (_, i) => (
        <group key={i} position={[-10 + (i % 6) * 1.9, 0, 14 + Math.floor(i / 6) * 3.4]}
          rotation-y={Math.PI / 2 + (i % 3 - 1) * 0.05}>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[1.6, 0.6, 3.6]} />
            <meshStandardMaterial color={['#20262e', '#3a2a2a', '#2a3340'][i % 3]} roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 1.0, 0]}>
            <boxGeometry args={[1.45, 0.4, 2.1]} />
            <meshPhysicalMaterial color="#0a1218" roughness={0.1} metalness={0.2} transmission={0.5} opacity={0.7} transparent />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Crowd({ count, side }: { count: number; side: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => Array.from({ length: count }, () => ({
    y: 2.3 + Math.random() * 0.1, x: (Math.random() - 0.5) * 3,
    z: (Math.random() - 0.5) * 32, c: new THREE.Color().setHSL(Math.random(), 0.35, 0.16 + Math.random() * 0.24),
  })), [count]);
  useFrame(s => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    data.forEach((d, i) => {
      o.position.set(d.x, 2.3 + Math.abs(Math.sin(s.clock.elapsedTime * 1.3 + i)) * 0.14, d.z);
      o.scale.set(0.34, 0.7, 0.24);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, d.c);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined as any, undefined as any, count]}>
      <capsuleGeometry args={[0.22, 0.5, 4, 8]} />
      <meshStandardMaterial roughness={0.9} metalness={0.02} />
    </instancedMesh>
  );
}

function Tree() {
  const grp = useRef<THREE.Group>(null);
  const lights = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  const greenRef = useRef<THREE.Mesh>(null);
  const redRef = useRef<THREE.Mesh>(null);
  const lamp = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const f = bus.frame;
    const bulbs = f?.treeBulbs ?? [0, 0, 0];
    lights.forEach((r, i) => {
      const m = r.current?.material as THREE.MeshStandardMaterial | undefined;
      if (!m) return;
      const on = bulbs[i] === 1;
      m.emissiveIntensity = damp(m.emissiveIntensity, on ? 5.5 : 0.04, 16, 0.05);
      m.color.set(on ? '#ffb300' : '#2a1d05');
    });
    const green = f && (f.phase === 'running' || f.phase === 'launch' || f.totalT > 1.2);
    const gm = greenRef.current?.material as THREE.MeshStandardMaterial | undefined;
    if (gm) { gm.emissiveIntensity = damp(gm.emissiveIntensity, green ? 6 : 0.04, 14, 0.05); }
    const rm = redRef.current?.material as THREE.MeshStandardMaterial | undefined;
    if (rm) { const foul = f?.phase === 'foul'; rm.emissiveIntensity = damp(rm.emissiveIntensity, foul ? 7 : 0.03, 12, 0.05); }
    if (lamp.current) lamp.current.intensity = green ? 26 : 0;
    if (grp.current) grp.current.position.z = damp(grp.current.position.z, 0, 2, 0.05);
  });
  return (
    <group ref={grp} position={[LANE_X - 0.62, 0, 6.4]}>
      <mesh position={[0, 1.1, 0]}>
        <boxGeometry args={[0.34, 2.2, 0.26]} />
        <meshStandardMaterial color="#14181d" roughness={0.8} metalness={0.2} />
      </mesh>
      {[0.6, 1.06, 1.52].map((y, i) => (
        <mesh key={i} ref={lights[i]} position={[-0.19, y, 0]} rotation-y={Math.PI / 2}>
          <sphereGeometry args={[0.1, 14, 12]} />
          <meshStandardMaterial color="#2a1d05" emissive="#ffb300" emissiveIntensity={0} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={greenRef} position={[-0.19, 1.96, 0]}>
        <sphereGeometry args={[0.1, 14, 12]} />
        <meshStandardMaterial color="#062d12" emissive="#28ff7a" emissiveIntensity={0} toneMapped={false} />
      </mesh>
      <mesh ref={redRef} position={[-0.19, 0.16, 0]}>
        <sphereGeometry args={[0.1, 14, 12]} />
        <meshStandardMaterial color="#2d0608" emissive="#ff2d3d" emissiveIntensity={0} toneMapped={false} />
      </mesh>
      <pointLight ref={lamp} position={[-0.6, 2.0, -0.4]} color="#4dff9a" distance={9} decay={1.6} intensity={0} />
    </group>
  );
}

/** fumaça dos pneus: billboarded quads numa InstancedMesh */
function Smoke() {
  const N = 40;
  const ref = useRef<THREE.InstancedMesh>(null);
  const tex = useDisposable(() => makeSmokeTexture(), []);
  const parts = useMemo(() => Array.from({ length: N }, () => ({
    life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.4, rot: 0,
  })), []);
  const o = useMemo(() => new THREE.Object3D(), []);
  const spawn = useRef(0);
  useFrame((s, dt) => {
    const m = ref.current;
    if (!m) return;
    const smoke = bus.car.smoke * (bus.car.throttle as number);
    spawn.current += smoke * dt * 46;
    const camPos = s.camera.position;
    parts.forEach((p, i) => {
      if (p.life <= 0) {
        if (spawn.current >= 1) {
          spawn.current -= 1;
          p.life = p.max = 0.8 + Math.random() * 1.5;
          const side = i % 2 ? -0.78 : 0.78;
          p.x = side; p.y = 0.12; p.z = bus.car.s * -1 - 1.34;
          p.vx = (Math.random() - 0.5) * 1.7 - (bus.car.running ? 0 : 0.3);
          p.vy = 0.5 + Math.random() * 0.9;
          p.vz = (Math.random() - 0.2) * 2.4;
          p.s = 0.5 + Math.random() * 0.6;
          p.rot = Math.random() * 6;
        } else {
          o.position.set(0, -999, 0); o.scale.setScalar(0.001); o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
          return;
        }
      }
      p.life -= dt;
      const k = 1 - p.life / p.max;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy *= 0.985; p.vx *= 0.99;
      o.position.set(p.x, p.y + k * 0.3, p.z);
      o.rotation.set(0, Math.atan2(camPos.x - p.x, camPos.z - p.z), p.rot + k);
      o.scale.setScalar(p.s * (0.7 + k * 3.4));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined as any, undefined as any, N]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.5} color="#cfd3d8" />
    </instancedMesh>
  );
}

function ExhaustFlames({ boost }: { boost: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const on = bus.car.throttle > 0.8 && (bus.car.rpm > 4200);
    const flick = 0.4 + Math.abs(Math.sin(s.clock.elapsedTime * 34)) * 0.6;
    m.scale.setScalar(on ? (0.14 + boost * 0.2) * flick : 0.001);
    (m.material as THREE.MeshBasicMaterial).opacity = on ? 0.85 * flick : 0;
  });
  return (
    <mesh ref={ref} position={[0.46, 0.28, 2.06]} rotation={[0, 0, -Math.PI / 2]}>
      <coneGeometry args={[0.12, 0.5, 8, 1, true]} />
      <meshBasicMaterial color="#ff8a3d" transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

/**
 * Rig da corrida: roda a física em passos fixos, move o carro, treme a
 * câmera e despeja um snapshot do HUD a ~20 Hz.
 */
function RaceRig({ player, camera }:
  { player: React.RefObject<THREE.Group>; camera: 'chase' | 'hood' | 'trackside' | 'free' }) {
  const { camera: cam } = useThree();
  const hud = useRef(0);
  const applied = useRef(false);
  const shake = useRef(0);

  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 30);
    if (bus.sim) {
      const r = stepSim(d);
      if (r.done && r.res && !applied.current) {
        applied.current = true;
        useGame.getState().applyRaceResult(r.res);
        window.setTimeout(() => { applied.current = false; }, 600);
      }
    }
    hud.current += dt;
    if (hud.current > 0.05) { hud.current = 0; pushHud(); }

    const c = bus.car;
    const g = player.current;
    if (g) {
      g.position.set(LANE_X, Math.max(0, c.pitch) * 1.4, -c.s);
      g.rotation.x = c.pitch;
      g.rotation.z = c.roll;
    }

    const z = -c.s;
    shake.current = damp(shake.current, (c.shake ?? 0) * 0.035, 8, d);
    const sx = (Math.random() - 0.5) * shake.current;
    const sy = (Math.random() - 0.5) * shake.current;
    if (camera === 'chase') {
      cam.position.x = damp(cam.position.x, LANE_X + 0.62, 7, d) + sx;
      cam.position.y = damp(cam.position.y, 1.46 + Math.max(0, c.pitch) * 2.4, 7, d) + sy;
      cam.position.z = damp(cam.position.z, z + 5.9, 9, d);
      cam.lookAt(LANE_X + 0.1, 0.8 + c.pitch * 4, z - 3.2);
    } else if (camera === 'hood') {
      cam.position.x = damp(cam.position.x, LANE_X + 0.3, 14, d) + sx;
      cam.position.y = damp(cam.position.y, 1.02, 14, d) + sy;
      cam.position.z = damp(cam.position.z, z - 1.35, 16, d);
      cam.lookAt(LANE_X + 0.3, 0.94, z - 14);
    } else if (camera === 'trackside') {
      cam.position.set(-5.4, 1.35, 5.2);
      cam.lookAt(LANE_X, 0.72, Math.max(-46, z));
    }
  });
  return null;
}

const PAINT_HEX: Record<string, string> = {
  'azul-metálico': '#1d3f8f', vermelho: '#a80f14', amarelo: '#e8b407', 'branco-perola': '#e9ecee',
  preto: '#0e1013', verde: '#14623f', prata: '#b8bec4', laranja: '#e0560a',
};

export function TrackScene({ spec, spin, camera }:
  { spec: EngineSpec; spin: React.MutableRefObject<Spin>;
    camera: 'chase' | 'hood' | 'trackside' | 'free' }) {
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const paint = useGame(s => s.paint);
  const ambient = useGame(s => s.ambient);
  const player = useRef<THREE.Group>(null);

  return (
    <>
      <color attach="background" args={['#04060a']} />
      <fog attach="fog" args={['#070b12', 30, 250]} />
      <NightEnv intensity={1} />
      <hemisphereLight args={['#28354d', '#0a0c10', 0.5]} />
      <spotLight position={[-5, 9, -6]} angle={0.95} penumbra={0.9} intensity={150} color="#ffc98a"
        castShadow={gfx.shadows} shadow-mapSize={gfx.reflect ? [1024, 1024] : [512, 512]} shadow-bias={-0.0009} />
      <spotLight position={[9, 11, -44]} angle={1} penumbra={1} intensity={110} color="#b8d4ff" />

      <Strip prepped={ambient.trackMuBase} />
      <Tree />
      <Smoke />

      <group ref={player}>
        <CarModel
          spec={spec} flags={[]} owned={owned} paintHex={PAINT_HEX[paint] ?? '#1d3f8f'}
          mode="track" spin={spin} rpm={bus.car.rpm} opState={() => 'blocked'} onPick={() => {}}
          groundSpin={bus.car.groundSpin} wheelSpin={bus.car.wheelSpin}
        />
        <ExhaustFlames boost={bus.car.boost} />
      </group>

      <OpponentCar spec={spec} />
      <RaceRig player={player} camera={camera} />
      {camera === 'free' && <OrbitControls makeDefault target={[0, 0.8, -12]} maxPolarAngle={1.5} />}
    </>
  );
}

function OpponentCar({ spec }: { spec: EngineSpec }) {
  const grp = useRef<THREE.Group>(null);
  const spin = useRef({ angle: 0 });
  useFrame((_, dt) => {
    const g = grp.current;
    if (!g) return;
    const s = bus.car.lane2 ?? 0;
    g.position.set(LANE2_X, 0, -s);
    g.visible = s > 0.01;
    spin.current.angle += (bus.car.rpm / 60) * Math.PI * 2 * dt * 0.3;
  });
  return (
    <group ref={grp} position={[LANE2_X, 0, 0]}>
      <CarModel
        spec={spec} flags={[]} owned={{}} paintHex="#a80f14" mode="track" spin={spin} rpm={0}
        opState={() => 'blocked'} onPick={() => {}} groundSpin={bus.car.lane2 ?? 0}
      />
      <Html center position={[0, 1.75, 0]} distanceFactor={20}>
        <div className="ghost-tag">RIVA</div>
      </Html>
    </group>
  );
}
