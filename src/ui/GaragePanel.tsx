import { useMemo } from 'react';
import { useGame, specWithHealth } from '@/state/store';
import { OPS, OP_BY_ID } from '@/sim/teardown';
import { PART_BY_ID } from '@/sim/parts';
import { Section, Btn, Bar, Stat, Slider, brl } from './bits';
import { modLines, RequirementChips } from './Shop';

const GROUPS: { key: string; title: string; blurb: string }[] = [
  { key: 'exterior', title: 'Acesso', blurb: 'capô, rodas, parachoque, interior' },
  { key: 'topend', title: 'Parte de cima', blurb: 'admissão, tampa, comando, coletores' },
  { key: 'bottomend', title: 'Parte de baixo', blurb: 'cárter, descida, calços, berço' },
  { key: 'drivetrain', title: 'Transmissão', blurb: 'semieixos, caixa, diferencial' },
  { key: 'bench', title: 'Banco de trabalho', blurb: 'abrir bloco, bielas, virabrequim' },
  { key: 'reassembly', title: 'Fechamento', blurb: 'montar de volta e ficar dirigível' },
];

export function GaragePanel() {
  const flags = useGame(s => s.flags);
  const doneOps = useGame(s => s.doneOps);
  const selectedOp = useGame(s => s.selectedOp);
  const selectOp = useGame(s => s.selectOp);
  const startOp = useGame(s => s.startOp);
  const runningOp = useGame(s => s.runningOp);
  const opState = useGame(s => s.opState);
  const selfService = useGame(s => s.selfService);
  const inventory = useGame(s => s.inventory);
  const installPart = useGame(s => s.installPart);
  const uninstallPart = useGame(s => s.uninstallPart);
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const canAccess = useGame(s => s.canAccess);
  const damage = useGame(s => s.damage);
  const tread = useGame(s => s.tread);
  const cash = useGame(s => s.cash);
  const repair = useGame(s => s.repairEngine);
  const explode = useGame(s => s.explode);
  const setExplode = useGame(s => s.setExplode);
  const turn = useGame(s => s.turntable);
  const setTurn = useGame(s => s.setTurntable);
  const setSel = useGame(s => s.selectOp);

  const readyToInstall = inventory.map(id => PART_BY_ID.get(id)!).filter(p => p && canAccess(p.access));
  const installed = Object.values(owned).filter(Boolean).map(id => PART_BY_ID.get(id!)).filter(Boolean) as any[];

  return (
    <div className="side">
      <Section title="Como mexer" right={<span className="hint">arraste · role · clique</span>}>
        <div className="viewrow">
          <Slider label="vista explodida" min={0} max={100} step={1} value={Math.round(explode * 100)}
            onChange={v => setExplode(v / 100)} unit="%" digits={0} />
          <div className="viewbtns">
            <button className={turn ? 'on' : ''} onClick={() => setTurn(!turn)}>girar sozinho</button>
            <button onClick={() => { setExplode(0); setSel(null); }}>montar tudo</button>
          </div>
        </div>
        <p className="lead dim">
          Com o mouse solto no 3D: <b>arrastar</b> gira o carro, <b>scroll</b> aproxima, <b>clicar</b> na caixa
          azul seleciona a operação. A câmera para de se mover assim que você encosta nela.
        </p>
      </Section>
      <Section title="Ordem de serviço" right={<span className="hint">{doneOps.length} operações feitas</span>}>
        <p className="lead">
          Clique numa peça do carro (caixa azul brilhando) ou na lista. A ordem importa:
          sem tirar o cárter e a caixa você não baixa o motor, e com o motor no carro você não abre o bloco.
        </p>
        <div className="ops">
          {GROUPS.map(gr => {
            const list = OPS.filter(o => o.group === gr.key);
            const done = list.filter(o => doneOps.includes(o.id)).length;
            return (
              <details key={gr.key} open={list.some(o => opState(o.id) === 'ready')} className="opgroup">
                <summary>
                  <b>{gr.title}</b>
                  <span className={`count ${done === list.length ? 'full' : ''}`}>{done}/{list.length}</span>
                  <em>{gr.blurb}</em>
                </summary>
                <ul>
                  {list.map(op => {
                    const st = opState(op.id);
                    const missing = op.requires.filter(r => !doneOps.includes(r)).map(r => OP_BY_ID.get(r)?.label ?? r);
                    const cost = Math.round((op.minutes / 60) * (selfService ? 0 : 195));
                    const active = runningOp?.id === op.id;
                    return (
                      <li key={op.id} className={`op op-${st} ${selectedOp === op.id ? 'sel' : ''}`}>
                        <button className="op-main" disabled={st !== 'ready' || !!runningOp}
                          onClick={() => (st === 'done' ? selectOp(null) : selectOp(op.id))}>
                          <span className={`tick ${st === 'done' ? 'ok' : ''}`}>{st === 'done' ? '✓' : st === 'ready' ? '▸' : '🔒'}</span>
                          <span className="op-label">{op.label}</span>
                          <span className="op-meta">
                            {op.tool !== 'manual' ? op.tool : 'mão'} · {op.minutes}min{cost ? ` · ${brl(cost)}` : ''}
                          </span>
                        </button>
                        {active && (
                          <div className="opwork">
                            <Bar v={(runningOp!.t / runningOp!.dur) * 100} tone="info" unit="%" label={selfService ? 'você mesmo, no fundo da garagem' : 'mecânico na hora'} />
                          </div>
                        )}
                        {st === 'ready' && !active && (
                          <button className="op-go" onClick={() => startOp(op.id)}>Fazer</button>
                        )}
                        {st === 'blocked' && missing.length > 0 && (
                          <div className="op-need">precisa antes: {missing.join(', ')}</div>
                        )}
                        {op.hazard && st !== 'done' && <div className="op-hz">⚠ {op.hazard}</div>}
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </div>
      </Section>

      <Section title="Caixa de peças fora do carro" right={<span className="hint">{inventory.length} itens</span>}>
        {inventory.length === 0 && <p className="muted">Nada na prateleira. Compre na Loja e o item vem pra cá.</p>}
        <div className="invgrid">
          {inventory.map(id => {
            const p = PART_BY_ID.get(id)!;
            const ok = canAccess(p.access);
            return (
              <div key={id} className={`invitem ${ok ? 'ok' : 'no'}`} title={p.desc}>
                <b>{p.name}</b>
                <div className="mods">{modLines(p).slice(0, 3).map((m, i) => (
                  <span key={i} className={`mod mod-${m.tone}`}><i>{m.label}</i> {m.text}</span>))}</div>
                <RequirementChips p={p} />
                <Btn kind={ok ? 'primary' : 'flat'} disabled={!ok} onClick={() => installPart(id)}>
                  {ok ? `Instalar${p.installMinutes ? ` · ${p.installMinutes} min` : ''}` : 'sem acesso'}
                </Btn>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="O que está no carro" right={<span className="hint">{installed.length} peças</span>}>
        {installed.length === 0 && <p className="muted">Tudo de série. Hora de sujar a mão.</p>}
        <ul className="installed">
          {installed.map((p: any) => (
            <li key={p.id}>
              <span><b>{p.name}</b> <em>{p.brand}</em></span>
              <Btn kind="flat" onClick={() => uninstallPart(p.slot)}>
                {canAccess(p.access) ? 'tirar' : 'sem acesso'}
              </Btn>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Estado">
        <div className="statgrid">
          <Stat k="Saúde do motor" v={`${(100 - damage).toFixed(0)}%`} tone={damage > 45 ? 'bad' : damage > 12 ? 'hot' : 'good'}
            sub={damage > 0 ? 'detonação e estouro de giro deixam marca' : 'zero'} />
          <Bar v={100 - damage} label="bloco" tone={damage > 45 ? 'bad' : 'ok'} />
          <Bar v={tread} label="borracha dos pneus" tone={tread < 45 ? 'warn' : 'ok'} />
          <Stat k="Motor no carro?" v={flags.includes('engineOut') ? 'NÃO — está no banco' : 'sim'} />
          <Stat k="Dirigível?" v={useGame.getState().drivable() ? 'sim' : 'não — falta montar'} tone={useGame.getState().drivable() ? 'good' : 'bad'} />
          <Stat k="Dinheiro" v={brl(cash)} />
        </div>
        {damage > 6 && (
          <div className="repairrow">
            <span>Motor com {damage.toFixed(0)}% de dano: o sensor de detonação vai recuar o ponto e você perde cv.</span>
            <Btn kind="danger" onClick={repair}>Reparar · {brl(900 + damage * 62)}</Btn>
          </div>
        )}
      </Section>
    </div>
  );
}

export function SpecCard() {
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const damage = useGame(s => s.damage);
  const tune = useGame(s => s.tune);
  const s = useMemo(() => specWithHealth({ owned: owned as any, damage }), [owned, damage]);
  return (
    <div className="side spec">
      <Section title="Ficha do motor">
        <div className="kv">
          <span>Cilindrada</span><b>{s.displacementCC.toFixed(0)} cc</b>
          <span>Taxa</span><b>{s.compressionRatio.toFixed(2)}:1</b>
          <span>Cilindros</span><b>{s.cylinders} em linha</b>
          <span>Comando</span><b>{s.camDurationIn.toFixed(0)}° / {s.camLiftMm.toFixed(1)} mm</b>
          <span>Boost máx.</span><b>{s.maxBoostBar.toFixed(2)} bar</b>
          <span>Turbo</span><b>{s.turboFlowLbMin > 0 ? `${s.turboFlowLbMin.toFixed(0)} lb/min · spool ${s.spoolRpm.toFixed(0)}` : 'aspirado'}</b>
          <span>Combustível</span><b>{s.octane.toFixed(0)} RON · {s.fuelEnergyPct.toFixed(0)}% energia</b>
          <span>Bicos</span><b>{s.injectorFlowCcMin.toFixed(0)} cc/min</b>
          <span>Resistência do conjunto</span><b>{s.strengthBar.toFixed(0)} bar de pico</b>
          <span>Inércia de giro</span><b>{s.rotatingInertiaKgM2.toFixed(3)} kg·m²</b>
          <span>Marchas</span><b>{(s.gears as number[]).map(g => g.toFixed(2)).join(' / ')}</b>
          <span>Final</span><b>{s.finalDrive.toFixed(2)}</b>
          <span>Embreagem</span><b>{s.clutchCapacityNm.toFixed(0)} N·m · troca {s.shiftTimeS.toFixed(2)} s</b>
          <span>Peso</span><b>{s.massKg.toFixed(0)} kg · {s.rearStaticPct.toFixed(1)}% atrás</b>
          <span>Pneu</span><b>μ{s.tireMuPeak.toFixed(2)} · {(s.tireWidthM * 1000).toFixed(0)} mm · r {s.tireRadiusM.toFixed(3)} m</b>
          <span>Aero</span><b>{`Cx ${s.dragCd.toFixed(3)} · A ${s.frontalAreaM2.toFixed(2)} m²`}</b>
          <span>Ajustes salvos</span><b>{tune.boostTargetBar.toFixed(2)} bar · {tune.timingDeg.toFixed(0)}° · λ{tune.lambdaWot.toFixed(2)} · corte {tune.revLimit.toFixed(0)}</b>
        </div>
      </Section>
    </div>
  );
}
