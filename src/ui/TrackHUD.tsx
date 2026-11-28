import { useEffect, useRef } from 'react';
import { useGame, useSpec } from '@/state/store';
import { bus, useRace, stageTree, abortRun, configureRun } from '@/state/race';
import { CAR_CLASSES, QTR_M, FT } from '@/sim/drag';
import { Gauge, Tree, Bar, Stat, Btn, Section, brl } from './bits';
import { ClassAndEntry } from './DynoPanel';
import { engineAudio } from '@/audio/engineAudio';

/* ============================================================
   HUD DA PISTA. Os botões e o teclado escrevem em `bus.input`;
   a física lê de lá. Nada de re-render por frame — só a ~20 Hz.
   ============================================================ */

function set(k: string, v: number | boolean) { bus.input[k] = v; }

function Hold({ k, v = 1, children, cls, disabled }:
  { k: string; v?: number | boolean; children: React.ReactNode; cls?: string; disabled?: boolean }) {
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    if (disabled) return;
    set(k, v);
    (e.currentTarget as HTMLElement).classList.add('down');
    engineAudio()?.resume();
  };
  const up = (e: React.PointerEvent) => {
    set(k, k === 'throttle' || k === 'brake' ? 0 : false);
    (e.currentTarget as HTMLElement).classList.remove('down');
  };
  return (
    <button className={`hold ${cls ?? ''}`} onPointerDown={down} onPointerUp={up}
      onPointerLeave={up} onPointerCancel={up} disabled={disabled}>{children}</button>
  );
}

