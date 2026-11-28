import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Preload } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { GarageScene } from './three/GarageScene';
import { TrackScene } from './three/TrackScene';
import { useGame, useSpec } from './state/store';
import { bus, useRace, configureRun, stageTree } from './state/race';
import type { Spin } from './state/spin';
import { CAR_CLASSES } from '@/sim/drag';
import { engineAudio } from './audio/engineAudio';
import { PAINTS } from './sim/parts';
import { gfx, gfxInfo, useGfx, type GfxMode } from './state/quality';
import { SelfCheck, type ProbeResult } from './three/SelfCheck';
import { Shop } from './ui/Shop';
import { GaragePanel, SpecCard } from './ui/GaragePanel';
import { DynoPanel } from './ui/DynoPanel';
import { TrackHUD } from './ui/TrackHUD';
import { GARAGE_SHOTS } from './three/GarageScene';

/* ============================================================
   APP. Uma rAF única (fora do Canvas) cuida de:
     · progresso das operações da garagem
     · varredura de giro do banco de dyno (anima pistões + rolos + som)
     · áudio do motor
     · teclado
   A física da corrida roda no useFrame do Canvas, em passos fixos.
   ============================================================ */

const MODES = [
  { id: 'garage', label: 'Garagem', hint: 'desmonte, baixe o motor, instale peça' },
  { id: 'shop', label: 'Loja', hint: 'catálogo de preparação' },
  { id: 'dyno', label: 'Dyno & Mapa', hint: 'banco de força, boost, ponto, mistura' },
  { id: 'track', label: 'Pista', hint: 'arrancada de 402 m' },
] as const;

const set = (k: string, v: number | boolean) => { bus.input[k] = v; };

function TopBar() {
  const mode = useGame(s => s.mode);
  const setMode = useGame(s => s.setMode);
  const cash = useGame(s => s.cash);
  const damage = useGame(s => s.damage);
  const tread = useGame(s => s.tread);
  const selfService = useGame(s => s.selfService);
  const setSelf = useGame(s => s.setSelfService);
  const reset = useGame(s => s.resetAll);
  const races = useGame(s => s.races);
  const wins = useGame(s => s.wins);
  const mute = useGame(s => s.mute);
  const setMute = useGame(s => s.setMute);
  const paint = useGame(s => s.paint);
  const setPaint = useGame(s => s.setPaint);
  const log = useGame(s => s.log);

  return (
    <header className="topbar">
      <div className="brand">
        <b>ARRANCADÃO</b><span>3D</span>
        <em>garagem · dyno · 402 m</em>
      </div>
      <nav className="modes">
        {MODES.map(m => (
          <button key={m.id} className={mode === m.id ? 'active' : ''} title={m.hint}
            onClick={() => setMode(m.id)}>{m.label}</button>
        ))}
      </nav>
      <QualitySwitch />
      <div className="paintbox" title="cor da pintura">
        {PAINTS.map(p => (
          <button key={p.id} className={paint === p.id ? 'on' : ''} style={{ background: p.hex }}
            onClick={() => setPaint(p.id)} title={p.name} />
        ))}
      </div>
      <div className="vitals">
        <div className="vital">
          <span>motor</span>
          <i className={`meter ${damage > 55 ? 'bad' : damage > 20 ? 'warn' : 'ok'}`}
            style={{ ['--v' as string]: `${100 - damage}%` } as React.CSSProperties} />
        </div>
        <div className="vital">
          <span>borracha</span>
          <i className={`meter ${tread < 40 ? 'bad' : tread < 70 ? 'warn' : 'ok'}`}
            style={{ ['--v' as string]: `${tread}%` } as React.CSSProperties} />
        </div>
      </div>
      <div className="cash">
        <b>R$ {Math.round(cash).toLocaleString('pt-BR')}</b>
        <span>{races} corridas · {wins} vitórias</span>
      </div>
      <div className="opts">
        <button className={selfService ? 'on' : ''} onClick={() => setSelf(!selfService)}
          title="sem pagar mão de obra, mas demora mais e você pode rasgar a rosca">
          {selfService ? 'faço eu mesmo' : 'oficina'}
        </button>
        <button className={mute ? 'on' : ''} onClick={() => { setMute(!mute); engineAudio()?.setMuted(!mute); }}>
          {mute ? 'som off' : 'som on'}
        </button>
        <button onClick={() => { if (confirm('Zerar carreira, grana e desmontagem?')) reset(); }} title="reset">↺</button>
      </div>
      <div className={`ticker log-${log[0]?.kind ?? 'info'}`}>
        {log[0]?.msg ?? 'O carro está na garagem, do jeito que chegou da rua. Comece abrindo o capô.'}
      </div>
    </header>
  );
}

