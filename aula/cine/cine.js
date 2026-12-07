/* ============================================================
   Motor da cena cinematográfica. Determinístico: renderFrame(t)
   desenha qualquer instante a partir do relógio do vídeo (sem
   depender de requestAnimationFrame), para gravação quadro a quadro.
   ============================================================ */
const D = window.CINE_DATA;
const IMG = 'img/';
const IMGNAME = {
  '01': '-consulta.jpg', '02': '-mucosa.jpg', '03': '-moldagem.jpg', '04': '-modelo.jpg',
  '05': '-prova.jpg', '06': '-articulador.jpg', '07': '-protese.jpg', '08': '-sorriso.jpg', '09': '-rc.jpg',
};
const $ = id => document.getElementById(id);
const el = { photo: $('photo'), kicker: $('kicker'), title: $('title'), sub: $('sub'), stat: $('stat'), diagram: $('diagram'), cap: $('cap'), bar: $('barfill'), chapter: $('chapter'), time: $('time'), brand: $('brand'), scrimL: $('scrimL') };

const CHAPS = Object.keys(D.caps);
const DURs = D.dur;
const TOTAL = CHAPS.reduce((a, k) => a + Number(DURs[k]), 0);

/* ---------- utilidades ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* fade-in / fade-out de um elemento numa janela [t0,t1] */
function window_(t, t0, t1, fin = 0.7, fout = 0.7) {
  if (t < t0 || t > t1) return 0;
  return Math.min(clamp((t - t0) / fin), clamp((t1 - t) / fout));
}

/* início acumulado de cada capítulo */
const START = {};
let acc = 0;
for (const k of CHAPS) { START[k] = acc; acc += Number(DURs[k]); }

/* ------------------------------------------------------------
   DIAGRAMAS (SVG inline) — cada um devolve {svg, init(svg,t0,dur)}
------------------------------------------------------------ */
const DIAG = {};

/* roda das funções do sistema estomatognático */
DIAG.wheel = () => {
  const itens = ['Mastigação', 'Deglutição', 'Fonação', 'Respiração', 'Mímica', 'Sucção', 'Estética', 'Emoções'];
  const cx = 300, cy = 300, R = 196;
  let g = '';
  itens.forEach((n, i) => {
    const a = (i / itens.length) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    const tx = cx + Math.cos(a) * (R + 92), ty = cy + Math.sin(a) * (R + 92);
    const anchor = Math.abs(Math.cos(a)) < .3 ? 'middle' : (Math.cos(a) > 0 ? 'start' : 'end');
    g += `<g class="node" data-k="${i}">
      <circle cx="${x}" cy="${y}" r="13" fill="#ff5b7a"/>
      <circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#ff5b7a" stroke-width="2" opacity=".45" class="ring"/>
      <line x1="${x}" y1="${y}" x2="${cx}" y2="${cy}" stroke="#ff9db0" stroke-width="2" opacity=".38"/>
      <text class="dlabel" x="${tx}" y="${ty + 7}" text-anchor="${anchor}">${n}</text></g>`;
  });
  g += `<circle cx="${cx}" cy="${cy}" r="112" fill="rgba(225,29,72,.16)" stroke="#ff7b92" stroke-width="2"/>
        <circle cx="${cx}" cy="${cy}" r="86" fill="rgba(225,29,72,.9)"/>
        <text x="${cx}" y="${cy - 8}" text-anchor="middle" style="font:700 23px Inter;fill:#fff">SISTEMA</text>
        <text x="${cx}" y="${cy + 24}" text-anchor="middle" style="font:400 19px Inter;fill:#ffe1e7">estomatognático</text>`;
  return { svg: `<svg viewBox="0 0 600 600" width="620" height="620">${g}</svg>` };
};

