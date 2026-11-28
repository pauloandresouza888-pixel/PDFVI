import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows, MeshReflectorMaterial, OrbitControls, RoundedBox, Html,
} from '@react-three/drei';
import { CarModel } from './CarModel';
import { StudioEnv, makeConcreteTexture, makeDecalTexture, damp, useDisposable } from './lib';
import { bus } from '@/state/race';
import { gfx } from '@/state/quality';
import type { Spin } from '@/state/spin';
import { useGame } from '@/state/store';
import { OP_BY_ID } from '@/sim/teardown';
import type { EngineSpec } from '@/sim/types';

/* ============================================================
   GARAGEM — estúdio escuro, piso refletivo, banco de trabalho,
   elevador de 2 colunas, dyno de rolo e a parede de ferramentas.
   ============================================================ */

function Floor() {
  const tex = useDisposable(() => {
    const t = makeConcreteTexture();
    t.repeat.set(7, 7);
    return t;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[26, 26]} />
      {gfx.reflect ? (
        <MeshReflectorMaterial
          map={tex} resolution={256} mixBlur={0.5} mixStrength={2.4} blur={[180, 60]}
          mirror={0.32} depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.3}
          color="#4b4f55" metalness={0.36} roughness={0.62}
        />
      ) : (
        <meshStandardMaterial map={tex} color="#4b4f55" metalness={0.28} roughness={0.72} />
      )}
    </mesh>
  );
}

function Walls() {
  const neon = useDisposable(() => makeDecalTexture('ARRANCADÃO', {
    w: 1024, h: 220, color: '#ff3b57',
  }), []);
  const sub = useDisposable(() => makeDecalTexture('GARAGEM  ·  04:00  ·  NÃO TOQUE NO MEU CARRO', {
    w: 1024, h: 120, color: '#66d9ff',
  }), []);
  return (
    <group>
      <mesh position={[0, 3, 8.5]} receiveShadow>
        <planeGeometry args={[26, 8]} />
        <meshStandardMaterial color="#191d23" roughness={0.92} metalness={0.06} />
      </mesh>
      <mesh position={[0, 3, -8.5]} rotation-y={Math.PI} receiveShadow>
        <planeGeometry args={[26, 8]} />
        <meshStandardMaterial color="#15181d" roughness={0.92} metalness={0.06} />
      </mesh>
      {[-11.5, 11.5].map((x, i) => (
        <mesh key={i} position={[x, 3, 0]} rotation-y={i ? -Math.PI / 2 : Math.PI / 2}>
          <planeGeometry args={[20, 8]} />
          <meshStandardMaterial color="#12151a" roughness={0.94} metalness={0.05} />
        </mesh>
      ))}
      {/* letreiro de neon */}
      <mesh position={[0, 4.4, 8.44]}>
        <planeGeometry args={[6.2, 1.34]} />
        <meshBasicMaterial map={neon} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 3.62, 8.44]}>
        <planeGeometry args={[5.4, 0.64]} />
        <meshBasicMaterial map={sub} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {/* barras de luz no teto */}
      {[-4.5, 0, 4.5].map((z, i) => (
        <group key={i} position={[0, 5.4, z]}>
          <mesh>
            <boxGeometry args={[6.4, 0.12, 0.34]} />
            <meshStandardMaterial color="#dfe8f5" emissive="#eaf2ff" emissiveIntensity={2.1} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.16, 0]}>
            <boxGeometry args={[6.6, 0.14, 0.5]} />
            <meshStandardMaterial color="#20242a" metalness={0.7} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* parede de ferramentas */}
      <group position={[-11.3, 1.9, 0]} rotation-y={Math.PI / 2}>
        <mesh>
          <planeGeometry args={[7, 3.2]} />
          <meshStandardMaterial color="#22272e" roughness={0.9} metalness={0.1} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[-2.6 + (i % 6) * 1.02, 0.9 - Math.floor(i / 6) * 1.1, 0.02]}>
            <boxGeometry args={[0.8, 0.05, 0.04]} />
            <meshStandardMaterial color={i % 3 === 0 ? '#c2161d' : i % 3 === 1 ? '#c9a227' : '#8d949d'}
              metalness={0.8} roughness={0.36} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** banco de trabalho + suporte de motor: para onde o motor desce */
