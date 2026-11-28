import * as THREE from 'three';
import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { MAT, tubeFrom, useDisposable, washerGeo, PaintMaterial } from './lib';
import type { EngineSpec } from '@/sim/types';
import type { Spin } from '@/state/spin';

/* ============================================================
   MOTOR PROCEDURAL — I4 transversal, virabrequim no eixo X.
   Cinemática real de biela-manivela nos pistões:
       y = r·cos θ + √(l² − (r·sin θ)²)
   As peças aparecem/somem conforme as flags de desmontagem, então
   abrir o bloco revela pistões, bielas, virabrequim e comando.
   ============================================================ */

export const BORE = { r: 0.0442, stroke: 0.0865, rod: 0.138, spacing: 0.098 };
const PISTON_X = [-1.5, -0.5, 0.5, 1.5].map(k => k * BORE.spacing);
const PHASE = [0, Math.PI, Math.PI, 0];



interface Props {
  spec: EngineSpec;
  flags: string[];
  owned: Record<string, string | undefined>;
  spin: MutableRefObject<Spin>;
  rpm?: number;
  onBench?: boolean;
  slow?: number;
  explode?: number;
}

function Bolts({ count, radius, y = 0, size = 0.009, color = '#7e858f' }:
  { count: number; radius: number; y?: number; size?: number; color?: string }) {
  const geo = useDisposable(() => new THREE.CylinderGeometry(size, size * 0.9, size * 1.6, 6), [size]);
  const pts = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, y, Math.sin(a) * radius] as const;
  }), [count, radius, y]);
  return (
    <>
      {pts.map((p, i) => (
        <mesh key={i} geometry={geo} position={[p[0], p[1], p[2]]} rotation-x={Math.PI / 2}>
          <meshStandardMaterial color={color} metalness={0.95} roughness={0.32} />
        </mesh>
      ))}
    </>
  );
}

function Piston({ i, spin, show, compact = false }:
  { i: number; spin: MutableRefObject<Spin>; show: boolean; compact?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const rodRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g || !show) return;
    const a = spin.current.angle + PHASE[i];
    const r = BORE.stroke, l = BORE.rod;
    const y = r * Math.cos(a) + Math.sqrt(Math.max(4e-4, l * l - (r * Math.sin(a)) ** 2)) - l;
    g.position.y = y;
    if (rodRef.current) {
      const pinY = r * Math.cos(a);
      rodRef.current.position.y = (pinY + (y + l)) * 0.5 - l;
      rodRef.current.rotation.z = Math.asin(THREE.MathUtils.clamp((r * Math.sin(a)) / l, -1, 1));
    }
  });
  return (
    <group position={[PISTON_X[i], 0, 0]} visible={show}>
      <group ref={ref}>
        <mesh castShadow>
          <cylinderGeometry args={[BORE.r * 0.98, BORE.r * 0.95, 0.05, 20]} />
          <meshStandardMaterial color="#d6dbe2" metalness={0.93} roughness={0.2} />
        </mesh>
        {[-0.014, -0.006, 0.002].map((dy, k) => (
          <mesh key={k} position={[0, dy, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[BORE.r * 0.99, 0.0022, 6, 20]} />
            <meshStandardMaterial color="#1d2126" metalness={0.6} roughness={0.5} />
          </mesh>
        ))}
        <mesh ref={rodRef} position={[0, -0.07, 0]}>
          <boxGeometry args={[0.016, 0.15, 0.02]} />
          <meshStandardMaterial color="#9aa3ad" metalness={0.94} roughness={0.24} />
        </mesh>
        <mesh position={[0, -0.14, 0]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.019, 0.019, 0.024, 14]} />
          <meshStandardMaterial color="#b6bdc6" metalness={0.95} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );
}