/* classificação quanto à retenção/suporte */
DIAG.classes = () => {
  const rows = [
    ['Mucossuportada', 'rebordo + mucosa'],
    ['Dentomucossuportada', 'dentes + mucosa'],
    ['Dento-retida', 'grampos em dentes'],
    ['Implanto-retida em mucossuportada', 'implanto + mucosa'],
    ['Implanto-retida e implanto-suportada', 'implanto total'],
  ];
  let g = `<text class="dtitle" x="0" y="-14">RETENÇÃO E SUPORTE</text>`;
  rows.forEach((r, i) => {
    const y = 26 + i * 96;
    g += `<g class="node" data-k="${i}">
      <rect x="0" y="${y}" width="600" height="78" rx="16" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.14)"/>
      <rect x="0" y="${y}" width="6" height="78" rx="3" fill="#ff5b7a"/>
      <text class="dlabel" x="28" y="${y + 32}" style="font-size:22px;font-weight:600">${r[0]}</text>
      <text class="dlabel dim" x="28" y="${y + 58}" style="font-size:18px">${r[1]}</text>
      ${i >= 1 && i <= 3 ? `<text x="512" y="${y + 46}" style="font:700 13px Inter;letter-spacing:.12em;fill:#ffd0d9">SOBREDENTADURA</text>` : ''}
    </g>`;
  });
  return { svg: `<svg viewBox="0 0 620 500" width="640" height="516">${g}</svg>` };
};

/* 5 zonas da área de suporte (vista oclusal) */
DIAG.zonas = () => {
  const names = ['Suporte principal', 'Suporte secundário', 'Selado posterior', 'Selado periférico', 'Alívio'];
  let g = `<defs><radialGradient id="mg" cx="50%" cy="45%"><stop offset="0" stop-color="#ffb3bf"/><stop offset="1" stop-color="#c9596c"/></radialGradient></defs>`;
  g += `<ellipse cx="300" cy="290" rx="278" ry="196" fill="none" stroke="#ffd3da" stroke-width="30" opacity=".9" class="z0"/>
        <ellipse cx="300" cy="290" rx="246" ry="168" fill="none" stroke="#8fd7cc" stroke-width="26" class="z1"/>
        <ellipse cx="300" cy="290" rx="214" ry="140" fill="url(#mg)" opacity=".95" class="z2"/>
        <path d="M92 214 Q300 150 508 214" fill="none" stroke="#7fb0ff" stroke-width="22" stroke-linecap="round" class="z3"/>
        <ellipse cx="300" cy="296" rx="118" ry="70" fill="rgba(255,255,255,.25)" stroke="#fff" stroke-width="3" stroke-dasharray="10 9" class="z4"/>
        <text x="300" y="304" text-anchor="middle" class="dlabel" style="font-size:20px;fill:#5a2733">alívio</text>`;
  names.forEach((n, i) => {
    const y = 62 + i * 66;
    g += `<g class="node" data-k="${i}"><rect x="0" y="${y}" width="26" height="26" rx="8" class="sw" data-k="${i}"/>
      <text class="dlabel" x="42" y="${y + 20}" style="font-size:19px">${n}</text></g>`;
  });
  return { svg: `<svg viewBox="0 0 600 600" width="620" height="620">${g}</svg>`, sw: ['#e11d48', '#0f9b8e', '#d1617a', '#3b82f6', '#ffffff'] };
};

/* passos de um procedimento */
DIAG.steps = (o) => {
  const steps = (o && o.steps) || ['Anamnese e ficha', 'Entrevista', 'Exame extraoral', 'Exame intraoral', 'Radiográfico', 'Modelos de estudo'];
  let g = `<text class="dtitle" x="0" y="-14">SEQUÊNCIA</text>`;
  steps.forEach((s, i) => {
    const y = 20 + i * 84;
    g += `<g class="node" data-k="${i}">
      <circle cx="27" cy="${y + 27}" r="26" fill="rgba(225,29,72,.9)"/>
      <text x="27" y="${y + 35}" text-anchor="middle" style="font:700 20px Inter;fill:#fff">${i + 1}</text>
      ${i < steps.length - 1 ? `<line x1="27" y1="${y + 56}" x2="27" y2="${y + 82}" stroke="#ff8fa3" stroke-width="3" opacity=".5"/>` : ''}
      <text class="dlabel" x="74" y="${y + 35}" style="font-size:22px">${s}</text></g>`;
  });
  return { svg: `<svg viewBox="0 0 620 520" width="640" height="536">${g}</svg>` };
};