function Workbench({ flags, spec }: { flags: string[]; spec: EngineSpec }) {
  const onBench = flags.includes('engineOut');
  return (
    <group position={[1.42, 0, 2.35]}>
      <RoundedBox args={[2.0, 0.09, 1.1]} radius={0.02} smoothness={2} position={[0, 0.86, 0]} castShadow>
        <meshStandardMaterial color="#3d434b" metalness={0.55} roughness={0.6} />
      </RoundedBox>
      {[[-0.86, -0.42], [0.86, -0.42], [-0.86, 0.42], [0.86, 0.42]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.42, z]}>
          <boxGeometry args={[0.09, 0.86, 0.09]} />
          <meshStandardMaterial color="#2b3038" metalness={0.6} roughness={0.55} />
        </mesh>
      ))}
      {/* berço de motor */}
      <group position={[0, 0.5, 0]}>
        <mesh rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.05, 0.05, 1.3, 10]} />
          <meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.42, 0.34]}>
          <boxGeometry args={[1.4, 0.06, 0.08]} />
          <meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.42, -0.34]}>
          <boxGeometry args={[1.4, 0.06, 0.08]} />
          <meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.4} />
        </mesh>
      </group>
      {onBench && (
        <Html position={[0, 1.55, 0]} center distanceFactor={9}>
          <div className="scene-label">BANCO DE TRABALHO · bloco aberto = {flags.includes('deck') ? 'sim' : 'não'}</div>
        </Html>
      )}
      {/* bandeja de peças */}
      <RoundedBox args={[0.5, 0.06, 0.34]} radius={0.015} position={[0.66, 0.93, 0.3]}>
        <meshStandardMaterial color="#6d747e" metalness={0.85} roughness={0.4} />
      </RoundedBox>
    </group>
  );
}