export function TrackHUD() {
  const hud = useRace();
  const f = hud.frame;
  const sim = bus.sim;
  const tune = useGame(s => s.tune);
  const spec = useSpec();
  const classId = useGame(s => s.classId);
  const cash = useGame(s => s.cash);
  const setMode = useGame(s => s.setMode);
  const cam = useGame(s => s.camera);
  const setCam = useGame(s => s.setCamera);
  const pushLog = useGame(s => s.pushLog);
  const last = useRef<string>('');

  const cls = CAR_CLASSES.find(c => c.id === classId)!;
  void spec;
  const ready = !!sim;
  const started = hud.phase !== 'idle';

  useEffect(() => {
    if (hud.message && hud.message !== last.current) last.current = hud.message;
  }, [hud.message]);

  // resultado → dinheiro/log
  const resApplied = useRef(false);
  useEffect(() => {
    if (hud.result && !resApplied.current) {
      resApplied.current = true;
      const e = engineAudio();
      if (!e) return;
      if (hud.result.finished) e.backfire(0.6);
      else e.explode();
    }
    if (!hud.result) resApplied.current = false;
  }, [hud.result]);

  return (
    <>
      <div className="hud top-left">
        <Section title="Largada">
          {ClassAndEntry()}
          <div className="actions">
            {!ready && <Btn kind="primary" onClick={() => {
              const st = useGame.getState();
              configureRun(spec, st.tune, st.ambient, {
                name: `Rival · ${cls}`, et: cls.et, speedKmh: cls.speed,
              });
            }}>Descer pra pista</Btn>}
            {ready && !started && (
              <>
                <Btn kind="primary" onClick={() => stageTree()}>Subir no feixe ▶</Btn>
                <Btn kind="flat" onClick={() => setMode('dyno')}>Ajustar mapa</Btn>
              </>
            )}
            {started && !hud.result && <Btn kind="danger" onClick={() => abortRun()}>Abortar</Btn>}
            {hud.result && (
              <>
                <Btn kind="primary" onClick={() => abortRun()}>Correr de novo</Btn>
                <Btn kind="flat" onClick={() => setMode('garage')}>Voltar pra garagem</Btn>
              </>
            )}
          </div>
          <p className="msgline">{hud.message}</p>
          {hud.events.length > 0 && (
            <ul className="events">{hud.events.slice(-4).map((e, i) => <li key={i}>{e}</li>)}</ul>
          )}
        </Section>
      </div>

      <div className="hud top-right">
        <Section title="Árvore" right={<span className="hint">pro tree · 0,5 s</span>}>
          <div className="treerow">
            <Tree bulbs={f?.treeBulbs ?? [0, 0, 0]} green={started && (f?.totalT ?? 0) > 1.2} red={hud.phase === 'foul'} />
            <div className="treedata">
              <Stat k="Reação" v={f && f.reaction >= 0 ? `${f.reaction.toFixed(3)} s` : '—'} tone={f && f.reaction > 0 && f.reaction < 0.3 ? 'good' : undefined} />
              <Stat k="ET" v={f ? `${f.t.toFixed(3)} s` : '0.000'} tone="hot" />
              <Stat k="Pés" v={f ? `${f.feet.toFixed(0)} / 1320` : '0 / 1320'} />
            </div>
          </div>
          <div className="splits">
            <span className="hd">trecho</span><span className="hd">tempo</span><span className="hd">km/h</span>
            {([60, 330, 660, 1000, 1320] as const).map(ft => {
              const row = f?.splits.find(s => s.feet === ft);
              return (
                <div className="srow" key={ft}>
                  <b>{ft === 1000 ? "1/8" : ft === 1320 ? "1/4" : `${ft}′`}</b>
                  <i>{row ? row.timeS.toFixed(3) : '—'}</i>
                  <u>{row ? row.speedKmh.toFixed(1) : '—'}</u>
                </div>
              );
            })}
            <div className="srow">
              <b>RIVA</b>
              <i>{f ? `${((f.opponentT) || 0).toFixed(2)} s` : '—'}</i>
              <u>{f ? `${(f.opponentMeters / FT).toFixed(0)}′` : '—'}</u>
            </div>
          </div>
        </Section>
      </div>

      <div className="hud bottom">
        {f && f.spinning && <div className="spinchip">PNEU PATINANDO</div>}
        <div className="gaugewrap">
          <Gauge rpm={f?.rpm ?? 0} redline={sim?.spec.redline ?? 6600} revLimit={tune.revLimit} gear={f?.gear ?? 1} />
          <div className="speedbox">
            <b>{(f?.kmh ?? 0).toFixed(0)}</b>
            <span>km/h</span>
          </div>
        </div>
        <div className="telemetry">
          <Bar v={(f?.boostBar ?? 0) * 10} max={10} label="boost (bar)" tone="info" unit=" bar" w="100%" />
          <Bar v={f?.slipPct ?? 0} max={80} label="patinagem" tone={(f?.slipPct ?? 0) > 30 ? 'bad' : 'ok'} unit="%" />
          <Bar v={f?.tireTemp ?? 20} max={200} label="pneu °C" tone={(f?.tireTemp ?? 0) > 110 ? 'bad' : (f?.tireTemp ?? 0) > 55 ? 'ok' : 'warn'} unit="°" />
          <Bar v={100 - (f?.treadPct ?? 100)} max={100} label="desgaste" tone="warn" unit="%" />
          <Bar v={f?.damage ?? 0} max={100} label="dano no motor" tone={(f?.damage ?? 0) > 50 ? 'bad' : 'ok'} unit="%" />
          <Bar v={f?.knock ?? 0} max={1} label="detonação" tone={(f?.knock ?? 0) > 0.15 ? 'bad' : 'ok'} unit="" />
          <Bar v={f?.clutchHeat ?? 0} max={2600} label="calor na embreagem"
            tone={(f?.clutchHeat ?? 0) > 1700 ? 'bad' : (f?.clutchHeat ?? 0) > 800 ? 'warn' : 'ok'} unit="" />
          <Bar v={f?.engaging ?? 1} max={1} label="embreagem transmitindo" tone={f && f.engaging < 0.5 ? 'warn' : 'ok'} unit="" />
        </div>
        <div className="pads">
          <Hold k="throttle" cls="gas">ACELERADOR<span>W / ↑</span></Hold>
          <Hold k="brake" cls="brk">FREIO<span>S / ↓</span></Hold>
          <Hold k="transBrake" cls="tb" disabled={!tune.transBrake}>TRANS<span>T</span></Hold>
          <Hold k="nitrous" cls="no" disabled={!(f && f.nitrousPct > 0)}>NITRO<span>N</span></Hold>
          <Hold k="shiftUp" v={true} cls="sh">TROCA<span>espaço</span></Hold>
          <Hold k="clutchIn" v={true} cls="cl">EMBREAGEM<span>shift</span></Hold>
        </div>
        <div className="cambox">
          {(['chase', 'hood', 'trackside', 'free'] as const).map(c => (
            <button key={c} className={cam === c ? 'active' : ''} onClick={() => setCam(c)}>
              {c === 'chase' ? 'perseguição' : c === 'hood' ? 'capô' : c === 'trackside' ? 'pista' : 'livre'}
            </button>
          ))}
        </div>
      </div>

      {hud.result && <ResultCard result={hud.result} cls={cls.name} entry={cls.entry} />}
    </>
  );
}