/** progresso das operações, dyno, áudio e teclado */
function useGameLoops(spin: React.MutableRefObject<Spin>) {
  const dyno = useRef({ t: 0 });
  const rev = useRef(false);
  const specRef = useRef(useGame.getState());
  const mode = useGame(s => s.mode);
  const mute = useGame(s => s.mute);

  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
      const st = useGame.getState();
      specRef.current = st;
      if (k === 'shift') set('clutchIn', true);
      if (k === 'w' || k === 'arrowup') set('throttle', 1);
      if (k === 's' || k === 'arrowdown') set('brake', 1);
      if (k === ' ') set('shiftUp', true);
      if (k === 't') set('transBrake', true);
      if (k === 'n') set('nitrous', true);
      if (k === 'b') { set('throttle', 1); set('brake', 1); }
      if (k === 'r') rev.current = true;
      if (k === 'c' && st.mode === 'track') {
        const order = ['chase', 'hood', 'trackside', 'free'] as const;
        st.setCamera(order[(order.indexOf(st.camera) + 1) % order.length]);
      }
      if (k === 'enter') {
        if (st.mode === 'garage' && st.selectedOp && !st.runningOp) st.startOp(st.selectedOp);
        if (st.mode === 'dyno') st.runDynoNow();
        if (st.mode === 'track') {
          if (!bus.sim) {
            const cls = CAR_CLASSES.find(c => c.id === st.classId)!;
            configureRun(spin.current.spec!, st.tune, st.ambient,
              { name: `Rival · ${cls.name}`, et: cls.et, speedKmh: cls.speed });
          } else if (useRace.getState().phase === 'idle') stageTree();
        }
      }
      if (k === 'h') st.togglePanels();
      if (k === 'g' && st.mode !== 'track') st.setTurntable(!st.turntable);
      if (k === 'escape') st.selectOp(null);
      bus.keys.add(k);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'shift') set('clutchIn', false);
      if (k === 'w' || k === 'arrowup') set('throttle', 0);
      if (k === 's' || k === 'arrowdown') set('brake', 0);
      if (k === 'b') { set('throttle', 0); set('brake', 0); }
      if (k === ' ') set('shiftUp', false);
      if (k === 't') set('transBrake', false);
      if (k === 'n') set('nitrous', false);
      if (k === 'r') rev.current = false;
      bus.keys.delete(k);
    };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); };
  }, []);

  useEffect(() => {
    let raf = 0, prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = useGame.getState();
      if (st.runningOp) st.tickOp(dt);
      const spec = spin.current.spec!;

      if (st.mode === 'dyno' && spec) {
        const redline = Math.min(st.tune.revLimit, spec.redline + 120);
        dyno.current.t = (dyno.current.t + dt) % 4.4;
        const c = dyno.current.t;
        const target = c < 2.1 ? 1250 + (redline - 1250) * Math.pow(c / 2.1, 0.78)
          : c < 2.8 ? redline - (c - 2.1) * 1050
          : 860;
        bus.car.rpm = target;
        bus.car.throttle = c < 2.1 ? 1 : 0.08;
        bus.car.boost = spec.maxBoostBar > 0
          ? Math.min(st.tune.boostTargetBar, spec.maxBoostBar) * Math.max(0, Math.min(1, (target - spec.spoolRpm) / 1500)) * (c < 2.4 ? 1 : 0.2)
          : 0;
        spin.current.angle += (target / 60) * Math.PI * 2 * dt * 0.17;
      } else if (st.mode === 'garage' && spec) {
        const revving = rev.current || !!st.runningOp;
        const target = revving ? Math.min(st.tune.revLimit * 0.8, spec.redline * 0.85) : spec.idleRpm;
        bus.car.rpm += (target - bus.car.rpm) * Math.min(1, dt * (revving ? 8 : 2.5));
        bus.car.throttle = revving ? 1 : 0.1;
        bus.car.boost = 0;
        spin.current.angle += (bus.car.rpm / 60) * Math.PI * 2 * dt * 0.17;
      } else if (spec) {
        bus.car.rpm = bus.sim ? bus.sim.rpm : spec.idleRpm;
      }

      const a = engineAudio();
      if (a) {
        a.start();
        const inRace = !!bus.sim && bus.sim.phase !== 'idle';
        a.update({
          rpm: bus.car.rpm, throttle: bus.car.throttle,
          speed: bus.sim?.v ?? 0,
          slip: bus.sim ? Math.abs(bus.sim.omega * spec.tireRadiusM - bus.sim.v) * 12 : 0,
          boost: bus.car.boost, cylinders: spec.cylinders,
          on: st.mode === 'dyno' || st.mode === 'garage' || inRace,
          vol: mute ? 0 : 1,
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, mute]);
}

function Panels() {
  const mode = useGame(s => s.mode);
  const show = useGame(s => s.showPanels);
  const toggle = useGame(s => s.togglePanels);
  const shot = useGame(s => s.camShot);
  const setShot = useGame(s => s.setCamShot);
  const turn = useGame(s => s.turntable);
  const setTurn = useGame(s => s.setTurntable);
  const viewOnly = mode === 'garage' || mode === 'dyno';
  return (
    <>
      <div className={`panels panels-${mode}${show ? '' : ' bare'}`}>
        {mode === 'garage' && (<>{show && <GaragePanel />}{show && <SpecCard />}</>)}
        {mode === 'shop' && (show ? <Shop /> : <Minisnap label="loja" onOpen={toggle} />)}
        {mode === 'dyno' && (<>{show && <DynoPanel />}{show && <SpecCard />}</>)}
        {mode === 'track' && <TrackHUD />}
      </div>
      {/* atalhos de câmera: o carro fica no centro e você gira com o mouse */}
      {viewOnly && (
        <div className="shotbar">
          {Object.entries(GARAGE_SHOTS).map(([id, v]) => (
            <button key={id} className={shot === id ? 'on' : ''} title={v.label}
              onClick={() => setShot(shot === id ? null : id)}>{v.label}</button>
          ))}
          <button className={turn ? 'on' : ''} title="girando sozinho (tecla G)"
            onClick={() => setTurn(!turn)}>girar</button>
          <button className={show ? '' : 'on'} title="esconder/mostrar painéis (tecla H)"
            onClick={toggle}>{show ? 'só o carro' : 'painéis'}</button>
        </div>
      )}
      {!show && viewOnly && <Minisnap label="voltar aos painéis" onOpen={toggle} />}
    </>
  );
}

/** quando os painéis estão escondidos, sobra uma alça pra voltar */
function Minisnap({ label, onOpen }: { label: string; onOpen: () => void }) {
  return <button className={`minisnap ${useGame.getState().mode}`} onClick={onOpen}>{label}</button>;
}

function Scene({ spin }: { spin: React.MutableRefObject<Spin> }) {
  const mode = useGame(s => s.mode);
  const camera = useGame(s => s.camera);
  const spec = useSpec();
  spin.current.spec = spec;
  return mode === 'track' ? (
    <TrackScene spec={spec} spin={spin} camera={camera} />
  ) : (
    <GarageScene spec={spec} spin={spin} rpm={bus.car.rpm} dynoMode={mode === 'dyno'} />
  );
}

/* ============================================================
   Borda de erro da cena. Sem isso, qualquer exceção dentro do
   Canvas derrubava a árvore React inteira e sobrava só um
   retângulo preto sem explicação nenhuma.
   ============================================================ */
abstract class Bound extends Component<{ children: ReactNode; onFail?: (m: string) => void }, { err: Error | null }> {
  override state = { err: null as Error | null };
  override render(): ReactNode { return null; }
}
class SceneGuard extends Bound {
  static getDerivedStateFromError(err: Error) { return { err }; }
  override componentDidCatch(err: Error) { this.props.onFail?.(err.message); }
  override render() {
    if (this.state.err) {
      return (
        <div className="crashbox">
          <h3>A cena 3D quebrou</h3>
          <p className="mono">{String(this.state.err.message).slice(0, 400)}</p>
          <p className="dim">Isso é bug do jogo, não do seu carro. O resto da interface continua funcionando —
            dá pra ajustar mapa e peças mesmo sem a cena.</p>
          <button onClick={() => this.setState({ err: null })}>tentar de novo</button>
        </div>
      );
    }
    return this.props.children as any;
  }
}

function QualitySwitch() {
  const { info, set, mode } = useGfx();
  const modes: GfxMode[] = ['baixa', 'media', 'alta'];
  return (
    <div className="gfxbox" title={`GPU: ${info.renderer}`}>
      {modes.map(m => (
        <button key={m} className={mode === m ? 'on' : ''} onClick={() => set(m)}>{m}</button>
      ))}
      <span className="glinfo">{info.ok ? `${info.webgl2 ? 'WebGL2' : 'WebGL1'} · ${info.renderer.slice(0, 26)}` : 'SEM WebGL'}</span>
    </div>
  );
}

function Stage({ spin }: { spin: React.MutableRefObject<Spin> }) {
  const info = gfxInfo();
  const [boot, setBoot] = useState(0);
  const pushLog = useGame(s2 => s2.pushLog);
  const [live, setLive] = useState(false);
  const [slow, setSlow] = useState(false);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  useEffect(() => {
    setLive(false);
    setProbe(null);
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [boot]);
  const setMode = useGfx().set;
  const dark = !!probe && probe.mean >= 0 && probe.mean < 3.5;
  const onProbe = (r: ProbeResult) => {
    setProbe(r);
    setSlow(false);
    if (r.mean < 0) pushLog(`Sonda do canvas falhou: ${r.err}`, 'warn');
    else if (r.mean < 3.5) pushLog(`Canvas pintando preto (média ${r.mean.toFixed(1)}/${r.w}×${r.h}). Tenta outro nível de gráfico.`, 'bad');
    else pushLog(`Cena viva: ${r.w}×${r.h}, brilho ${r.mean.toFixed(1)}.`, 'good');
  };
  useEffect(() => {
    const on = (e: ErrorEvent) => pushLog(`Erro de tela: ${e.message}`, 'bad');
    window.addEventListener('error', on as any);
    return () => window.removeEventListener('error', on as any);
  }, [pushLog]);
  if (!info.ok) {
    return (
      <div className="crashbox">
        <h3>Sem WebGL nesta janela</h3>
        <p className="dim">O jogo precisa de WebGL pra desenhar a garagem e a pista.
          O navegador informou: <b className="mono">{info.renderer}</b>.
          Abra o endereço em uma aba normal do navegador (ou habilite aceleração de hardware)
          — o Dyno e a Loja continuam funcionando aqui.</p>
        <button onClick={() => setBoot(boot + 1)}>tentar de novo</button>
      </div>
    );
  }
  const high = gfx.post && gfx.high;
  return (
    <SceneGuard onFail={m => pushLog(`Cena: ${m}`, 'bad')}>
      {live && dark && (
        <div className="darkbox">
          <b>A cena está pintando preto.</b>
          <span>Brilho médio do quadro: {probe?.mean.toFixed(2)} · quadro {probe?.w}×{probe?.h}</span>
          <span className="row">
            <button onClick={() => setMode(gfx.mode === 'baixa' ? 'media' : 'alta')}>
              subir pra modo {gfx.mode === 'baixa' ? 'média' : 'alta'}
            </button>
            <button onClick={() => setBoot(boot + 1)}>recarregar a cena</button>
            <button className="ghost" onClick={() => setProbe({ ...probe!, mean: 99 })}>é engano, esconder</button>
          </span>
        </div>
      )}
      {!live && (
        <div className="crashbox">
          <h3>{slow ? 'A cena está demorando' : 'Montando a garagem 3D…'}</h3>
          <p className="dim mono">{info.renderer}</p>
          {slow && (
            <p className="dim">Se você está vendo isto, o WebGL abriu mas o primeiro frame ainda não saiu.
              Tenta o modo <b>baixa</b> na barra de cima (desliga reflexo, bloom e shadow map) ou recarrega a página.</p>
          )}
        </div>
      )}
      <Canvas
        key={`gfx-${gfx.mode}-${boot}`}
        onCreated={({ gl }) => { gl.setClearColor('#07090d'); setLive(true); setSlow(false); }}
        shadows={gfx.shadows}
        dpr={gfx.dpr}
        gl={{
          antialias: gfx.mode !== 'baixa', powerPreference: 'high-performance', alpha: false,
          // sem GPU, float render target é o que costuma estourar o compositor
          failIfMajorPerformanceCaveat: false,
          // preserveDrawingBuffer só no modo leve: é o que permite a sonda de pixels
          preserveDrawingBuffer: !gfx.high,
        }}
        camera={{ position: [3.6, 2.1, 4.4], fov: 42, near: 0.08, far: 900 }}
        performance={{ min: 0.5 }}
      >
        <color attach="background" args={['#07090d']} />
        <SelfCheck enabled={!gfx.high && live} onResult={onProbe} />
        <fog attach="fog" args={['#07090d', 16, 96]} />
        <Suspense fallback={null}>
          <Scene spin={spin} />
          {high && <Preload all />}
        </Suspense>
        {high && <AdaptiveDpr pixelated />}
        {high && (
          <EffectComposer multisampling={2}>
            <Bloom intensity={0.6} luminanceThreshold={0.74} luminanceSmoothing={0.22} mipmapBlur radius={0.7} />
            <Vignette offset={0.26} darkness={0.7} />
          </EffectComposer>
        )}
      </Canvas>
    </SceneGuard>
  );
}

export default function App() {
  const mode = useGame(s => s.mode) as 'garage' | 'shop' | 'dyno' | 'track';
  const spin = useRef<Spin>({ angle: 0 });
  useGameLoops(spin);

  return (
    <div className={`app mode-${mode}`}>
      <TopBar />
      <div className="stage">
        <Stage spin={spin} />
        <Panels />
      </div>
      <footer className="footbar">
        <span>
          <b className="k3d">no 3D</b> arrastar = girar o carro · <kbd>scroll</kbd> zoom · clicar na caixa azul = operação ·
          <kbd>H</kbd> só o carro · <kbd>G</kbd> girar sozinho &nbsp;·&nbsp;
          <b className="k3d">na pista</b> <kbd>W</kbd> acelerador · <kbd>S</kbd> freio · <kbd>B</kbd> queima ·
          <kbd>espaço</kbd> troca · <kbd>T</kbd> transbrake · <kbd>N</kbd> óxido · <kbd>Shift</kbd> embreagem ·
          <kbd>Enter</kbd> executar · <kbd>C</kbd> câmera
        </span>
      </footer>
    </div>
  );
}
