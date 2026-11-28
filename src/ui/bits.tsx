import type { ReactNode } from 'react';

export const brl = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;

export function Bar({ v, max = 100, label, tone = 'ok', unit = '', w = '100%' }:
  { v: number; max?: number; label?: string; tone?: 'ok' | 'warn' | 'bad' | 'info'; unit?: string; w?: string }) {
  const p = Math.max(0, Math.min(1, v / max));
  return (
    <div className="bar" style={{ width: w }}>
      {label && <span className="bar-label">{label}</span>}
      <div className="bar-track">
        <div className={`bar-fill bar-${tone}`} style={{ width: `${p * 100}%` }} />
      </div>
      <span className="bar-val">{v.toFixed(unit === '%' ? 0 : 1)}{unit || `%`}</span>
    </div>
  );
}

export function Stat({ k, v, sub, tone }: { k: string; v: ReactNode; sub?: ReactNode; tone?: 'hot' | 'bad' | 'good' }) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <span className="stat-k">{k}</span>
      <span className="stat-v">{v}</span>
      {sub && <span className="stat-s">{sub}</span>}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, unit = '', hint, disabled, digits = 2 }:
  { label: string; value: number; min: number; max: number; step?: number;
    onChange: (v: number) => void; unit?: string; hint?: ReactNode; disabled?: boolean; digits?: number }) {
  return (
    <label className={`slider ${disabled ? 'off' : ''}`}>
      <span className="slider-top">
        <b>{label}</b>
        <i>{value.toFixed(digits)}{unit}</i>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled}
        onChange={e => onChange(parseFloat(e.target.value))} />
      {hint && <em className="slider-hint">{hint}</em>}
    </label>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>{children}</button>
  );
}

export function Btn({ children, onClick, kind = 'ghost', disabled, title }:
  { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'flat'; disabled?: boolean; title?: string }) {
  return (
    <button className={`btn btn-${kind}`} onClick={onClick} disabled={disabled} title={title}>{children}</button>
  );
}

export function Section({ title, right, children, className }:
  { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`section ${className ?? ''}`}>
      <header>
        <h3>{title}</h3>
        {right}
      </header>
      {children}
    </section>
  );
}