/** prateleira com as caixas das peças que você já comprou */
function Shelf({ inventory }: { inventory: string[] }) {
  const boxes = Math.min(9, inventory.length);
  return (
    <group position={[-2.9, 0, 3.1]} rotation-y={0.2}>
      {[0.45, 1.05, 1.65, 2.25].map((y, r) => (
        <group key={r}>
          <mesh position={[0, y, 0]}>
            <boxGeometry args={[1.9, 0.05, 0.55]} />
            <meshStandardMaterial color="#3a4048" metalness={0.5} roughness={0.6} />
          </mesh>
          {Array.from({ length: 3 }, (_, i) => r * 3 + i).filter(i => i < boxes).map(i => (
            <mesh key={i} position={[-0.6 + (i % 3) * 0.6, y + 0.14, 0]}>
              <boxGeometry args={[0.42, 0.22, 0.34]} />
              <meshStandardMaterial color={i % 2 ? '#b0542a' : '#4a5c72'} roughness={0.74} metalness={0.12} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 1.35, -0.16]}>
        <boxGeometry args={[1.94, 2.7, 0.05]} />
        <meshStandardMaterial color="#252a31" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** elevador de 2 colunas: os braços sobem com o carro */
function Lift({ up, liftF }: { up: boolean; liftF: number }) {
  const arm = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (arm.current) arm.current.position.y = damp(arm.current.position.y, up ? 0.36 + liftF : 0.1, 6, dt);
  });
  return (
    <group>
      {[-1.4, 1.4].map((x, i) => (
        <group key={i} position={[x, 0, 0]}>
          <mesh position={[0, 1.5, -1.9]}>
            <boxGeometry args={[0.26, 3, 0.3]} />
            <meshStandardMaterial color="#2d333b" metalness={0.6} roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.5, 1.9]}>
            <boxGeometry args={[0.26, 3, 0.3]} />
            <meshStandardMaterial color="#2d333b" metalness={0.6} roughness={0.55} />
          </mesh>
          <mesh position={[0, 2.98, 0]}>
            <boxGeometry args={[0.3, 0.16, 4.2]} />
            <meshStandardMaterial color="#20252c" metalness={0.6} roughness={0.6} />
          </mesh>
        </group>
      ))}
      <group ref={arm}>
        {[[-0.95, -1.55], [0.95, -1.55], [-0.95, 1.55], [0.95, 1.55]].map(([x, z], i) => (
          <mesh key={i} position={[x * 0.72, 0, z]} rotation-y={z > 0 ? 0 : Math.PI}>
            <boxGeometry args={[0.7, 0.07, 0.17]} />
            <meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** dyno de rolo: aparece quando você roda no banco */
function Dyno({ active, rpm }: { active: boolean; rpm: number }) {
  const rollers = useRef<THREE.Group>(null);
  const fan = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (active && rollers.current) rollers.current.rotation.x -= (rpm / 60) * Math.PI * 2 * dt * 0.03;
    if (fan.current) fan.current.rotation.z += dt * (active ? 26 : 3);
  });
  if (!active) return null;
  return (
    <group position={[0, 0, -1.34]}>
      <group ref={rollers}>
        {[-0.55, 0.55].map((x, i) => (
          <mesh key={i} position={[x, 0.14, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.19, 0.19, 0.42, 26]} />
            <meshStandardMaterial color="#5d646e" metalness={0.9} roughness={0.32} />
          </mesh>
        ))}
      </group>
      <RoundedBox args={[1.9, 0.2, 0.9]} radius={0.03} position={[0, 0.02, 0]}>
        <meshStandardMaterial color="#2b3038" metalness={0.6} roughness={0.55} />
      </RoundedBox>
      <group position={[0, 0.72, -1.15]} ref={fan}>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} rotation-z={(i / 5) * Math.PI * 2} position={[0, 0, 0]}>
            <boxGeometry args={[0.06, 0.5, 0.02]} />
            <meshStandardMaterial color="#8d949d" metalness={0.8} roughness={0.4} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.72, -1.32]}>
        <torusGeometry args={[0.34, 0.045, 8, 24]} />
        <meshStandardMaterial color="#3a4048" metalness={0.7} roughness={0.5} />
      </mesh>
    </group>
  );
}

export const GARAGE_SHOTS: Record<string, { pos: [number, number, number]; tgt: [number, number, number]; label: string }> = {
  '3quatro': { pos: [3.5, 2.0, 4.3], tgt: [0, 0.72, 0], label: '3/4' },
  frente:   { pos: [0.2, 1.35, -5.0], tgt: [0, 0.7, -0.4], label: 'frente' },
  lateral:  { pos: [5.6, 1.15, 0.1], tgt: [0, 0.62, 0], label: 'lateral' },
  motor:    { pos: [1.5, 1.55, -1.6], tgt: [0, 0.95, -0.35], label: 'motor' },
  banco:    { pos: [2.6, 1.15, 3.4], tgt: [1.42, 0.35, 2.35], label: 'bancada' },
  rodas:    { pos: [-2.6, 0.62, -2.5], tgt: [0.5, 0.34, -1.34], label: 'rodas' },
  sobeCarro:{ pos: [0.05, 4.6, 0.35], tgt: [0, 0.4, 0], label: 'de cima' },
};

/**
 * A câmera só faz homing quando alguém PEDE (operação selecionada, preset,
 * operação em execução). Enquanto o jogador arrasta, ela fica parada —
 * senão o OrbitControls é sobrescrito todo frame e parece que o jogo
 * "não deixa mexer no carro".
 */
function CameraRig() {
  const { camera } = useThree();
  const sel = useGame(s => s.selectedOp);
  const flags = useGame(s => s.flags);
  const running = useGame(s => s.runningOp?.id ?? null);
  const shot = useGame(s => s.camShot);
  const turntable = useGame(s => s.turntable);
  const controls = useRef<any>(null);
  const wantPos = useRef(new THREE.Vector3(3.6, 2.1, 4.2));
  const wantTgt = useRef(new THREE.Vector3(0, 0.75, 0));
  const homing = useRef(true);
  const grabbing = useRef(false);

  useEffect(() => {
    const op = sel ? OP_BY_ID.get(sel) : null;
    if (op) {
      const onBench = flags.includes('engineOut') && (op.group === 'bench' || op.target === 'benchBlock');
      const base = onBench ? new THREE.Vector3(1.42, 0.95, 2.35) : new THREE.Vector3(0, flags.includes('onLift') ? 0.62 : 0, 0);
      wantTgt.current.set(base.x + op.focus[0], base.y + op.focus[1], base.z + op.focus[2]);
      const dist = op.dist ?? 1.6;
      wantPos.current.set(
        wantTgt.current.x + (op.focus[0] >= 0 ? dist : -dist) * 0.85,
        wantTgt.current.y + dist * 0.6,
        wantTgt.current.z + dist * 0.9,
      );
      homing.current = true;
    } else if (shot && GARAGE_SHOTS[shot]) {
      const p = GARAGE_SHOTS[shot];
      wantPos.current.set(...p.pos);
      wantTgt.current.set(...p.tgt);
      homing.current = true;
    }
  }, [sel, shot, flags]);

  // operação começando: enquadra sozinha uma vez, depois devolve o mouse pro jogador
  useEffect(() => { if (running) homing.current = true; }, [running]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!homing.current || grabbing.current) return;
    const d = Math.min(dt, 1 / 20);
    const k = 1 - Math.exp(-3.4 * d);
    camera.position.x += (wantPos.current.x - camera.position.x) * k;
    camera.position.y += (wantPos.current.y - camera.position.y) * k;
    camera.position.z += (wantPos.current.z - camera.position.z) * k;
    c?.target?.lerp(wantTgt.current, k);
    c?.update?.();
    if (camera.position.distanceTo(wantPos.current) < 0.02) homing.current = false;
  });

  return (
    <OrbitControls
      ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={0.09}
      autoRotate={turntable && !grabbing.current} autoRotateSpeed={0.55}
      minDistance={0.45} maxDistance={14} maxPolarAngle={1.53} minPolarAngle={0.06}
      onStart={() => { grabbing.current = true; homing.current = false; }}
      onEnd={() => { grabbing.current = false; }}
    />
  );
}