export function EngineAssembly({ spec, flags, owned, spin, rpm = 0, onBench = false, slow = 1, explode = 0 }: Props) {
  /* Vista explodida: cada subsystem sai do lugar na mesma proporção. Serve pra
     ENXERGAR o que a lista de operações fala — pistão, comando, turbo, volante. */
  const ex = Math.max(0, Math.min(1, explode));
  const crankRef = useRef<THREE.Group>(null);
  const camRef = useRef<THREE.Group>(null);
  const turboRef = useRef<THREE.Group>(null);

  const f = (x: string) => flags.includes(x);
  const open = f('deck') || f('head');
  const sumpOpen = f('sump');
  const coverOff = f('cover');
  const camOut = f('timingOut');
  const headOff = f('head');
  const intakeOff = f('manifoldOut');
  const tubeOff = f('intakeTube');
  const headerOff = f('header');
  const flyOut = f('flywheelSide');
  const clutchOut = f('clutchOut');
  const pistonsOut = f('pistonsOut');
  const crankOut = f('crankOut');
  const hasTurbo = spec.turboFlowLbMin > 0;
  const bigTurbo = !!owned.turbo?.includes('g35');

  useFrame((_, dt) => {
    const d = Math.min(dt, 1 / 30);
    if (rpm > 40) spin.current.angle += (rpm / 60) * Math.PI * 2 * d * (onBench ? slow : 1);
    const a = spin.current.angle;
    if (crankRef.current) crankRef.current.rotation.x = a;
    if (camRef.current) camRef.current.rotation.x = -a * 0.5;
    if (turboRef.current) turboRef.current.rotation.x += d * Math.min(1, rpm / 900) * 42;
  });

  const boreGeo = useDisposable(() => new THREE.CylinderGeometry(BORE.r, BORE.r, 0.11, 20, 1, true), []);
  const headBoreGeo = useDisposable(() => new THREE.CylinderGeometry(BORE.r * 0.62, BORE.r * 0.5, 0.06, 14, 1, true), []);
  const runners = useDisposable(() => new THREE.BufferGeometry(), []);
  void runners;

  const intakeRunnerGeos = useMemo(() => PISTON_X.map(x => tubeFrom([
    [x, -0.015, -0.035], [x, -0.06, -0.07], [x * 0.85, -0.095, -0.05],
  ], 0.0155, 10, 8)), []);
  const headerGeos = useMemo(() => PISTON_X.map((x, i) => tubeFrom([
    [x, 0.055, 0.02], [x * 0.72, 0.0, -0.055], [x * 0.42, -0.055, -0.1], [0, -0.08, -0.135],
    [0.01 * (i % 2 ? 1 : -1), -0.095, -0.16],
  ], 0.0152, 16, 8)), []);
  const collectorGeo = useMemo(() => tubeFrom([[0, -0.095, -0.16], [0.01, -0.16, -0.24], [0.01, -0.235, -0.3]], 0.028, 10, 10), []);
  const intakeTubeGeo = useMemo(() => tubeFrom([
    [0.12, 0.315, 0.22], [0.19, 0.34, 0.33], [0.23, 0.29, 0.44], [0.22, 0.235, 0.5],
  ], 0.033, 16, 12), []);
  const hoseGeo = useMemo(() => tubeFrom([[0.11, 0.15, -0.24], [0.02, 0.2, -0.34], [-0.07, 0.15, -0.42]], 0.017, 10, 8), []);
  const oilLineGeo = useMemo(() => tubeFrom([[-0.05, 0.06, -0.32], [-0.12, 0.1, -0.24], [-0.16, 0.07, -0.06]], 0.008, 8, 6), []);

  return (
    <group>
      {/* ---------------- bloco ---------------- */}
      <group>
        <RoundedBox args={[0.36, 0.3, 0.44]} radius={0.022} smoothness={3} position={[0, 0.02, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#9ba3ad" metalness={0.7} roughness={0.56} />
        </RoundedBox>
        {[-0.13, -0.045, 0.045, 0.13].map((z, i) => (
          <mesh key={i} position={[0, -0.02, z]}>
            <boxGeometry args={[0.366, 0.2, 0.012]} />
            <meshStandardMaterial color="#8b939d" metalness={0.66} roughness={0.64} />
          </mesh>
        ))}
        {/* camisas */}
        {open && !pistonsOut && PISTON_X.map((x, i) => (
          <group key={i} position={[x, 0.115, 0]}>
            <mesh geometry={boreGeo}>
              <meshStandardMaterial color="#2b2f36" metalness={0.45} roughness={0.45} side={THREE.DoubleSide} />
            </mesh>
            <mesh geometry={washerGeo(0.047, 0.011, 0.006, 22)} position={[0, 0.06, 0]}>
              <meshStandardMaterial color="#c3c9d1" metalness={0.95} roughness={0.15} />
            </mesh>
          </group>
        ))}
        {/* pistões animados: visíveis com o bloco aberto, sem cabeçote */}
        {open && !pistonsOut && PISTON_X.map((_, i) => (
          <Piston key={i} i={i} spin={spin} show={headOff && !pistonsOut} />
        ))}
        {/* cárter */}
        {!sumpOpen ? (
          <group position={[0, -0.11 * ex, 0]}>
            <RoundedBox args={[0.34, 0.13, 0.4]} radius={0.018} smoothness={2} position={[0, -0.19, 0.01]}>
              <meshStandardMaterial {...MAT.castAlu} color="#767e88" />
            </RoundedBox>
            <mesh position={[0.0, -0.252, 0.07]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.013, 0.013, 0.03, 6]} />
              <meshStandardMaterial {...MAT.steel} color="#5c636d" />
            </mesh>
          </group>
        ) : (
          <group>
            <mesh position={[0, -0.128, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.155, 0.007, 6, 26]} />
              <meshStandardMaterial color="#4b515a" metalness={0.7} roughness={0.5} />
            </mesh>
            {/* virabrequim exposto */}
            {!crankOut && (
              <group ref={crankRef} position={[0, -0.06, 0]}>
                <mesh rotation-z={Math.PI / 2}>
                  <cylinderGeometry args={[0.024, 0.024, 0.42, 16]} />
                  <meshStandardMaterial color="#8f97a2" metalness={0.98} roughness={0.14} />
                </mesh>
                {PISTON_X.map((x, i) => (
                  <group key={i} position={[x, 0, 0]}>
                    {[0, Math.PI].map((a, k) => (
                      <mesh key={k} rotation={[a + PHASE[i], 0, 0]}>
                        <boxGeometry args={[0.022, 0.088, 0.05]} />
                        <meshStandardMaterial color="#6e7681" metalness={0.9} roughness={0.32} />
                      </mesh>
                    ))}
                    <mesh position={[0, Math.cos(PHASE[i]) * 0.043, 0]} rotation-z={Math.PI / 2}>
                      <cylinderGeometry args={[0.016, 0.016, 0.05, 12]} />
                      <meshStandardMaterial color="#a9b1bb" metalness={0.98} roughness={0.1} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}
            {crankOut && (
              <mesh position={[0.34, -0.06, 0]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.03, 0.03, 0.4, 14]} />
                <meshStandardMaterial color="#7f8792" metalness={0.95} roughness={0.22} />
              </mesh>
            )}
          </group>
        )}
      </group>

      {/* ---------------- cabeçote ---------------- */}
      {!headOff ? (
        <group position={[0, 0.225 + 0.2 * ex, 0.02 * ex]}>
          <RoundedBox args={[0.35, 0.115, 0.42]} radius={0.014} smoothness={2}>
            <meshStandardMaterial color="#a7aeb8" metalness={0.72} roughness={0.48} />
          </RoundedBox>
          {!coverOff ? (
            <group position={[0, 0.078, 0]}>
              <RoundedBox args={[0.3, 0.055, 0.36]} radius={0.016} smoothness={3} castShadow>
                {bigTurbo
                  ? <PaintMaterial hex="#7b3f00" metalness={0.6} roughness={0.34} />
                  : <meshStandardMaterial color="#2c3138" metalness={0.5} roughness={0.54} />}
              </RoundedBox>
              <mesh position={[0.15, 0.03, 0.12]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.016, 0.016, 0.03, 12]} />
                <meshStandardMaterial {...MAT.alloy} color="#c9ccd2" />
              </mesh>
              <group position={[0, 0.03, 0]}>
                <Bolts count={5} radius={0.128} size={0.008} />
              </group>
            </group>
          ) : (
            <>
              {/* molas de válvula + comando */}
              {PISTON_X.map((x, i) => (
                <group key={i} position={[x, 0.05, 0]}>
                  {[-0.026, 0.026].map((z, k) => (
                    <group key={k} position={[0, 0, z]}>
                      <mesh>
                        <cylinderGeometry args={[0.011, 0.012, 0.028, 10]} />
                        <meshStandardMaterial color={owned.valvesprings ? '#d9a441' : '#8d949d'} metalness={0.9} roughness={0.28} />
                      </mesh>
                      <mesh position={[0, 0.018, 0]}>
                        <cylinderGeometry args={[0.005, 0.005, 0.05, 8]} />
                        <meshStandardMaterial color="#3f454d" metalness={0.9} roughness={0.35} />
                      </mesh>
                      {!camOut && <mesh geometry={headBoreGeo} position={[0, -0.03, 0]} visible={false} />}
                    </group>
                  ))}
                </group>
              ))}
              {!camOut && (
                <group ref={camRef} position={[0, 0.055, 0]}>
                  <mesh rotation-z={Math.PI / 2}>
                    <cylinderGeometry args={[0.011, 0.011, 0.36, 12]} />
                    <meshStandardMaterial color="#6c737d" metalness={0.94} roughness={0.22} />
                  </mesh>
                  {PISTON_X.map((x, i) => (
                    <group key={i} position={[x, 0, 0]}>
                      {[-0.026, 0.026].map((z, k) => (
                        <mesh key={k} position={[0, 0, z]} rotation={[PHASE[i] + k * 1.9, 0, 0]}>
                          <sphereGeometry args={[0.0155, 12, 10]} />
                          <mesh scale={[0.9, 2.5, 0.7]}>
                            <meshStandardMaterial color={owned.cam ? '#8b5a2b' : '#7d848e'} metalness={0.92} roughness={0.24} />
                          </mesh>
                        </mesh>
                      ))}
                    </group>
                  ))}
                </group>
              )}
            </>
          )}
          {(owned.plugs || owned.coil) && !coverOff && PISTON_X.map((x, i) => (
            <group key={i} position={[x, 0.115, 0.03]}>
              <mesh>
                <cylinderGeometry args={[0.0085, 0.0085, 0.05, 10]} />
                <meshStandardMaterial color="#e8e2d2" metalness={0.3} roughness={0.5} />
              </mesh>
              <RoundedBox args={[0.03, 0.05, 0.028]} radius={0.006} position={[0, 0.048, 0]}>
                <meshStandardMaterial color={owned.coil ? '#c2161d' : '#22262c'} roughness={0.44} metalness={0.28} />
              </RoundedBox>
            </group>
          ))}
        </group>
      ) : (
        <>
          {/* junta do cabeçote no bloco */}
          <mesh position={[0, 0.172, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.35, 0.42]} />
            <meshStandardMaterial color={owned.headgasket ? '#b7791f' : '#6d5a3a'} metalness={0.85}
              roughness={0.32} side={THREE.DoubleSide} />
          </mesh>
          {/* cabeçote de lado, no banco, se estiver em serviço */}
          {f('headWork') && (
            <group position={[0.44, -0.02, 0.1]} rotation={[0, 0, -Math.PI / 2]}>
              <RoundedBox args={[0.34, 0.11, 0.4]} radius={0.014} smoothness={2}>
                <meshStandardMaterial color="#9aa2ac" metalness={0.72} roughness={0.46} />
              </RoundedBox>
              {PISTON_X.map((x, i) => (
                <group key={i} position={[x, 0.06, 0]}>
                  {[-0.024, 0.024].map((z, k) => (
                    <mesh key={k} position={[0, 0, z]}>
                      <cylinderGeometry args={[0.012, 0.012, 0.05, 10]} />
                      <meshStandardMaterial color="#5d646e" metalness={0.9} roughness={0.3} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
          )}
        </>
      )}

      {/* ---------------- admissão ---------------- */}
      {!intakeOff && (
        <group position={[0, 0.36 + 0.36 * ex, 0.13 + 0.2 * ex]}>
          <RoundedBox args={[0.3, 0.075, 0.12]} radius={0.03} smoothness={3}>
            <meshStandardMaterial color="#2f343c" metalness={0.35} roughness={0.54} />
          </RoundedBox>
          {PISTON_X.map((_, i) => (
            <mesh key={i} geometry={intakeRunnerGeos[i]}>
              <meshStandardMaterial color="#3a4048" roughness={0.5} metalness={0.3} />
            </mesh>
          ))}
          {(owned.regulator || owned.injectors) && (
            <group>
              <mesh position={[0, 0.052, -0.03]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.012, 0.012, 0.3, 10]} />
                <meshStandardMaterial {...MAT.alloy} color="#b9c0c9" />
              </mesh>
              {PISTON_X.map((x, i) => (
                <mesh key={i} position={[x, 0.03, -0.035]}>
                  <cylinderGeometry args={[0.006, 0.005, 0.04, 8]} />
                  <meshStandardMaterial color="#20242a" metalness={0.5} roughness={0.48} />
                </mesh>
              ))}
              <mesh geometry={oilLineGeo} position={[0.06, -0.02, -0.28]}>
                <meshStandardMaterial color="#c9a227" metalness={0.7} roughness={0.4} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* ---------------- tubo de admissão / filtro / borboleta ---------------- */}
      {!tubeOff && (
        <group>
          <mesh geometry={intakeTubeGeo}>
            <meshStandardMaterial color={owned.intake ? '#9fb2c8' : '#3c424a'}
              metalness={owned.intake ? 0.9 : 0.32} roughness={owned.intake ? 0.22 : 0.58} />
          </mesh>
          <mesh position={[0.22, 0.235, 0.52]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.045, 0.042, 0.05, 18]} />
            <meshStandardMaterial color={owned.throttle ? '#c9a227' : '#525a64'} metalness={0.9} roughness={0.28} />
          </mesh>
          <group position={[0.22, 0.235, 0.62]}>
            {owned.airfilter?.includes('cone') ? (
              <mesh rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.06, 0.05, 0.09, 18]} />
                <meshStandardMaterial color="#d8b23a" roughness={0.72} metalness={0.12} />
              </mesh>
            ) : (
              <RoundedBox args={[0.14, 0.12, 0.1]} radius={0.02} smoothness={2}>
                <meshStandardMaterial color="#1b1f25" roughness={0.78} metalness={0.06} />
              </RoundedBox>
            )}
          </group>
        </group>
      )}

      {/* ---------------- escapamento / turbo ---------------- */}
      {!headerOff ? (
        <group position={[0, 0.175 + 0.12 * ex, -0.14 - 0.28 * ex]}>
          {PISTON_X.map((_, i) => (
            <mesh key={i} geometry={headerGeos[i]}>
              <meshStandardMaterial color={owned.header ? '#b5651d' : '#59606a'}
                metalness={owned.header ? 0.92 : 0.7} roughness={owned.header ? 0.28 : 0.6} />
            </mesh>
          ))}
          <mesh geometry={collectorGeo}>
            <meshStandardMaterial color="#6b7280" metalness={0.85} roughness={0.42} />
          </mesh>
        </group>
      ) : (
        <mesh geometry={collectorGeo} position={[0, 0.175, -0.14]}>
          <meshStandardMaterial color="#4a5058" metalness={0.8} roughness={0.5} />
        </mesh>
      )}

      {hasTurbo && (
        <group position={[0.05, 0.02, -0.31]}>
          <mesh rotation-y={Math.PI / 2}>
            <torusGeometry args={[0.062, 0.031, 10, 22]} />
            <meshStandardMaterial color={bigTurbo ? '#b7c0cc' : '#8d949d'} metalness={0.96} roughness={0.2} />
          </mesh>
          <mesh rotation-z={Math.PI / 2} position={[0.022, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.037, 0.07, 18]} />
            <meshStandardMaterial color="#98a0aa" metalness={0.9} roughness={0.32} />
          </mesh>
          <group ref={turboRef} rotation-z={Math.PI / 2} position={[-0.032, -0.005, 0]}>
            <mesh>
              <cylinderGeometry args={[0.04, 0.028, 0.06, 18]} />
              <meshStandardMaterial color="#5d646e" metalness={0.72} roughness={0.52} />
            </mesh>
            {Array.from({ length: 7 }, (_, i) => (
              <mesh key={i} rotation={[0, (i / 7) * Math.PI * 2, 0]} position={[0, 0, 0]}>
                <boxGeometry args={[0.05, 0.004, 0.014]} />
                <meshStandardMaterial color="#c8a05a" metalness={0.95} roughness={0.22} />
              </mesh>
            ))}
          </group>
          {owned.wastegate && (
            <group position={[0.02, 0.062, -0.055]}>
              <mesh rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.028, 0.028, 0.05, 14]} />
                <meshStandardMaterial color="#c9ccd2" metalness={0.85} roughness={0.28} />
              </mesh>
            </group>
          )}
          <mesh geometry={oilLineGeo}>
            <meshStandardMaterial {...MAT.hose} />
          </mesh>
        </group>
      )}

      {/* ---------------- frente: polias, correia, alternador ---------------- */}
      <group position={[0, 0.02 + 0.04 * ex, -0.25 - 0.24 * ex]}>
        <mesh rotation-x={Math.PI / 2} position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.024, 22]} />
          <meshStandardMaterial color="#3d434b" metalness={0.6} roughness={0.48} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position={[0.01, 0.245, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.02, 22]} />
          <meshStandardMaterial {...MAT.steel} color="#767e88" />
        </mesh>
        {!camOut && (
          <mesh position={[0.006, 0.085, -0.012]} rotation-y={Math.PI / 2}>
            <torusGeometry args={[0.165, 0.0055, 6, 30]} />
            <meshStandardMaterial color="#16191d" roughness={0.9} metalness={0.05} />
          </mesh>
        )}
        <group position={[-0.125, 0.1, -0.02]}>
          <RoundedBox args={[0.09, 0.075, 0.07]} radius={0.02} smoothness={2}>
            <meshStandardMaterial color="#5a616b" metalness={0.7} roughness={0.4} />
          </RoundedBox>
          <mesh rotation-x={Math.PI / 2} position={[0, 0, 0.045]}>
            <cylinderGeometry args={[0.02, 0.02, 0.02, 14]} />
            <meshStandardMaterial {...MAT.steel} />
          </mesh>
        </group>
        <mesh geometry={hoseGeo}>
          <meshStandardMaterial {...MAT.hose} />
        </mesh>
      </group>

      {/* ---------------- volante / embreagem / sino ---------------- */}
      {!flyOut && (
        <group position={[0, -0.06 - 0.02 * ex, 0.252 + 0.3 * ex]}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.115, 0.115, 0.026, 26]} />
            <meshStandardMaterial color={owned.flywheel ? '#b8712a' : '#6d747e'}
              metalness={0.9} roughness={owned.flywheel ? 0.28 : 0.48} />
          </mesh>
          <Bolts count={8} radius={0.055} size={0.0075} />
        </group>
      )}
      {!clutchOut && (
        <group position={[0, -0.06, 0.3]}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.1, 0.1, 0.012, 24]} />
            <meshStandardMaterial color="#3b4046" metalness={0.5} roughness={0.68} />
          </mesh>
          {Array.from({ length: 4 }, (_, i) => (
            <mesh key={i} position={[Math.cos(i * 1.6) * 0.07, Math.sin(i * 1.6) * 0.07, 0.014]}>
              <boxGeometry args={[0.03, 0.012, 0.014]} />
              <meshStandardMaterial color={owned.clutch ? '#c9a227' : '#8d949d'} metalness={0.9} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )}
      {owned.transbrake && (
        <group position={[0.115, -0.055, 0.33]}>
          <RoundedBox args={[0.06, 0.06, 0.05]} radius={0.012} smoothness={2}>
            <meshStandardMaterial color="#1a2c4a" metalness={0.6} roughness={0.38} />
          </RoundedBox>
        </group>
      )}
      <group position={[0, 0.02, 0.345]}>
        <RoundedBox args={[0.3, 0.2, 0.1]} radius={0.03} smoothness={2}>
          <meshStandardMaterial color="#4b515a" metalness={0.62} roughness={0.52} />
        </RoundedBox>
      </group>
    </group>
  );
}