function ResultCard({ result: r, cls, entry }: { result: NonNullable<ReturnType<typeof useRace.getState>['result']>; cls: string; entry: number }) {
  const setMode = useGame(s => s.setMode);
  const won = r.payout > entry + 1000;
  return (
    <div className="modal">
      <div className={`card ${r.finished ? (won ? 'win' : 'lose') : 'crash'}`}>
        <header>
          <h2>{r.foul ? 'QUEIROU A LARGADA' : r.finished ? (won ? 'GANHOU NA RUA' : 'PERDEU POR POUCO') : 'NÃO ACABOU'}</h2>
          <span>{cls}</span>
        </header>
        <div className="bigrow">
          <div><b>{r.et.toFixed(3)}</b><span>ET (s)</span></div>
          <div><b>{r.trapSpeedKmh.toFixed(1)}</b><span>km/h na chegada</span></div>
          <div><b>{r.reaction > 0 ? r.reaction.toFixed(3) : '—'}</b><span>reação</span></div>
          <div><b>{r.delta > 0 ? `+${r.delta.toFixed(3)}` : r.delta.toFixed(3)}</b><span>vs rival</span></div>
        </div>
        <table className="splits-table">
          <thead><tr><th>trecho</th><th>tempo</th><th>km/h</th></tr></thead>
          <tbody>
            {r.splits.map(s => (
              <tr key={s.feet}>
                <td>{s.feet === 1320 ? '1/4 milha' : s.feet === 1000 ? '1/8 milha' : `${s.feet} pés`}</td>
                <td>{s.timeS.toFixed(3)}</td><td>{s.speedKmh.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid4">
          <Stat k="Trocas" v={r.shifts} sub={`${r.spinS.toFixed(2)} s de borracha perdida`} />
          <Stat k="Wheelie" v={`${r.wheelieS.toFixed(2)} s`} />
          <Stat k="Pneu usado" v={`${r.tiresUsedPct.toFixed(0)}%`} tone={r.tiresUsedPct > 40 ? 'bad' : undefined} />
          <Stat k="Dano no motor" v={`${r.damage.toFixed(0)}%`} tone={r.damage > 20 ? 'bad' : 'good'} />
          <Stat k="Rival" v={`${r.opponent.et.toFixed(3)} s`} sub={r.opponent.name} />
          <Stat k="Caixa" v={brl(r.payout)} tone={r.payout > 0 ? 'good' : 'bad'} sub={`inscrição ${brl(entry)}`} />
          <Stat k="Melhor rpm" v={r.bestRpm.toFixed(0)} />
          <Stat k="Velocidade máx." v={`${r.topSpeedKmh.toFixed(1)} km/h`} />
        </div>
        {r.reason && <p className="warnline">{r.reason}</p>}
        <footer>
          <Btn kind="primary" onClick={() => setMode('dyno')}>Afinar o mapa</Btn>
          <Btn kind="flat" onClick={() => setMode('shop')}>Comprar peça</Btn>
          <Btn kind="flat" onClick={() => setMode('garage')}>Garagem</Btn>
        </footer>
      </div>
    </div>
  );
}
