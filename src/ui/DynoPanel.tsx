import { CAR_CLASSES as CLASSES } from '@/sim/drag';
import { useEffect, useMemo } from 'react';
import { launchRpmHint } from '../sim/parts';
import { useGame, specWithHealth } from '@/state/store';
import { useSpec } from '@/state/store';
import { runDyno, powerFromTorque, densityAltitudeM, airDensity } from '@/sim/engine';
import { DynoChart, Section, Slider, Stat, Btn, Toggle, Bar, brl } from './bits';

/* ============================================================
   BANCO DE FORÇA + MAPA DO ECU
   Mesmo modelo matemático usado na pista: mexer aqui muda a corrida.
   ============================================================ */

export function DynoPanel() {
  const spec = useSpec();
  const tune = useGame(s => s.tune);
  const setTune = useGame(s => s.setTune);
  const dyno = useGame(s => s.dyno);
  const run = useGame(s => s.runDynoNow);
  const running = useGame(s => s.dynoRunning);
  const ambient = useGame(s => s.ambient);
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const damage = useGame(s => s.damage);
  const flags = useGame(s => s.flags);
  const hasEcu = !!owned.ecu;
  const drivable = useGame(s => s.drivable)();

  const live = useMemo(() => {
    // prévia instantânea enquanto arrasta os sliders (sem custar o "run")
    const s = specWithHealth({ owned: owned as any, damage });
    return runDyno(s, tune, ambient);
  }, [spec, tune, ambient, owned, damage]);

  useEffect(() => { if (!dyno) run(); }, []);

  const chart = dyno ?? live;
  const dAlt = densityAltitudeM(ambient);
  const rho = airDensity(ambient);
  const blocked = !flags.includes('hood') && !drivable;

  return (
    <div className="panel wide dyno">
      <Section
        title={<span>Banco de força <small>· rolos + fan + medição</small></span>}
        right={<Btn kind={running ? 'flat' : 'primary'} onClick={run} disabled={running}>{running ? 'rodando…' : 'Rodar no banco'}</Btn>}
      >
        {blocked && <p className="warnline">O motor está fora do carro ou o capô está fechado — feche tudo para rodar com segurança.</p>}
        <div className="dynogrid">
          <div>
            <DynoChart points={chart.points} redline={spec.redline} />
            <div className="statgrid four">
              <Stat k="Pico de potência" v={`${chart.peakHp.toFixed(1)} cv`} sub={`@ ${chart.peakHpRpm.toFixed(0)} rpm`} tone="hot" />
              <Stat k="Pico de torque" v={`${chart.peakTorque.toFixed(0)} N·m`} sub={`@ ${chart.peakTorqueRpm.toFixed(0)} rpm`} />
              <Stat k={`Na roda (η ${(spec.drivetrainEff * 100).toFixed(0)}%)`}
                v={`${chart.whpAt.toFixed(1)} cv`} sub="descontando a transmissão" />
              <Stat k="Faixa útil" v={`${chart.powerBand[0].toFixed(0)}–${chart.powerBand[1].toFixed(0)}`} sub="rpm acima de 80% do torque" />
            </div>
            <div className="warns">
              <Bar v={chart.risk * 100} label="risco de detonação" tone={chart.risk > 0.4 ? 'bad' : chart.risk > 0.12 ? 'warn' : 'ok'} />
              {chart.fuelLimitRpm > 0 && <span className="badline">Fome de combustível acima de {chart.fuelLimitRpm} rpm — bicos/bomba insuficientes.</span>}
              {chart.turboLimitRpm > 0 && <span className="badline">Turbo sem vazão acima de {chart.turboLimitRpm} rpm: pressão despenca (turbo grande demais).</span>}
              {spec.turboFlowLbMin === 0 && <span className="infoline">Motor aspirado: o dial de boost não tem efeito até você comprar um turbo.</span>}
              {!hasEcu && <span className="infoline">Sem injeção programável você não consegue passar de 1,1 bar nem mexer no ponto livremente.</span>}
            </div>
          </div>
          <div className="mapcols">
            <h4>Mapa do ECU</h4>
            <Slider label="Pressão de turbo (controlador)" value={tune.boostTargetBar} min={0} max={Math.max(0.4, spec.maxBoostBar)}
              step={0.05} unit=" bar" digits={2} onChange={v => setTune({ boostTargetBar: v })}
              hint={<>Máximo que seu turbo + wastegate alcançam: <b>{spec.maxBoostBar.toFixed(2)} bar</b>. Mais pressão sem resistência mecânica = pino de detonação.</>} />
            <Slider label="Avanço de ponto (sobre o mapa base)" value={tune.timingDeg} min={-10} max={16} step={0.5} unit="°" digits={1}
              disabled={!hasEcu} onChange={v => setTune({ timingDeg: v })}
              hint={`Mapa de fábrica: ${spec.baseTimingDeg.toFixed(0)}°. Cada grau a mais de ponto vale torque no topo — e adianta o pino de detonação.`} />
            <Slider label="Mistura em carga total (λ)" value={tune.lambdaWot} min={0.68} max={1.06} step={0.01}
              onChange={v => setTune({ lambdaWot: v })}
              hint="λ 0,80-0,86 é o doce da arrancada. Rico demais queima borra e limita o turbo, magro demais derrete pistão." />
            <Slider label="Limitador de giro" value={tune.revLimit} min={3000} max={spec.redline + 800} step={50} digits={0}
              onChange={v => setTune({ revLimit: v })}
              hint={`Corte mecânico do motor: ${spec.redline} rpm. Passar disso com mola de série = flutuação de válvula.`} />
            <Slider label="Giro de largada" value={tune.launchRpm}
              min={1200} max={Math.max(2000, Math.min(6400, spec.redline - 500))} step={50} digits={0}
              onChange={v => setTune({ launchRpm: v })}
              hint={spec.turboFlowLbMin > 0
                ? <>O turbo enche a partir de <b>{spec.spoolRpm} rpm</b>. Abaixo disso você sai empurrando ar. Ideal:{' '}
                  <b>{Math.round(Math.max(launchRpmHint(spec), spec.spoolRpm * 1.02) / 50) * 50} rpm</b>.</>
                : 'Aspirado: segure perto do meio da faixa de força e solte. Giro alto demais queima a frente do pneu.'} />
            <Slider label="Pré-carga traseira" value={tune.preloadPct} min={0} max={100} step={1} digits={0}
              onChange={v => setTune({ preloadPct: v })}
              hint="Sobe o traseiro duro = transferência mais lenta, mas a frente levanta menos." />
            <div className="row2">
              <Toggle on={tune.transBrake} onChange={v => setTune({ transBrake: v })}>TransBrake {spec.hasTransBrake ? '' : '(sem a peça)'}</Toggle>
              <Toggle on={tune.shiftAuto} onChange={v => setTune({ shiftAuto: v })}>Troca automática</Toggle>
            </div>
            <div className="row2">
              <Toggle on={tune.launchControl !== false} onChange={v => setTune({ launchControl: v })}>Launch control (1ª marcha)</Toggle>
              <Toggle on={tune.throttleControl === 'modulated'} onChange={v => setTune({ throttleControl: v ? 'modulated' : 'full' })}>Modular aceleração</Toggle>
            </div>
            <p className="infoline">
              Launch control dosa a embreagem pra você sair na borda do grip, sem afogar o motor e sem
              queimar borracha na largada — custa tempo de embreagem (veja o calor no painel da pista).
              Com ele desligado, quem dosar o pedal é você: segure <b>Shift</b> pra girar o motor livre e
              solte em cima do verde.
            </p>
            <Slider label="Giro de troca automática" value={tune.autoShiftRpm} min={2500} max={tune.revLimit - 100} step={50} digits={0}
              disabled={!tune.shiftAuto} onChange={v => setTune({ autoShiftRpm: v })}
              hint={<>Faixa de força deste motor: <b>{live.powerBand[0]}-{live.powerBand[1]} rpm</b> · pico de {live.peakHp.toFixed(0)} cv
                {' '}a {live.peakHpRpm} rpm. Trocar logo depois do pico é o que rende mais tempo.</>} />
            <h4>Condição do ar hoje</h4>
            <div className="kv small">
              <span>Temperatura</span><b>{ambient.tempC.toFixed(1)} °C</b>
              <span>Altitude</span><b>{ambient.altitudeM.toFixed(0)} m (nível do mar)</b>
              <span>Densidade</span><b>{rho.toFixed(4)} kg/m³</b>
              <span>Densidade-altitude</span><b className={dAlt > 300 ? 'badtext' : 'goodtext'}>{dAlt.toFixed(0)} m</b>
              <span>Umidade</span><b>{ambient.humidityPct.toFixed(0)}%</b>
              <span>Aderência do asfalto</span><b>μ {ambient.trackMuBase.toFixed(2)}</b>
              <span>Vento</span><b>{ambient.windMs > 0 ? 'a favor' : 'contra'} {Math.abs(ambient.windMs).toFixed(1)} m/s</b>
            </div>
            <p className="hint">
              Ar quente e úmido (Marataízes no verão) tira pressão. Um intercooler frontal devolve o que o compressor aquece.
            </p>
          </div>
        </div>
        <details className="mathfold">
          <summary>a matemática (pra você conferir se está mentindo)</summary>
          <pre>{`T[rpm] = K·Vd·VE(rpm)·Pabs·ηmist·(E/100)·(1−perdaDetonação) − atrito
K = 62 (calibra 2.0L aspirado → 118 N·m ≈ 100 cv/L)
VE(rpm): gaussiana centrada em ${spec.veCenterRpm.toFixed(0)} rpm, deslocada pelo comando (${((spec.camDurationIn + spec.camDurationEx) / 2).toFixed(0)}°)
Pabs: ${live.points.length ? (ambient.tempC, airDensity(ambient)) : 0} → pressão no coletor com perdas de admissão e aquecimento do compressor
Detonação: Ppico = Pabs·CR^1,28·0,34·(1+Δponto)·(1−0,028·(RON−91))  vs  resistência ${spec.strengthBar.toFixed(0)} bar
Fluxo exigido: Vd/2·rpm·VE·Pabs → comparado com a tabela do turbo (${spec.turboFlowLbMin.toFixed(0)} lb/min)
Força na roda: Pacejka(slipRatio)·μ·carga_dianteira, com carga transferida por a·h/entreeixos`}
            </pre>
        </details>
      </Section>
    </div>
  );
}

export function ClassAndEntry() {
  const classId = useGame(s => s.classId);
  const setClass = useGame(s => s.setClass);
  const best = useGame(s => s.best);
  const spec = useSpec();
  const cls = CLASSES.find(c => c.id === classId)!;
  return (
    <div className="classes">
      {CLASSES.map(c => {
        const b = best[c.id];
        return (
          <button key={c.id} className={c.id === classId ? 'active' : ''} onClick={() => setClass(c.id)}>
            <b>{c.name}</b>
            <span>
              {c.cap > 5000 ? 'livre' : `até ${c.cap} cv`} · meta {c.et.toFixed(2)} s @ {c.speed} km/h
            </span>
            {b && <em>seu recorde: {b.et.toFixed(3)} s · {b.speed.toFixed(1)} km/h</em>}
            {!b && <em className="muted">ainda não correu</em>}
          </button>
        );
      })}
      <p className="hint">Inscrição: {brl(cls.entry)}. Você ganha por posição e por velocidade de chegada —
        quebrar não paga nada.</p>
    </div>
  );
}

