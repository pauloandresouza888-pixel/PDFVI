import { useMemo, useState } from 'react';
import { useGame, shopGroups } from '@/state/store';
import { PARTS, PART_BY_ID, slotProgress } from '@/sim/parts';
import type { PartDef } from '@/sim/parts';
import { FLAG_LABELS } from '@/sim/teardown';
import { Section, Btn, brl, Bar } from './bits';

const FIELD_LABELS: Record<string, string> = {
  displacementCC: 'cilindrada', compressionRatio: 'taxa de compressão', redline: 'giro máximo',
  idleRpm: 'marcha lenta', headFlowPct: 'fluxo de cabeçote', vePeak: 'VE de pico',
  veCenterRpm: 'pico de VE em', maxBoostBar: 'boost máx', turboFlowLbMin: 'vazão do turbo',
  spoolRpm: 'spool', intercoolerEff: 'eficiência do IC', octane: 'octanagem',
  injectorFlowCcMin: 'bico cc/min', fuelPressureBar: 'pressão de linha', nitrousHp: 'óxido (cv)',
  strengthBar: 'resistência (bar)', rotatingInertiaKgM2: 'inércia giro', clutchCapacityNm: 'embreagem N·m',
  shiftTimeS: 'tempo de troca', massKg: 'peso', rearStaticPct: 'peso atrás', dragCd: 'Cx',
  tireMuPeak: 'atrito do pneu', tireRadiusM: 'raio do pneu', tireWidthM: 'largura pneu',
  drivetrainEff: 'eficiência transmissão', diffOpenPct: 'diferencial aberto', exhaustRestrictionPct: 'restrição exaust.',
  intakeRestrictionPct: 'restrição admissão', finalDrive: 'relação final', camDurationIn: 'admissão',
  camLiftMm: 'elevação', turboInertiaKgM2: 'inércia do turbo', gears: 'relações', fuelEnergyPct: 'energia do combustível',
  baseTimingDeg: 'ponto base', blockMassKg: 'peso bloco', cylinders: 'cilindros', tireSlipStiffness: 'rígidez do pneu',
  frontalAreaM2: 'área frontal', cgHeightM: 'altura do CG', wheelbaseM: 'entreeixos', hasTransBrake: 'transbrake',
  camDurationEx: 'escape', lsaDeg: 'LSA', turboFlow: 'vazão', valveFloatGuard: '', diffLockPct: '',
};

const GOOD_UP = new Set(['turboFlowLbMin', 'strengthBar', 'octane', 'headFlowPct', 'redline', 'intercoolerEff',
  'clutchCapacityNm', 'drivetrainEff', 'maxBoostBar', 'injectorFlowCcMin', 'fuelPressureBar', 'nitrousHp',
  'compressionRatio', 'vePeak', 'displacementCC', 'rearStaticPct', 'camLiftMm', 'turboFlow']);
const ALWAYS_DOWN = new Set(['massKg', 'shiftTimeS', 'tireSlipStiffness', 'intakeRestrictionPct',
  'exhaustRestrictionPct', 'spoolRpm', 'dragCd', 'rotatingInertiaKgM2', 'cgHeightM', 'frontalAreaM2', 'diffOpenPct']);

export function modLines(p: PartDef) {
  const out: { label: string; text: string; tone: 'good' | 'bad' | 'info' }[] = [];
  const seen = new Set<string>();
  const push = (k: string, v: unknown, add: boolean) => {
    if (seen.has(k)) return;
    seen.add(k);
    if (k === 'gears') { out.push({ label: 'marchas', text: `(${(v as number[]).join(' - ')})`, tone: 'info' }); return; }
    if (k === 'hasTransBrake') { out.push({ label: 'transbrake', text: 'habilitado', tone: 'good' }); return; }
    if (typeof v !== 'number') return;
    const label = FIELD_LABELS[k] ?? k;
    if (add) {
      if (v === 0) return;
      const good = v > 0 ? GOOD_UP.has(k) : !ALWAYS_DOWN.has(k) || ['exhaustRestrictionPct', 'intakeRestrictionPct', 'spoolRpm', 'shiftTimeS', 'rotatingInertiaKgM2'].includes(k);
      out.push({
        label, text: `${v > 0 ? '+' : ''}${Math.abs(v) >= 10 ? Math.round(v) : v.toFixed(2)}`,
        tone: k === 'massKg' ? (v < 0 ? 'good' : 'bad') : ALWAYS_DOWN.has(k) ? (v < 0 ? 'good' : 'bad') : good ? 'good' : 'bad',
      });
    } else {
      out.push({ label, text: `${v}`, tone: 'info' });
    }
  };
  Object.entries(p.mods?.add ?? {}).forEach(([k, v]) => push(k, v, true));
  Object.entries(p.mods?.set ?? {}).forEach(([k, v]) => push(k, v, false));
  if (p.massKg) out.unshift({ label: 'peso no carro', text: `${p.massKg > 0 ? '+' : ''}${p.massKg.toFixed(1)} kg`, tone: p.massKg > 0 ? 'bad' : 'good' });
  return out;
}