/* plano de orientação */
DIAG.plano = () => {
  let g = `<text class="dtitle" x="0" y="-14">PLANO DE ORIENTAÇÃO</text>`;
  g += `<g class="node" data-k="0">
    <line x1="20" y1="120" x2="580" y2="120" stroke="#ffd3da" stroke-width="3" stroke-dasharray="12 10"/>
    <text class="dlabel" x="20" y="96" style="font-size:19px">anterior ∥ linha bipupilar</text></g>
    <g class="node" data-k="1">
    <line x1="20" y1="290" x2="580" y2="248" stroke="#8fd7cc" stroke-width="3" stroke-dasharray="12 10"/>
    <text class="dlabel" x="20" y="340" style="font-size:19px">posterior ∥ plano de Camper</text></g>
    <g class="node" data-k="2">
    <rect x="150" y="86" width="300" height="24" rx="12" fill="rgba(225,29,72,.85)"/>
    <rect x="130" y="240" width="340" height="26" rx="13" fill="rgba(15,155,142,.85)"/>
    <text class="dlabel dim" x="300" y="410" text-anchor="middle" style="font-size:18px">duas linhas, um plano</text></g>`;
  return { svg: `<svg viewBox="0 0 600 440" width="640" height="470">${g}</svg>` };
};

/* dimensão vertical: espaço funcional livre */
DIAG.dv = () => {
  let g = `<text class="dtitle" x="0" y="-14">ESPAÇO FUNCIONAL LIVRE</text>`;
  g += `<g class="node" data-k="0">
    <path d="M60 300 Q300 236 540 300" fill="none" stroke="#ffd3da" stroke-width="8"/>
    <path d="M60 330 Q300 266 540 330" fill="none" stroke="#ff8fa3" stroke-width="8" stroke-dasharray="16 10"/>
    <text class="dlabel" x="60" y="392" style="font-size:19px">repouso</text></g>
    <g class="node" data-k="1">
    <path d="M60 430 Q300 366 540 430" fill="none" stroke="#8fd7cc" stroke-width="8"/>
    <text class="dlabel" x="60" y="490" style="font-size:19px">oclusão</text>
    <line x1="300" y1="252" x2="300" y2="372" stroke="#fff" stroke-width="3"/>
    <line x1="300" y1="252" x2="330" y2="252" stroke="#fff" stroke-width="3"/>
    <line x1="300" y1="372" x2="330" y2="372" stroke="#fff" stroke-width="3"/></g>
    <g class="node" data-k="2"><text x="344" y="320" style="font:600 30px Inter;fill:#fff">1–10 mm</text>
    <text class="dlabel dim" x="344" y="352" style="font-size:17px">média 2–4 mm</text></g>`;
  return { svg: `<svg viewBox="0 0 600 520" width="640" height="540">${g}</svg>` };
};

/* relação central: côndilo na fossa */
DIAG.rc = () => {
  let g = `<text class="dtitle" x="0" y="-14">CÔNDILO NO REGISTRO</text>`;
  g += `<g class="node" data-k="0">
    <path d="M120 200 q120 -150 240 0 q40 70 -40 96 q-90 30 -160 -18 q-60 -40 -40 -78" fill="rgba(255,255,255,.10)" stroke="#ffd3da" stroke-width="3"/>
    <text class="dlabel dim" x="240" y="140" text-anchor="middle" style="font-size:17px">fossa glenoide</text>
    <circle class="cond" cx="150" cy="238" r="30" fill="#ff5b7a" opacity=".45"/></g>
    <g class="node" data-k="1">
    <circle cx="392" cy="222" r="30" fill="rgba(15,155,142,.9)" stroke="#d7fff9" stroke-width="3"/>
    <text class="dlabel" x="392" y="300" text-anchor="middle" style="font-size:17px">posição de RC</text></g>
    <g class="node" data-k="2">
    <path d="M186 240 Q270 268 356 236" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="9 9"/>
    <text class="dlabel dim" x="270" y="330" text-anchor="middle" style="font-size:17px">trajeto de retorno</text></g>`;
  return { svg: `<svg viewBox="0 0 600 400" width="660" height="440">${g}</svg>` };
};