export function GarageScene({ spec, spin, rpm, dynoMode }:
  { spec: EngineSpec; spin: React.MutableRefObject<Spin>; rpm: number; dynoMode: boolean }) {
  const flags = useGame(s => s.flags);
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const inventory = useGame(s => s.inventory);
  const paint = useGame(s => s.paint);
  const mode = useGame(s => s.mode);
  const selectedOp = useGame(s => s.selectedOp);
  const runningOp = useGame(s => s.runningOp);
  const selectOp = useGame(s => s.selectOp);
  const startOp = useGame(s => s.startOp);
  const opState = useGame(s => s.opState);
  const explode = useGame(s => s.explode);

  const paintDef = useMemo(() => {
    const P = [
      { id: 'azul-metálico', hex: '#1d3f8f', m: 0.92, r: 0.28 }, { id: 'vermelho', hex: '#a80f14', m: 0.85, r: 0.24 },
      { id: 'amarelo', hex: '#e8b407', m: 0.7, r: 0.3 }, { id: 'branco-perola', hex: '#e9ecee', m: 0.55, r: 0.26 },
      { id: 'preto', hex: '#0e1013', m: 0.95, r: 0.18 }, { id: 'verde', hex: '#14623f', m: 0.8, r: 0.3 },
      { id: 'prata', hex: '#b8bec4', m: 1, r: 0.22 }, { id: 'laranja', hex: '#e0560a', m: 0.75, r: 0.28 },
    ];
    return P.find(p => p.id === paint) ?? P[0];
  }, [paint]);

  return (
    <>
      <color attach="background" args={['#07090c']} />
      <fog attach="fog" args={['#0a0d12', 12, 34]} />
      <StudioEnv />
      <ambientLight intensity={0.28} color="#b8c8e0" />
      <spotLight position={[3.4, 6.2, 2.2]} angle={0.75} penumbra={0.7} intensity={62} color="#fff0d8"
        castShadow={gfx.shadows} shadow-mapSize={gfx.reflect ? [1024, 1024] : [512, 512]} shadow-bias={-0.0008} />
      <spotLight position={[-4.2, 5.4, -2.4]} angle={0.8} penumbra={0.8} intensity={38} color="#cfe0ff" />
      <pointLight position={[1.42, 1.9, 2.35]} intensity={12} color="#ffe1b0" distance={5} />
      <pointLight position={[0, 1.4, -1.4]} intensity={9} color="#9fd0ff" distance={4.5} />

      <Floor />
      <Walls />
      <Lift up={flags.includes('onLift')} liftF={0} />
      <Workbench flags={flags} spec={spec} />
      <Shelf inventory={inventory} />
      <Dyno active={dynoMode} rpm={rpm} />

      <CarModel
        spec={spec} flags={flags} owned={owned} paintHex={paintDef.hex}
        paintMetal={paintDef.m} paintRough={paintDef.r}
        mode="garage" spin={spin} rpm={rpm} opState={opState} explode={explode}
        runningOp={runningOp?.id ?? null}
        onPick={id => { selectOp(id); }}
      />

      {gfx.mid && (
        <ContactShadows position={[0, 0.012, 0]} opacity={0.62} scale={13} blur={2.4} far={2.4}
          resolution={gfx.reflect ? 512 : 256} color="#000" />
      )}
      <CameraRig />

      {/* painel flutuante: operação selecionada */}
      {selectedOp && !runningOp && (
        <Html position={[0, 2.3, -0.4]} center distanceFactor={11} zIndexRange={[40, 0]}>
          <OpBubble id={selectedOp} onGo={() => startOp(selectedOp)} onClose={() => selectOp(null)} />
        </Html>
      )}
      {mode === 'dyno' && (
        <Html position={[0, 2.5, 1.6]} center distanceFactor={12}>
          <div className="scene-label">BANCO DE FORÇA · rolos girando com o motor</div>
        </Html>
      )}
    </>
  );
}

function OpBubble({ id, onGo, onClose }: { id: string; onGo: () => void; onClose: () => void }) {
  const op = OP_BY_ID.get(id)!;
  const selfService = useGame(s => s.selfService);
  const cost = Math.round((op.minutes / 60) * (selfService ? 0 : 195));
  return (
    <div className="bubble">
      <b>{op.label}</b>
      <span>{op.tool === 'manual' ? 'sem ferramenta' : `chave ${op.tool}`}
        {op.bolts ? ` · ${op.bolts} parafusos` : ''} · {op.minutes} min
        {cost ? ` · R$ ${cost}` : ' · sem custo de mão de obra'}</span>
      {op.hazard && <em>⚠ {op.hazard}</em>}
      <div className="bubble-row">
        <button onClick={onGo}>Fazer</button>
        <button className="ghost" onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}