export function RequirementChips({ p }: { p: PartDef }) {
  const canAccess = useGame(s => s.canAccess);
  if (!p.access?.length) return null;
  return (
    <div className="chips">
      {p.access.map(a => (
        <span key={a} className={`chip ${canAccess(p.access) ? 'ok' : 'no'}`}>
          {FLAG_LABELS[a] ?? (PARTS.find(x => x.mesh === a) ? `remover ${x0(a)}` : a)}
        </span>
      ))}
    </div>
  );
}
const x0 = (id: string) => PART_BY_ID.get(id)?.name.toLowerCase() ?? id;

export function PartCard({ p, dense }: { p: PartDef; dense?: boolean }) {
  const owned = useGame(s => s.owned as Record<string, string | undefined>);
  const inventory = useGame(s => s.inventory);
  const cash = useGame(s => s.cash);
  const buy = useGame(s => s.buyPart);
  const install = useGame(s => s.installPart);
  const uninstall = useGame(s => s.uninstallPart);
  const canAccess = useGame(s => s.canAccess);
  const selfService = useGame(s => s.selfService);
  const inCar = owned[p.slot] === p.id;
  const inBox = inventory.includes(p.id);
  const accessOk = canAccess(p.access);
  const labor = Math.round((p.installMinutes / 60) * (selfService ? 0 : 195));

  return (
    <article className={`part ${inCar ? 'installed' : ''} ${dense ? 'dense' : ''}`}>
      <header>
        <div>
          <span className="tier">T{p.tier}</span>
          <b>{p.name}</b>
          <em>{p.brand}</em>
        </div>
        <strong className="price">{p.price ? brl(p.price) : 'de graça'}</strong>
      </header>
      <p>{p.desc}</p>
      {p.risky && <p className="risky">⚠ {p.risky}</p>}
      <div className="mods">
        {modLines(p).map((m, i) => (
          <span key={i} className={`mod mod-${m.tone}`}>
            <i>{m.label}</i> {m.text}
          </span>
        ))}
      </div>
      <RequirementChips p={p} />
      <footer>
        <span className="meta">{p.tool && p.tool !== 'manual' ? `chave ${p.tool}` : 'sem ferramenta'} · {p.installMinutes} min
          {labor ? ` · mão de obra ${brl(labor)}` : ''}</span>
        <div className="row">
          {inCar ? (
            <Btn kind="flat" onClick={() => uninstall(p.slot)}
              title={accessOk ? 'Tirar do carro e pôr na caixa' : 'Sem acesso: desmonte antes'}>
              {accessOk ? 'Remover' : 'Remover (sem acesso)'}
            </Btn>
          ) : inBox ? (
            <Btn kind={accessOk ? 'primary' : 'flat'} disabled={!accessOk} onClick={() => install(p.id)}>
              {accessOk ? 'Instalar' : 'Aguardando acesso'}
            </Btn>
          ) : (
            <Btn kind={cash >= p.price ? 'primary' : 'flat'} disabled={cash < p.price} onClick={() => buy(p.id)}>
              {cash >= p.price ? 'Comprar' : 'Sem grana'}
            </Btn>
          )}
        </div>
      </footer>
    </article>
  );
}

export function Shop() {
  const groups = useMemo(() => shopGroups(), []);
  const [tab, setTab] = useState(groups[0].key);
  const owned = useGame(s => s.owned) as Record<string, string | undefined>;
  const g = groups.find(x => x.key === tab)!;
  return (
    <div className="panel wide">
      <Section title={<span>Loja de peças <small>· estoque do fornecedor da esquina</small></span>}
        right={<span className="hint">tudo o que você compra vira uma caixa na prateleira da garagem</span>}>
        <div className="tabs">
          {groups.map(x => (
            <button key={x.key} className={x.key === tab ? 'active' : ''} onClick={() => setTab(x.key)}>{x.title}</button>
          ))}
        </div>
        <div className="part-grid">
          {g.items.map(p => <PartCard key={p.id} p={p} />)}
        </div>
        <div className="progress-strip">
          {g.slots.map(sl => {
            const { current, next } = slotProgress(sl as any, owned);
            return (
              <div key={sl} className="prog">
                <span>{sl}</span>
                {current
                  ? <Bar v={100} label={current.name} tone="ok" unit="%" w="auto" />
                  : next ? <span className="muted">de série</span> : <span className="muted">—</span>}
                {next && <em>próximo: {next.name}</em>}
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