/* seleção de cor: escala sobre a pele */
DIAG.cor = () => {
  const cols = ['#efe0cf', '#e8d3b9', '#ddc3a4', '#cfae86', '#c39a70', '#b2885f'];
  let g = `<text class="dtitle" x="0" y="-14">COR SOBRE A PELE</text>`;
  g += `<g class="node" data-k="0"><rect x="0" y="10" width="600" height="180" rx="22" fill="#c89a7e" opacity=".9"/>
  <text class="dlabel" x="24" y="48" style="font-size:17px;fill:#5c3427">pele do paciente</text>`;
  cols.forEach((c, i) => {
    g += `<rect x="${28 + i * 92}" y="64" width="74" height="104" rx="12" fill="${c}" stroke="#fff" stroke-width="${i === 2 ? 5 : 2}" opacity="${i === 2 ? 1 : .9}" class="tz" data-k="${i}"/>
      <text x="${65 + i * 92}" y="196" text-anchor="middle" class="dlabel" style="font-size:15px;fill:#5c3427">A${i + 1}</text>`;
  });
  g += `</g><g class="node" data-k="1"><text class="dlabel" x="0" y="262" style="font-size:21px">a cor que "desaparece" primeiro é a escolhida</text>
  <text class="dlabel dim" x="0" y="298" style="font-size:18px">luz natural indireta · 9–15 h · ambiente neutro</text></g>`;
  return { svg: `<svg viewBox="0 0 600 330" width="660" height="364">${g}</svg>` };
};

/* BULL / desgaste seletivo */
DIAG.bull = () => {
  let g = `<text class="dtitle" x="0" y="-14">DESGASTE SELETIVO</text>`;
  const rows = [
    ['cúspide × fossa', 'desgaste a fossa'],
    ['cúspide × vertente', 'desgaste a vertente'],
    ['cúspide × crista', 'desgaste a crista'],
    ['lateralidade (trabalho)', 'BULL'],
  ];
  rows.forEach((r, i) => {
    const y = 20 + i * 92;
    g += `<g class="node" data-k="${i}">
      <rect x="0" y="${y}" width="620" height="74" rx="16" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.14)"/>
      <path d="M28 ${y + 52} l24 -34 l24 34 z" fill="#ffb3c1"/>
      <text class="dlabel" x="100" y="${y + 46}" style="font-size:20px">${r[0]}</text>
      <text class="dlabel" x="400" y="${y + 46}" style="font-size:20px;fill:#8fd7cc">${r[1]}</text></g>`;
  });
  return { svg: `<svg viewBox="0 0 620 420" width="660" height="450">${g}</svg>` };
};

/* checklist de instalação */
DIAG.check = () => {
  const itens = ['Repouso 20–30 min', 'Pasta evidenciadora', 'Bordas e frênulos', 'Testes de retenção', 'Oclusão em RC', 'Fonética e estética', 'Instruções por escrito'];
  let g = `<text class="dtitle" x="0" y="-14">INSTALAÇÃO</text>`;
  itens.forEach((s, i) => {
    const y = 24 + i * 72;
    g += `<g class="node" data-k="${i}">
      <rect x="0" y="${y}" width="600" height="58" rx="14" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.13)"/>
      <rect x="16" y="${y + 15}" width="28" height="28" rx="8" fill="none" stroke="#8fd7cc" stroke-width="2.5" class="box"/>
      <path d="M22 ${y + 29} l7 8 l13 -16" fill="none" stroke="#8fd7cc" stroke-width="3.4" stroke-linecap="round" class="tick" opacity="0"/>
      <text class="dlabel" x="62" y="${y + 38}" style="font-size:20px">${s}</text></g>`;
  });
  return { svg: `<svg viewBox="0 0 600 540" width="640" height="568">${g}</svg>` };
};