/** gráfico de dyno em SVG puro (sem dependência) */
export function DynoChart({ points, redline }:
  { points: { rpm: number; hp: number; torqueNm: number }[]; redline: number }) {
  if (!points?.length) return <div className="chart chart-empty">Rode o banco de força para ver a curva</div>;
  const W = 560, H = 240, P = 34;
  const maxHp = Math.max(...points.map(p => p.hp)) * 1.14;
  const maxT = Math.max(...points.map(p => p.torqueNm)) * 1.14;
  const r0 = points[0].rpm, r1 = points[points.length - 1].rpm;
  const x = (rpm: number) => P + ((rpm - r0) / Math.max(1, r1 - r0)) * (W - P * 2);
  const yHp = (hp: number) => H - P - (hp / maxHp) * (H - P * 2);
  const yTq = (t: number) => H - P - (t / maxT) * (H - P * 2);
  const line = (f: (p: typeof points[0]) => number, yf: (v: number) => number) =>
    points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rpm).toFixed(1)},${yf(f(p)).toFixed(1)}`).join(' ');
  const ticks = [r0, r0 + (r1 - r0) * 0.25, r0 + (r1 - r0) * 0.5, r0 + (r1 - r0) * 0.75, r1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      {[0, 0.25, 0.5, 0.75, 1].map((f, i) => (
        <g key={i}>
          <line x1={P} x2={W - P} y1={H - P - f * (H - P * 2)} y2={H - P - f * (H - P * 2)} stroke="#232a33" />
          <line y1={P} y2={H - P} x1={x(ticks[i])} x2={x(ticks[i])} stroke="#1b212a" />
          <text x={x(ticks[i])} y={H - 12} fill="#5d6b7c" fontSize="10" textAnchor="middle">{Math.round(ticks[i])}</text>
        </g>
      ))}
      <path d={line(p => p.torqueNm, yTq)} fill="none" stroke="#ffb257" strokeWidth="2.4" />
      <path d={line(p => p.hp, yHp)} fill="none" stroke="#4fd6ff" strokeWidth="2.4" />
      <line x1={x(redline)} x2={x(redline)} y1={P - 6} y2={H - P} stroke="#ff3b57" strokeDasharray="4 3" />
      <text x={x(redline) - 4} y={P + 2} fill="#ff3b57" fontSize="10" textAnchor="end">corte</text>
      <text x={P} y={18} fill="#4fd6ff" fontSize="11">cv</text>
      <text x={P + 24} y={18} fill="#ffb257" fontSize="11">N·m</text>
      <text x={W - P} y={18} fill="#5d6b7c" fontSize="10" textAnchor="end">rpm</text>
    </svg>
  );
}

export function Tree({ bulbs, green, red }: { bulbs: number[]; green: boolean; red: boolean }) {
  return (
    <div className={`tree ${red ? 'red' : ''}`}>
      {[0, 1, 2].map(i => (
        <span key={i} className={`bulb amber ${bulbs[i] === 1 ? 'on' : ''}`} />
      ))}
      <span className={`bulb green ${green ? 'on' : ''}`} />
      <span className={`bulb red ${red ? 'on' : ''}`} />
    </div>
  );
}

export function Gauge({ rpm, redline, revLimit, gear }:
  { rpm: number; redline: number; revLimit: number; gear: number }) {
  const max = Math.max(redline, revLimit) * 1.05;
  const p = Math.max(0, Math.min(1, rpm / max));
  const start = -216, sweep = 252;
  const a = start + p * sweep;
  const R = 62;
  const arc = (from: number, to: number) => {
    const f = start + (from / max) * sweep, t = start + (to / max) * sweep;
    const large = t - f > 180 ? 1 : 0;
    const pt = (deg: number) => [Math.cos((deg * Math.PI) / 180) * R, Math.sin((deg * Math.PI) / 180) * R];
    const [x1, y1] = pt(f), [x2, y2] = pt(t);
    return `M${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2}`;
  };
  const ticks = Array.from({ length: Math.ceil(max / 500) }, (_, i) => i * 500);
  return (
    <svg className="gauge" viewBox="-84 -84 168 168">
      <path d={arc(0, max)} stroke="#1d242c" strokeWidth="13" fill="none" strokeLinecap="round" />
      <path d={arc(0, rpm)} stroke={rpm > redline ? '#ff3b57' : '#ffb257'} strokeWidth="13" fill="none" strokeLinecap="round" />
      <path d={arc(redline, max)} stroke="#7d1220" strokeWidth="13" fill="none" strokeLinecap="round" />
      {ticks.map(t => (
        <line key={t}
          x1={Math.cos(((start + (t / max) * sweep) * Math.PI) / 180) * (R - 11)}
          y1={Math.sin(((start + (t / max) * sweep) * Math.PI) / 180) * (R - 11)}
          x2={Math.cos(((start + (t / max) * sweep) * Math.PI) / 180) * (R + 10)}
          y2={Math.sin(((start + (t / max) * sweep) * Math.PI) / 180) * (R + 10)}
          stroke={t >= redline ? '#ff6b7d' : '#39434f'} strokeWidth="1.6" />
      ))}
      <line
        x1={Math.cos(((a * Math.PI) / 180)) * (R - 26)} y1={Math.sin((a * Math.PI) / 180) * (R - 26)}
        x2={Math.cos(((a * Math.PI) / 180)) * (R + 6)} y2={Math.sin((a * Math.PI) / 180) * (R + 6)}
        stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <text x="0" y="12" textAnchor="middle" fill="#eef4fa" fontSize="30" fontWeight="800">{Math.round(rpm)}</text>
      <text x="0" y="30" textAnchor="middle" fill="#5d6b7c" fontSize="11">rpm · marcha {gear}</text>
    </svg>
  );
}