/* números finais */
DIAG.stats = () => {
  const nums = [['2–3 mm', 'selado periférico'], ['1–10 mm', 'espaço funcional livre'], ['5–6×', 'força de mordida'], ['4×', 'reabsorção mandibular'], ['90%', 'falhas ligadas à RC'], ['20–30 min', 'repouso na instalação']];
  let g = `<text class="dtitle" x="0" y="-14">NÚMEROS DE PROVA</text>`;
  nums.forEach((n, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = col * 310, y = 18 + row * 140;
    g += `<g class="node" data-k="${i}">
      <rect x="${x}" y="${y}" width="290" height="118" rx="18" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.15)"/>
      <text x="${x + 22}" y="${y + 62}" style="font:600 46px Fraunces,serif;fill:#ff9db0">${n[0]}</text>
      <text class="dlabel dim" x="${x + 22}" y="${y + 94}" style="font-size:16px">${n[1]}</text></g>`;
  });
  return { svg: `<svg viewBox="0 0 600 440" width="650" height="470">${g}</svg>` };
};

/* ------------------------------------------------------------
   BEATS: cada capítulo é uma sequência com durações proporcionais
------------------------------------------------------------ */
function beatsOf(cap) {
  const total = Number(DURs[cap]);
  const bs = D.beats[cap];
  const sum = bs.reduce((a, b) => a + b.w, 0);
  let t = 0;
  return bs.map(b => {
    const d = (b.w / sum) * total;
    const o = { ...b, t0: t, t1: t + d, d };
    t += d;
    return o;
  });
}

/* desenha um beat no tempo local */
function drawBeat(cap, b, lt, bt) {
  /* --- foto: Ken Burns lento --- */
  const p = clamp(lt / b.d);
  const { photo, scrimL } = el;
  const src = b.img.includes('-') ? `url(${IMG}${b.img}.jpg)` : `url(${IMG}${b.img}${IMGNAME[b.img]})`;
  if (photo.dataset.src !== src) { photo.style.backgroundImage = src; photo.dataset.src = src; }

  let s = 1, tx = 0, ty = 0;
  const Z = { in: [1.02, 1.13], out: [1.14, 1.02], left: [1.1, 1.1], right: [1.1, 1.1] }[b.z || 'in'];
  s = lerp(Z[0], Z[1], ease(p));
  if (b.z === 'left') tx = lerp(2.6, -2.6, p);
  if (b.z === 'right') tx = lerp(-2.6, 2.6, p);
  if (b.z === 'in') ty = lerp(1.2, -1.2, p);
  if (b.z === 'out') ty = lerp(-1.2, 1.2, p);
  photo.style.transform = `translate(${tx}%, ${ty}%) scale(${s})`;

  /* --- tipografia --- */
  const kIn = window_(lt, 0.25, b.d, 0.8, 0.5);
  const tIn = window_(lt, 0.45, b.d, 0.9, 0.5);
  el.kicker.style.opacity = b.kicker ? kIn : 0;
  if (b.kicker) el.kicker.textContent = b.kicker;
  el.title.style.opacity = b.title ? tIn : 0;
  if (b.title) el.title.textContent = b.title;
  el.title.classList.toggle('sm', !!b.diagram);
  if (b.title) {
    const y = lerp(24, 0, ease(clamp((lt - 0.45) / 0.9)));
    el.title.style.transform = `translateY(${y}px)`;
  }
  el.sub.style.opacity = b.sub && !b.diagram ? tIn : 0;
  if (b.sub) el.sub.textContent = b.sub;
  el.brand.style.opacity = clamp((lt - 0.2) / 0.8) * .9;

  /* --- número de impacto --- */
  const st = el.stat;
  if (b.stat) {
    const a = window_(lt, 0.5, b.d, 0.7, 0.5);
    st.style.opacity = a;
    st.querySelector('.n').textContent = b.stat.n;
    st.querySelector('.l').textContent = b.stat.l;
    st.style.transform = `translateY(${lerp(26, 0, ease(clamp((lt - 0.5) / .7)))}px)`;
  } else st.style.opacity = 0;

  /* --- diagrama --- */
  const dg = el.diagram;
  if (b.diagram && DIAG[b.diagram]) {
    if (dg.dataset.kind !== cap + b.diagram + b.t0) {
      const built = DIAG[b.diagram](b);
      dg.innerHTML = built.svg;
      dg.dataset.kind = cap + b.diagram + b.t0;
      // escalas de cor dos swatches
      if (built.sw) dg.querySelectorAll('.sw').forEach((r, i) => r.setAttribute('fill', built.sw[i]));
      dg._nodes = [...dg.querySelectorAll('.node')];
      dg._built = built;
    }
    const a = window_(lt, 0.9, b.d, 0.8, 0.5);
    dg.style.opacity = a;
    dg.style.transform = `translateY(-14%) translateX(${lerp(50, 0, ease(clamp((lt - .9) / .9)))}px)`;
    const nodes = dg._nodes || [];
    nodes.forEach((n, i) => {
      const at = 1.1 + i * Math.min(0.55, (b.d - 2.4) / Math.max(1, nodes.length));
      const k = clamp((lt - at) / 0.55);
      n.style.opacity = k;
      n.style.transform = `translateY(${lerp(18, 0, easeOut(k))}px)`;
    });
    // animações específicas
    if (b.diagram === 'rc' && dg._built) {
      const c = dg.querySelector('.cond');
      if (c) { const k = clamp((lt - 2.2) / 2.6); c.setAttribute('cx', lerp(150, 392, ease(k))); c.setAttribute('opacity', 0.45 + 0.5 * k); c.setAttribute('fill', k > .55 ? '#0f9b8e' : '#ff5b7a'); }
    }
    if (b.diagram === 'check') {
      dg.querySelectorAll('.tick').forEach((t, i) => {
        t.setAttribute('opacity', clamp((lt - (1.4 + i * 0.75)) / 0.4));
      });
    }
    if (b.diagram === 'cor') {
      dg.querySelectorAll('.tz').forEach((r, i) => {
        const k = clamp((lt - (1.2 + i * 0.35)) / 0.5);
        r.setAttribute('opacity', k > .5 ? 1 : 0);
      });
    }
  } else dg.style.opacity = 0;
}

/* ------------------------------------------------------------
   RENDER DE UM INSTANTE
------------------------------------------------------------ */
window.CINE = {
  total: TOTAL,
  chaps: CHAPS,
  /* qual capítulo em t */
  at(t) {
    let acc = 0;
    for (const k of CHAPS) { const d = Number(DURs[k]); if (t < acc + d) return { cap: k, start: acc, local: t - acc, dur: d }; acc += d; }
    const lk = CHAPS[CHAPS.length - 1]; return { cap: lk, start: TOTAL - Number(DURs[lk]), local: Number(DURs[lk]) - 0.02, dur: Number(DURs[lk]) };
  },
  render(t) {
    const { cap, start, local } = this.at(t);
    el.chapter.innerHTML = `Prótese Total — Abeno p. 11–60 · <b>Capítulo ${Number(cap.slice(1)) + 1} de 13</b>`;
    el.bar.style.width = (100 * t / TOTAL).toFixed(3) + '%';
    el.time.textContent = `${mmss(t)} / ${mmss(TOTAL)}`;

    /* beat ativo (e o anterior, para crossfade da foto) */
    const bs = beatsOf(cap);
    let cur = bs[0], prev = null;
    for (let i = 0; i < bs.length; i++) if (local >= bs[i].t0) { cur = bs[i]; prev = i ? bs[i - 1] : null; }
    const bl = local - cur.t0;

    /* legenda do capítulo pelo tempo */
    const capCaps = D.caps[cap];
    let line = '';
    for (const c of capCaps) if (local >= c.t && local < c.t + c.d + 0.2) { line = c.s; break; }
    el.cap.textContent = line;
    el.cap.style.opacity = line ? clamp((local - 0.5) / .4) : 0;
    el.cap.parentElement.style.opacity = line ? 1 : 0;

    drawBeat(cap, cur, bl, local);
    /* fade global entre beats (na foto) */
    const edge = Math.min(clamp(bl / 0.55), clamp((cur.d - bl) / 0.55));
    el.scrimL.style.opacity = 1;
    document.getElementById('stage').style.setProperty('--beatfade', edge.toFixed(3));
    return { cap, beat: bs.indexOf(cur), local: bl, line };
  },
  /* tudo o que o renderer precisa saber */
  data: D,
};
