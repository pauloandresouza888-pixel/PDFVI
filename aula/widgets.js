/* ============================================================
   Animações interativas da videoaula de Prótese Total
   Cada função devolve markup SVG + wiring próprio.
   ============================================================ */

/* ---------- util ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent = null) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const anim = (el, props, dur = 0.8, delay = 0, ease = 'cubic-bezier(.2,.9,.2,1)') => {
  let a = el.querySelector(':scope > animate');
  if (!a) { a = document.createElementNS(NS, 'animate'); a.setAttribute('attributeName', props); a.setAttribute('fill', 'freeze'); el.appendChild(a); }
  return a;
};
function tween(node, attrName, from, to, dur = 900, delay = 0) {
  const a = document.createElementNS(NS, 'animate');
  a.setAttribute('attributeName', attrName);
  a.setAttribute('from', from); a.setAttribute('to', to);
  a.setAttribute('dur', dur + 'ms'); a.setAttribute('begin', delay + 'ms');
  a.setAttribute('fill', 'freeze');
  a.setAttribute('calcMode', 'spline');
  a.setAttribute('keySplines', '0.2 0.9 0.2 1');
  a.setAttribute('keyTimes', '0;1');
  node.appendChild(a);
  return a;
}
function tweenTo(node, attrName, value, dur = 900, delay = 0) {
  // animate from current computed value
  const cur = node.getAttribute(attrName);
  return tween(node, attrName, cur, value, dur, delay);
}

/* ============================================================
   1) SISTEMA ESTOMATOGNÁTICO — 8 funções ao redor
   ============================================================ */
export function sistemaWidget(root) {
  const funcs = [
    { k: 'mastigação', d: 0 },
    { k: 'deglutição', d: 45 },
    { k: 'fonação', d: 90 },
    { k: 'respiração', d: 135 },
    { k: 'mímica', d: 180 },
    { k: 'emoções', d: 225 },
    { k: 'sucção', d: 270 },
    { k: 'estética', d: 315 },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◎</span><b>Sistema estomatognático — funções</b></div>
    <svg viewBox="0 0 360 262" width="100%" style="display:block;max-height:250px">
      <defs>
        <radialGradient id="sg-core"><stop offset="0" stop-color="#ff6b8a"/><stop offset="1" stop-color="#b21f45"/></radialGradient>
        <filter id="sg-glow"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <g stroke="#e9e4fb" stroke-width="1.4" stroke-dasharray="4 5">
        ${funcs.map((f, i) => {
          const a = (i * 45 - 90) * Math.PI / 180;
          return `<line x1="180" y1="131" x2="${180 + Math.cos(a) * 84}" y2="${131 + Math.sin(a) * 84}"/>`;
        }).join('')}
      </g>
      <circle id="sg-out" cx="180" cy="131" r="84" fill="none" stroke="#e11d48" stroke-width="2.5"
        stroke-dasharray="528" stroke-dashoffset="528" stroke-linecap="round"/>
      <circle cx="180" cy="131" r="42" fill="url(#sg-core)" filter="url(#sg-glow)"/>
      <text x="180" y="124" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="var(--font-body)">SISTEMA</text>
      <text x="180" y="136" text-anchor="middle" fill="#ffd9e2" font-size="8.6" font-family="var(--font-body)">estomatognático</text>
      ${funcs.map((f, i) => {
        const a = (i * 45 - 90) * Math.PI / 180;
        const x = 180 + Math.cos(a) * 112, y = 131 + Math.sin(a) * 108;
        return `<circle class="sg-node" data-i="${i}" cx="${x}" cy="${y}" r="15" fill="#fff" stroke="#d8d1f3" stroke-width="1.5"/>
        <text x="${x}" y="${y + 3.6}" text-anchor="middle" font-size="8.6" fill="#4b4470" font-family="Inter" font-weight="600" pointer-events="none">${f.k.length > 9 ? f.k.slice(0, 8) + '…' : f.k}</text>`;
      }).join('')}
    </svg>
    <div class="hint" id="sg-note" style="margin-top:6px">Clique em uma função — todas dependem do mesmo mecanismo neuromuscular.</div>
    <button class="btn ghost" id="sg-play" style="margin-top:8px;font-size:13px">▸ Reanimar sequência</button>`;
  const svg = root.querySelector('svg');
  const ring = root.querySelector('#sg-out');
  const note = root.querySelector('#sg-note');
  const go = () => {
    ring.setAttribute('stroke-dashoffset', '528');
    tween(ring, 'stroke-dashoffset', '528', '0', 1800, 60);
    funcs.forEach((f, i) => {
      const n = svg.querySelector(`.sg-node[data-i="${i}"]`);
      n.setAttribute('fill', '#fff');
      setTimeout(() => {
        n.setAttribute('fill', '#ffe4ea');
        tween(n, 'r', '15', '18.5', 380); tween(n, 'r', '18.5', '15', 420, 380);
      }, 60 + f.d * 4);
    });
  };
  go();
  root.querySelector('#sg-play').onclick = go;
  svg.querySelectorAll('.sg-node').forEach(n => n.onclick = () => {
    const f = funcs[+n.dataset.i];
    note.innerHTML = `<b>${f.k}</b> — depende da oclusão, do periodonto, das ATMs e do comando neuromuscular. Alteração na boca repercute longe: fala, sono, postura e autoestima.`;
  });
}

/* ============================================================
   2) CLASSIFICAÇÃO DAS PRÓTESES — 5 tipos (vista lateral)
   ============================================================ */
export function classificacaoWidget(root) {
  const tipos = [
    { id: 'mu', nome: 'Mucossuportada', base: 'Apoia-se só na mucosa do rebordo', od: false, dentes: false, imp: false },
    { id: 'dm', nome: 'Dentomucossuportada', base: 'Dentes + mucosa dividem o apoio', od: true, dentes: true, imp: false },
    { id: 'dr', nome: 'Dento-retida', base: 'Retida por dentes (sem apoio principal em mucosa)', od: true, dentes: true, imp: false },
    { id: 'im', nome: 'Implanto-retida em mucossuportada', base: 'Implantes retêm; a mucosa suporta', od: true, dentes: false, imp: true },
    { id: 'ii', nome: 'Implanto-retida e implanto-suportada', base: 'Tudo sobre implantes — sem apoio em mucosa', od: true, dentes: false, imp: true },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◫</span><b>Classificação quanto à retenção e ao suporte</b></div>
    <div class="chips" id="cls-tabs">${tipos.map((t, i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}">${t.nome}</button>`).join('')}</div>
    <svg viewBox="0 0 420 210" width="100%" style="margin-top:10px;display:block">
      <rect x="8" y="10" width="404" height="190" rx="16" fill="#fdfcff" stroke="#e6e3f2"/>
      <!-- rebordo (mucosa) -->
      <path d="M46 138 Q210 118 374 138 L374 168 Q210 150 46 168 Z" fill="#f8dbe2" stroke="#e8b3c1" stroke-width="1.2"/>
      <path d="M46 138 Q210 118 374 138 L374 145 Q210 126 46 145 Z" fill="#fbe8ec"/>
      <g id="cls-scene"></g>
      <text x="210" y="190" text-anchor="middle" font-size="9" fill="#a58fae" font-family="var(--font-body)">vista lateral esquemática</text>
    </svg>
    <div class="hint" id="cls-note" style="margin-top:4px"></div>`;
  const scene = root.querySelector('#cls-scene');
  const note = root.querySelector('#cls-note');
  const tabs = [...root.querySelectorAll('#cls-tabs button')];
  function draw(i) {
    const t = tipos[i];
    tabs.forEach((b, j) => b.classList.toggle('on', j === i));
    scene.innerHTML = '';
    // base acrílica assentada no rebordo
    const base = el('path', { d: 'M56 132 Q210 112 364 132 L364 146 Q210 126 56 146 Z', fill: '#f7c7d0', stroke: '#df9aa8' }, scene);
    // dentes artificiais
    for (let k = 0; k < 11; k++) {
      el('rect', { x: 64 + k * 27, y: 106, width: 15, height: 26, rx: 5, fill: '#fdfbf4', stroke: '#e6ddc6', 'stroke-width': 1 }, scene);
    }
    if (t.dentes) {
      // raízes naturais remanescentes
      [[120, 1], [210, 1], [300, 1]].forEach(([x]) => {
        el('path', { d: `M${x} 146 l-6 30 q6 8 12 0 z`, fill: '#f2e6cf', stroke: '#d8c9a8' }, scene);
        el('circle', { cx: x, cy: 146, r: 4, fill: '#f5b942' }, scene);
      });
    }
    if (t.imp) {
      [[100], [210], [320]].forEach(([x]) => {
        el('rect', { x: x - 4, y: 140, width: 8, height: 38, rx: 2, fill: '#aab1bd', stroke: '#6b7280' }, scene);
        el('path', { d: `M${x - 4} 152 l-5 6 l5 4 l4 -6 z`, fill: '#8b93a0' }, scene);
        el('rect', { x: x - 8, y: 144, width: 16, height: 5, rx: 2, fill: '#6b7280' }, scene);
      });
    }
    // anima assentamento
    scene.setAttribute('opacity', '0');
    scene.setAttribute('transform', 'translate(0,-12)');
    tween(scene, 'opacity', '0', '1', 300);
    tween(scene, 'transform', 'translate(0,-12)', 'translate(0,0)', 650);
    note.innerHTML = `<b>${t.nome}</b> — ${t.base}. ${t.od ? '<b style="color:#a80f38">É sobredentadura.</b>' : 'Prótese total convencional.'}`;
  }
  tabs.forEach((b, i) => b.onclick = () => draw(i));
  draw(0);
}

/* ============================================================
   3) ZONAS DA ÁREA DE SUPORTE — maxila interativa
   ============================================================ */
export function zonasWidget(root) {
  const zonas = [
    { id: 'principal', nome: 'Suporte principal', cor: '#e11d48', txt: 'Crista do rebordo: recebe diretamente as cargas mastigatórias.' },
    { id: 'secundario', nome: 'Suporte secundário', cor: '#f59e0b', txt: 'Porções laterais do palato duro e vertentes do rebordo: ajuda a receber as cargas.' },
    { id: 'posterior', nome: 'Selado posterior', cor: '#3b82f6', txt: 'Área-limite entre palato mole e duro. É vedação.' },
    { id: 'periferico', nome: 'Selado periférico', cor: '#0f9b8e', txt: 'Faixa de 2–3 mm que acompanha o fundo do sulco vestibular e lingual: borda da prótese.' },
    { id: 'alivio', nome: 'Áreas de alívio', cor: '#8b5cf6', txt: 'Não podem ser comprimidas: forame incisivo, papila, rugosidades, sutura palatina, tórus.' },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◔</span><b>Área de suporte — 5 zonas</b></div>
    <svg viewBox="0 0 420 250" width="100%" style="display:block">
      <ellipse cx="210" cy="160" rx="185" ry="76" fill="#f8dbe2" stroke="#e8b3c1" stroke-width="1.5"/>
      <ellipse cx="210" cy="160" rx="158" ry="60" fill="#fdeff3" stroke="#efc7d2"/>
      <ellipse cx="210" cy="168" rx="120" ry="44" fill="#f9e0e6"/>
      <path d="M210 196 Q 330 190 372 152" fill="none" stroke="#f59e0b" stroke-width="12" stroke-linecap="round" opacity=".45"/>
      <path d="M210 196 Q 90 190 48 152" fill="none" stroke="#f59e0b" stroke-width="12" stroke-linecap="round" opacity=".45"/>
      <path d="M62 122 Q 210 62 358 122" fill="none" stroke="#3b82f6" stroke-width="8" stroke-linecap="round" opacity=".55"/>
      <path d="M30 158 Q 210 96 390 158" fill="none" stroke="#0f9b8e" stroke-width="8" stroke-linecap="round" stroke-dasharray="14 9" opacity=".8"/>
      <ellipse cx="210" cy="160" rx="118" ry="42" fill="none" stroke="#e11d48" stroke-width="2" stroke-dasharray="6 6" opacity=".6"/>
      <g id="zn-alivios">
        <circle cx="210" cy="118" r="7" fill="#8b5cf6" opacity=".9"/>
        <circle cx="168" cy="128" r="4.5" fill="#8b5cf6" opacity=".75"/>
        <circle cx="252" cy="128" r="4.5" fill="#8b5cf6" opacity=".75"/>
        <circle cx="210" cy="192" r="5" fill="#8b5cf6" opacity=".8"/>
        <text x="210" y="145" text-anchor="middle" font-size="8.5" fill="#6d28d9" font-family="var(--font-body)">alívio</text>
      </g>
      <text x="210" y="236" text-anchor="middle" font-size="10" fill="#8a86ab" font-family="Inter">MAXILA — vista oclusal</text>
    </svg>
    <div class="chips" id="zn-tabs" style="margin-top:8px">${zonas.map((z, i) => `<button data-i="${i}">${z.nome}</button>`).join('')}</div>
    <div class="hint" id="zn-note" style="margin-top:8px">Passe o mouse ou toque nas zonas. A borda da prótese vive no selado periférico.</div>`;
  const note = root.querySelector('#zn-note');
  root.querySelectorAll('#zn-tabs button').forEach(b => b.onclick = () => {
    const z = zonas[+b.dataset.i];
    root.querySelectorAll('#zn-tabs button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    note.innerHTML = `<b style="color:${z.cor}">${z.nome}:</b> ${z.txt}`;
  });
}

/* ============================================================
   4) MOLDAGEM — 5 etapas animadas
   ============================================================ */
export function moldagemWidget(root) {
  const etapas = [
    { t: 'Delimitar (lápiscópia)', d: '2–3 mm aquém do fundo do sulco, contornando tuberosidades e papilas.' },
    { t: 'Moldeira individual', d: 'Resina acrílica ativada quimicamente, aliviada com cera conforme a técnica.' },
    { t: 'Moldagem de bordas', d: 'Godiva em bastão: o paciente move lábio, bochecha e língua. Cria o selado.' },
    { t: 'Moldagem final', d: 'Pasta zinco-enólica, silicona ou poliéter — leve e de fácil escoamento.' },
    { t: 'Testes', d: 'Retenção global, estabilidade e suporte. Só então: modelo funcional.' },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◍</span><b>Moldagem funcional — passo a passo</b></div>
    <svg viewBox="0 0 420 180" width="100%" style="display:block;max-height:250px">
      <ellipse cx="210" cy="150" rx="170" ry="42" fill="#f8dbe2" stroke="#e8b3c1"/>
      <path id="mg-base" d="M70 128 Q210 96 350 128 L350 142 Q210 110 70 142 Z" fill="#f7c7d0" stroke="#df9aa8"/>
      <path id="mg-borda" d="M62 124 Q210 90 358 124" fill="none" stroke="#e11d48" stroke-width="4" stroke-linecap="round" opacity="0"/>
      <path id="mg-pasta" d="M78 126 Q210 98 342 126 L342 136 Q210 108 78 136 Z" fill="#ece7fb" opacity="0"/>
      <g id="mg-layers"></g>
      <circle id="mg-dot" cx="70" cy="128" r="6" fill="#e11d48"/>
      <text id="mg-step" x="210" y="36" text-anchor="middle" font-size="11" font-weight="700" fill="#4b4470" font-family="Inter"></text>
    </svg>
    <div style="display:flex;gap:8px;align-items:center;margin-top:6px">
      <button class="btn primary" id="mg-next" style="font-size:13px;padding:8px 14px">Próxima etapa ▸</button>
      <span class="hint" id="mg-hint"></span>
    </div>`;
  let i = 0;
  const step = root.querySelector('#mg-step'), hint = root.querySelector('#mg-hint');
  const base = root.querySelector('#mg-base'), borda = root.querySelector('#mg-borda'),
    pasta = root.querySelector('#mg-pasta'), dot = root.querySelector('#mg-dot');
  function render() {
    const e = etapas[i];
    step.textContent = `${i + 1}/${etapas.length} · ${e.t}`;
    hint.textContent = e.d;
    if (i === 0) { borda.setAttribute('opacity', '1'); tween(borda, 'opacity', '0', '1', 500); }
    if (i === 1) { base.setAttribute('transform', 'translate(0,-12)'); tween(base, 'transform', 'translate(0,-12)', 'translate(0,0)', 700); }
    if (i === 2) { borda.setAttribute('opacity', '1'); tween(borda, 'stroke-width', '4', '9', 600); tween(borda, 'stroke-width', '9', '4', 500, 600); }
    if (i === 3) { pasta.setAttribute('opacity', '0'); tween(pasta, 'opacity', '0', '1', 700); }
    if (i === 4) {
      base.setAttribute('transform', 'translate(0,0)');
      tween(base, 'transform', 'translate(0,0)', 'translate(0,-10)', 500);
      tween(base, 'transform', 'translate(0,-10)', 'translate(0,0)', 500, 500);
      setTimeout(() => { base.setAttribute('transform', 'translate(0,-10)'); tween(base, 'transform', 'translate(0,-10)', 'translate(0,0)', 600); }, 1200);
    }
    const x = 70 + i * 70; tween(dot, 'cx', dot.getAttribute('cx'), String(Math.min(x, 350)), 600);
  }
  root.querySelector('#mg-next').onclick = () => { i = (i + 1) % etapas.length; render(); };
  render();
}

/* ============================================================
   5) DIMENSÃO VERTICAL — régua animada
   ============================================================ */
export function dvWidget(root) {
  root.innerHTML = `
    <div class="whead"><span class="ico">↕</span><b>Dimensão vertical & espaço funcional livre</b></div>
    <svg viewBox="0 0 420 250" width="100%" style="display:block">
      <path d="M110 66 Q210 46 310 66 L310 96 Q210 76 110 96 Z" fill="#fbd6de" stroke="#e8b3c1"/>
      <g id="dv-teeth">
        ${Array.from({ length: 9 }).map((_, k) => `<rect x="${116 + k * 22}" y="92" width="15" height="20" rx="4" fill="#fdfbf4" stroke="#e6ddc6"/>`).join('')}
      </g>
      <g id="dv-mand">
        <path d="M110 190 Q210 210 310 190 L310 224 Q210 244 110 224 Z" fill="#fbd6de" stroke="#e8b3c1"/>
        <g>${Array.from({ length: 9 }).map((_, k) => `<rect x="${116 + k * 22}" y="171" width="15" height="20" rx="4" fill="#fdfbf4" stroke="#e6ddc6"/>`).join('')}</g>
      </g>
      <line id="dv-line" x1="360" y1="100" x2="360" y2="176" stroke="#e11d48" stroke-width="2.5" stroke-dasharray="5 4"/>
      <text id="dv-txt" x="366" y="140" font-size="11" fill="#a80f38" font-weight="700" font-family="Inter">DVO</text>
      <g id="dv-efl">
        <rect id="dv-eflbar" x="60" y="108" width="7" height="64" rx="3.5" fill="#0f9b8e" opacity="0"/>
        <text id="dv-efltxt" x="30" y="145" font-size="10.5" fill="#0b7a70" font-weight="700" font-family="Inter" opacity="0">EFL</text>
      </g>
    </svg>
    <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">
      <button class="btn ghost" id="dv-repouso" style="font-size:13px">① Repouso</button>
      <button class="btn ghost" id="dv-oclusao" style="font-size:13px">② Oclusão</button>
      <button class="btn ghost" id="dv-eflbtn" style="font-size:13px">③ Ver espaço funcional livre</button>
    </div>
    <div class="hint" id="dv-note" style="margin-top:8px">Alterne: no repouso existe um vão entre as arcadas. Na oclusão, elas se tocam.</div>`;
  const mand = root.querySelector('#dv-mand');
  const efl = root.querySelector('#dv-eflbar'), eflt = root.querySelector('#dv-efltxt');
  const note = root.querySelector('#dv-note');
  const line = root.querySelector('#dv-line'), txt = root.querySelector('#dv-txt');
  function repouso() {
    mand.setAttribute('transform', 'translate(0,14)'); tween(mand, 'transform', 'translate(0,0)', 'translate(0,14)', 800);
    efl.setAttribute('opacity', '.85'); eflt.setAttribute('opacity', '1');
    tween(line, 'y1', '100', '114'); tween(line, 'y2', '176', '190');
    note.innerHTML = 'Dimensão vertical de <b>repouso</b>: musculatura relaxada. É oscilante — depende do sono, dor, febre e posição da cabeça.';
  }
  function oclusao() {
    mand.setAttribute('transform', 'translate(0,0)'); tween(mand, 'transform', 'translate(0,14)', 'translate(0,0)', 800);
    efl.setAttribute('opacity', '0'); eflt.setAttribute('opacity', '0');
    tween(line, 'y1', '114', '100'); tween(line, 'y2', '190', '176');
    note.innerHTML = 'Dimensão vertical de <b>oclusão</b>: dentes (ou planos de cera) em contato. É esta que vai para o articulador.';
  }
  root.querySelector('#dv-repouso').onclick = repouso;
  root.querySelector('#dv-oclusao').onclick = oclusao;
  root.querySelector('#dv-eflbtn').onclick = () => {
    note.innerHTML = 'O <b>espaço funcional livre</b> é a diferença entre repouso e oclusão: 1–10 mm, média de 2–4 mm. Se for suprimido, a prótese fica alta e machuca — dor muscular, reabsorção e dano às ATMs.';
  };
}

/* ============================================================
   6) MÉTODOS DE DV — cartões com explicação
   ============================================================ */
export function metodosDVWidget(root) {
  const m = [
    { n: 'Métrico', d: 'Mede-se a DV de repouso entre duas referências faciais e subtrai-se o espaço funcional livre.', t: '📏' },
    { n: 'Fonético', d: 'Pronunciar "seis" ou contar de 60 a 70: deve restar o menor espaço fonético (≥ 1 mm).', t: '🗣' },
    { n: 'Deglutição', d: 'Cones de cera macia são amassados a cada deglutição, até a DVO compatível.', t: '💧' },
    { n: 'Estético', d: 'A harmonia facial guia o recorte dos planos. Contraindicado quando há perda de tecidos faciais.', t: '🙂' },
    { n: 'Proporções faciais', d: 'Compasso de Willis (1930): mento→subnasal = canto externo do olho→comissura labial.', t: '📐' },
    { n: 'Com registros prévios', d: 'Máscaras faciais, perfil, fotos e modelos dentados obtidos antes das extrações.', t: '📸' },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◇</span><b>Métodos para determinar a DV</b></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px" id="mdv-grid">
      ${m.map((x, i) => `<button class="opt mdvbtn" data-i="${i}" style="padding:10px 11px;font-size:13.2px">
        <span class="k">${i + 1}</span><span>${x.n}</span></button>`).join('')}
    </div>
    <div class="ok" id="mdv-note" style="margin-top:10px"><b>Regra de ouro:</b> combine 2 a 3 métodos. Nenhum é infalível.</div>`;
  const note = root.querySelector('#mdv-note');
  root.querySelectorAll('.mdvbtn').forEach(b => b.onclick = () => {
    const x = m[+b.dataset.i];
    root.querySelectorAll('.mdvbtn').forEach(o => o.classList.remove('good'));
    b.classList.add('good');
    note.innerHTML = `<b>${x.n}:</b> ${x.d}`;
  });
}

/* ============================================================
   7) RELAÇÃO CENTRAL — côndilos em 3 posições
   ============================================================ */
export function rcWidget(root) {
  root.innerHTML = `
    <div class="whead"><span class="ico">◉</span><b>Relação central — onde fica o côndilo?</b></div>
    <svg viewBox="0 0 420 230" width="100%" style="display:block">
      <path d="M70 150 Q120 78 196 96 Q240 106 250 150 L250 186 L70 186 Z" fill="#f1eefc" stroke="#d7d0f0"/>
      <ellipse cx="196" cy="96" rx="46" ry="34" fill="#e3dcfa" stroke="#b9aeee"/>
      <circle id="rc-condyle" cx="196" cy="90" r="17" fill="#e11d48" stroke="#9f1239" stroke-width="2"/>
      <circle cx="196" cy="90" r="7" fill="#fff" opacity=".7"/>
      <line x1="196" y1="90" x2="290" y2="90" stroke="#d9d3f2" stroke-dasharray="3 4"/>
      <text x="300" y="94" font-size="10" fill="#8a86ab" font-family="Inter">fossa</text>
      <text x="150" y="216" font-size="10" fill="#8a86ab" font-family="Inter">fossa glenoide</text>
      <g id="rc-arrow" opacity="0"><path d="M250 66 L286 66" stroke="#0f9b8e" stroke-width="2.2" marker-end="url(#arw)"/></g>
      <defs><marker id="arw" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7 Z" fill="#0f9b8e"/></marker></defs>
      <circle id="rc-target" cx="176" cy="84" r="26" fill="none" stroke="#0f9b8e" stroke-width="2" stroke-dasharray="5 5"/>
      <text x="176" y="52" text-anchor="middle" font-size="10" fill="#0b7a70" font-weight="700" font-family="Inter">RC</text>
    </svg>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
      <button class="btn ghost" id="rc-exc" style="font-size:13px">Excêntrica / errática</button>
      <button class="btn primary" id="rc-ok" style="font-size:13px">Voltar à relação central</button>
    </div>
    <div class="hint" id="rc-note" style="margin-top:8px">Sem dentes, o paciente "inventa" posições. A relação central é a referência <b>óssea</b>, reproduzível e independente dos dentes.</div>`;
  const c = root.querySelector('#rc-condyle'), arrow = root.querySelector('#rc-arrow');
  const note = root.querySelector('#rc-note');
  const jiggle = () => {
    let t = 0;
    const iv = setInterval(() => {
      t += 1;
      c.setAttribute('cx', 196 + Math.sin(t * 2.4) * 14);
      c.setAttribute('cy', 90 + Math.cos(t * 1.7) * 9);
      if (t > 22) { clearInterval(iv); }
    }, 90);
  };
  root.querySelector('#rc-exc').onclick = () => {
    jiggle(); note.innerHTML = 'Em desdentados totais, a mandíbula adota posições <b>excêntricas</b> (desvios). Se você montar os dentes nessa posição, a prótese "morde torto".';
  };
  root.querySelector('#rc-ok').onclick = () => {
    tween(c, 'cx', c.getAttribute('cx'), '176', 700);
    tween(c, 'cy', c.getAttribute('cy'), '84', 700);
    arrow.setAttribute('opacity', '1');
    note.innerHTML = 'A RC é a posição mais <b>anterior e superior</b> do complexo disco-côndilo contra a eminência (ou superior/posterior na fossa). Oclusão resultante = <b>oclusão cêntrica</b>.';
  };
}

/* ============================================================
   8) AJUSTE OCLUSAL — cúspides de suporte (interativo)
   ============================================================ */
export function cuspidesWidget(root) {
  root.innerHTML = `
    <div class="whead"><span class="ico">⌾</span><b>Quem é quem no ajuste oclusal</b></div>
    <div class="grid2" style="gap:9px">
      <div class="card tint" style="padding:13px">
        <h4 class="violet">Cúspides de suporte</h4>
        <p style="margin:0;font-size:13.4px">Vestibulares <b>inferiores</b> + palatinas <b>superiores</b>. Recebem a carga — são preservadas.</p>
      </div>
      <div class="card red" style="padding:13px">
        <h4>Não contenção</h4>
        <p style="margin:0;font-size:13.4px">Vestibulares <b>superiores</b> + linguais <b>inferiores</b>. É nelas que se desgasta.</p>
      </div>
    </div>
    <svg viewBox="0 0 420 200" width="100%" style="margin-top:8px;display:block;max-height:190px">
      <g>
        ${Array.from({ length: 6 }).map((_, i) => `
          <path d="M${48 + i * 60} 44 l22 32 l22 -32 z" fill="#e7e2f5" stroke="#c9c0ea"/>
          <circle class="pin" data-kind="palatina" cx="${48 + i * 60 + 22}" cy="70" r="6.5" fill="#fff" stroke="#8b5cf6" stroke-width="2"/>`).join('')}
        <text x="210" y="30" text-anchor="middle" font-size="9" fill="#8a86ab" font-family="var(--font-body)">superior (palatinas)</text>
      </g>
      <g>
        ${Array.from({ length: 6 }).map((_, i) => `
          <path d="M${48 + i * 60} 158 l22 -32 l22 32 z" fill="#fdeff3" stroke="#efc7d2"/>
          <circle class="pin" data-kind="vestibular" cx="${48 + i * 60 + 22}" cy="132" r="6.5" fill="#fff" stroke="#e11d48" stroke-width="2"/>`).join('')}
        <text x="210" y="190" text-anchor="middle" font-size="9" fill="#8a86ab" font-family="var(--font-body)">inferior (vestibulares)</text>
      </g>
    </svg>
    <div class="hint" id="csp-note" style="margin-top:4px">Clique nos pinos.</div>`;
  const note = root.querySelector('#csp-note');
  root.querySelectorAll('.pin').forEach(p => p.onclick = () => {
    const kind = p.dataset.kind;
    p.setAttribute('fill', kind === 'palatina' ? '#8b5cf6' : '#e11d48');
    note.innerHTML = kind === 'palatina'
      ? '<b>Palatina superior</b> = cúspide de suporte. Forma, com a vestibular inferior, o tripé que recebe a carga.'
      : '<b>Vestibular inferior</b> = cúspide de suporte. Regra: no contato com fossa ou vertente, ajusta-se a fossa/vertente.';
  });
}

/* ============================================================
   9) CURVAS DE COMPENSAÇÃO — SVG animado
   ============================================================ */
export function curvasWidget(root) {
  root.innerHTML = `
    <div class="whead"><span class="ico">◠</span><b>Curvas de compensação</b></div>
    <svg viewBox="0 0 420 176" width="100%" style="display:block;max-height:210px">
      ${Array.from({ length: 9 }).map((_, i) => {
        const x = 42 + i * 38;
        const h = 34 - Math.sin((i / 8) * Math.PI) * 12;
        const y = 120 - Math.sin((i / 8) * Math.PI) * 26;
        return `<g><rect x="${x}" y="${y}" width="24" height="${h}" rx="6" fill="#fff" stroke="#e2d6ef"/>
          <text x="${x + 12}" y="${y + h - 6}" text-anchor="middle" font-size="8" fill="#b9a8cc" font-family="var(--font-body)">${i < 4 ? 'M' : ''}${i === 4 ? 'C' : ''}</text></g>`;
      }).join('')}
      <path id="cv-spee" d="M36 98 Q210 44 384 98" fill="none" stroke="#e11d48" stroke-width="3" stroke-linecap="round" stroke-dasharray="440" stroke-dashoffset="440"/>
      <text x="210" y="172" text-anchor="middle" font-size="10" fill="#a80f38" font-weight="700" font-family="var(--font-body)">Curva de Spee — anteroposterior</text>
      <path d="M60 144 Q210 122 360 144" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-dasharray="4 4" opacity=".8"/>
      <text x="210" y="158" text-anchor="middle" font-size="9" fill="#6d28d9" font-family="var(--font-body)">referência lateral (Wilson)</text>
    </svg>
    <div class="grid2" style="gap:8px;margin-top:6px">
      <div class="card" style="padding:12px"><h4>Spee</h4><p class="mini" style="margin:0">Curvatura <b>anteroposterior</b> do arco.</p></div>
      <div class="card" style="padding:12px"><h4>Wilson</h4><p class="mini" style="margin:0">Curvatura <b>lateral</b> (vestíbulo-lingual).</p></div>
    </div>`;
  const p = root.querySelector('#cv-spee');
  tween(p, 'stroke-dashoffset', '440', '0', 1500, 200);
}

/* ============================================================
   10) REGRAS DE AJUSTE — flip cards
   ============================================================ */
export function regrasWidget(root) {
  const r = [
    ['Cúspide × fossa', 'Ajuste a <b>fossa</b>.'],
    ['Cúspide × vertente', 'Ajuste a <b>vertente</b>.'],
    ['Cúspide × crista marginal', 'Ajuste a <b>crista marginal</b>.'],
    ['Vertente × vertente', 'Ajuste a interferência mais próxima da <b>cúspide de apoio</b> (normalmente a da cúspide de não contenção).'],
    ['Lateralidade — lado de trabalho', 'Regra <b>BULL</b>: vertente da vestibular superior (Bu) e vertente lingual inferior (LL).'],
    ['Lateralidade — lado de equilíbrio', 'Ajuste a <b>palatina superior</b> ou a <b>vestibular inferior</b>. Nunca as duas marcas.'],
    ['Protrusão', 'Vertente distal da vestibular superior ou mesial da lingual inferior. Contato anterior: borda incisal do inferior.'],
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">✎</span><b>Regras do desgaste seletivo</b></div>
    <div class="grid2" id="rg-grid" style="gap:9px">
      ${r.map((x, i) => `
        <div class="acc" data-i="${i}">
          <b><span class="n">${i + 1}</span><span>${x[0]}</span><span class="ar">›</span></b>
          <div class="body"><div>${x[1]}</div></div>
        </div>`).join('')}
    </div>`;
  root.querySelectorAll('#rg-grid .acc').forEach(a => {
    a.querySelector('b').onclick = () => a.classList.toggle('open');
  });
}

/* ============================================================
   11) PALATOGRAMA — sons e desenhos
   ============================================================ */
export function palatogramaWidget(root) {
  const sons = [
    { s: 'S', x: 4, txt: 'Sibilantes (s, z): língua toca a região anterior do palato.' },
    { s: 'T / D / N', x: 2, txt: 'Linguodentais: contato na papila e nos incisivos.' },
    { s: 'CH / J', x: 5, txt: 'Palato-alveolares: faixa ampla no palato anterior/médio.' },
    { s: 'K / G', x: 7, txt: 'Palatolinguais posteriores: contato posterior, junto ao palato mole.' },
  ];
  root.innerHTML = `
    <div class="whead"><span class="ico">◍</span><b>Palatograma — o desenho da língua no palato</b></div>
    <svg viewBox="0 0 420 210" width="100%" style="display:block">
      <path d="M210 24 C 340 24 386 92 380 132 C 374 176 300 194 210 194 C 120 194 46 176 40 132 C 34 92 80 24 210 24 Z" fill="#f8dbe2" stroke="#e8b3c1"/>
      <path d="M210 36 C 330 36 372 98 366 132 C 360 170 296 184 210 184 C 124 184 60 170 54 132 C 48 98 90 36 210 36 Z" fill="#fdeff3" stroke="#efc7d2"/>
      ${Array.from({ length: 10 }).map((_, i) => `<circle cx="${90 + i * 28}" cy="${62 + Math.abs(4.5 - i) * 7}" r="9" fill="#fff" stroke="#e6ddc6"/>`).join('')}
      <g id="pg-splat" opacity="0"></g>
      <text x="210" y="176" text-anchor="middle" font-size="9.5" fill="#b07d8b" font-family="Inter">palato duro</text>
    </svg>
    <div class="chips" id="pg-sons">${sons.map((x, i) => `<button data-i="${i}">som ${x.s}</button>`).join('')}</div>
    <div class="hint" id="pg-note" style="margin-top:8px">Técnica: seca-se o palato, borrifa-se talco, o paciente fala, e o desenho aparece onde a língua tocou.</div>`;
  const splat = root.querySelector('#pg-splat');
  const note = root.querySelector('#pg-note');
  root.querySelectorAll('#pg-sons button').forEach(b => b.onclick = () => {
    const s = sons[+b.dataset.i];
    splat.innerHTML = '';
    const g = el('g', { opacity: '0' }, splat);
    const cx = 90 + s.x * 28, cy = 84;
    el('ellipse', { cx: cx + 8, cy: cy, rx: 42, ry: 26, fill: '#8b5cf6', opacity: '.5' }, g);
    el('ellipse', { cx: cx + 30, cy: cy + 24, rx: 20, ry: 14, fill: '#8b5cf6', opacity: '.35' }, g);
    el('ellipse', { cx: cx - 18, cy: cy + 22, rx: 16, ry: 11, fill: '#8b5cf6', opacity: '.35' }, g);
    splat.setAttribute('opacity', '1');
    tween(g, 'opacity', '0', '1', 500);
    note.innerHTML = `<b>Som ${s.s}:</b> ${s.txt}`;
  });
}

/* ============================================================
   12) GRID de testes (checklist interativo)
   ============================================================ */
export function checklistWidget(root, items, nome) {
  root.innerHTML = `
    <div class="whead"><span class="ico">☑</span><b>${nome.replace(' — ', ' · ')}</b></div>
    <div id="ck-list" style="display:grid;gap:6px"></div>
    <div class="hint" style="margin-top:8px" id="ck-count"></div>`;
  const list = root.querySelector('#ck-list'), count = root.querySelector('#ck-count');
  let n = 0;
  items.forEach((it, i) => {
    const b = document.createElement('button');
    b.className = 'opt';
    b.style.padding = '9px 12px';
    b.innerHTML = `<span class="k">${i + 1}</span><span>${it}</span>`;
    b.onclick = () => {
      if (b.classList.contains('good')) return;
      b.classList.add('good'); n++;
      count.textContent = `${n}/${items.length} concluídos — ${n === items.length ? 'protocolo completo ✓' : 'siga a sequência'}`;
      b.querySelector('.k').textContent = '✓';
    };
    list.appendChild(b);
  });
  count.textContent = `0/${items.length} concluídos`;
}

/* ============================================================
   13) Linha do tempo do tratamento (trilha)
   ============================================================ */
export function trilhaWidget(root) {
  const passos = ['Exame clínico', 'Preparo prévio', 'Moldagem preliminar', 'Moldeira individual', 'Moldagem funcional', 'Bases de prova', 'DV + RC', 'Montagem dos dentes', 'Provas funcionais', 'Processamento', 'Ajuste oclusal', 'Instalação'];
  root.innerHTML = `
    <div class="whead"><span class="ico">↦</span><b>A trilha da prótese total</b></div>
    <div style="position:relative;padding:6px 0 6px 22px">
      <div style="position:absolute;left:7px;top:10px;bottom:10px;width:2px;background:#e6e3f2"></div>
      <div id="tl-steps" style="display:grid;gap:6px"></div>
    </div>`;
  const box = root.querySelector('#tl-steps');
  passos.forEach((p, i) => {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;gap:10px;align-items:center;font-size:13.6px;color:#3d3a5c;opacity:.35;transition:.4s';
    d.innerHTML = `<span style="width:22px;height:22px;border-radius:50%;background:#fff;border:2px solid #d8d1f3;display:grid;place-items:center;font-size:11px;color:#6b5bb5;font-weight:700;flex:none">${i + 1}</span><span>${p}</span>`;
    box.appendChild(d);
    setTimeout(() => { d.style.opacity = '1'; d.querySelector('span').style.borderColor = i === 11 ? '#e11d48' : '#8f87d6'; }, 150 + i * 100);
  });
}

export { el, tween };

/* ============================================================
   14) SELEÇÃO DE COR — método "cor sobre a pele"
   ============================================================ */
export function corWidget(root) {
  if (!root) return;
  const tons = [
    { c: '#f7f1e1', n: 'A1' }, { c: '#f0e3c9', n: 'A2' }, { c: '#e6d3ae', n: 'A3' },
    { c: '#d6bf92', n: 'A4' }, { c: '#efe6d3', n: 'B1' }, { c: '#e3d2b4', n: 'B2' },
  ];
  const pele = '#dcae92';
  root.innerHTML = `
    <div class="whead"><span class="ico">◐</span><b>Método da cor sobre a pele</b></div>
    <svg viewBox="0 0 420 170" width="100%" style="display:block">
      <rect x="10" y="16" width="400" height="142" rx="16" fill="${pele}"/>
      <text x="24" y="38" font-size="9.5" fill="#8d5f4a" font-family="var(--font-body)">pele do paciente</text>
      ${tons.map((t, i) => `
        <g class="cor-chip" data-i="${i}" style="cursor:pointer">
          <rect x="${34 + i * 60}" y="58" width="44" height="58" rx="8" fill="${t.c}" stroke="#00000022" stroke-width="1.5"/>
          <text x="${56 + i * 60}" y="134" text-anchor="middle" font-size="9.5" fill="#fff" font-family="var(--font-body)" font-weight="700">${t.n}</text>
        </g>`).join('')}
      <text id="cor-out" x="210" y="152" text-anchor="middle" font-size="9.5" fill="#fff" font-family="var(--font-body)" opacity=".85">clique em uma escala — a que “desaparece” na pele é a escolhida</text>
    </svg>
    <div class="hint" id="cor-note" style="margin-top:4px">Olhos semicerrados, luz natural indireta (9–15 h), ambiente neutro, escala umedecida.</div>`;
  const note = root.querySelector('#cor-note');
  root.querySelectorAll('.cor-chip').forEach(g => g.onclick = () => {
    const i = +g.dataset.i, t = tons[i];
    root.querySelectorAll('.cor-chip rect').forEach(r => r.setAttribute('stroke', '#00000022'));
    g.querySelector('rect').setAttribute('stroke', '#111');
    // distância de cor simples
    const hex = h => [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16));
    const a = hex(pele), b = hex(t.c);
    const dist = Math.sqrt(a.reduce((s, v, k) => s + (v - b[k]) ** 2, 0));
    note.innerHTML = `<b>${t.n}</b> — contraste ${dist < 40 ? 'baixo → tende a “desaparecer” na pele' : dist < 70 ? 'médio' : 'alto → salta aos olhos'}. Na prática: observe sob vários ângulos e confirme com o paciente.`;
  });
}

export function sorrisoWidget(root) {
  if (!root) return;
  root.innerHTML = `
    <div class="whead"><span class="ico">◡</span><b>Linha do sorriso → altura do central</b></div>
    <svg viewBox="0 0 420 176" width="100%" style="display:block;max-height:210px">
      <path d="M96 56 Q210 34 324 56" fill="none" stroke="#e8b3c1" stroke-width="7" stroke-linecap="round"/>
      <path d="M70 96 Q210 140 350 96" fill="none" stroke="#c98b8b" stroke-width="3" stroke-dasharray="6 5"/>
      <text x="356" y="94" font-size="8.5" fill="#a86b6b" font-family="var(--font-body)">lábio</text>
      ${Array.from({ length: 8 }).map((_, i) => {
        const x = 116 + i * 26;
        const h = 44 - Math.abs(3.5 - i) * 3.4;
        return `<rect id="sr-${i}" x="${x}" y="${112 - h}" width="18" height="${h}" rx="5" fill="#fdfbf4" stroke="#e6ddc6"/>`;
      }).join('')}
      <line id="sr-line" x1="96" y1="70" x2="324" y2="70" stroke="#e11d48" stroke-width="2" stroke-dasharray="6 4"/>
      <text x="210" y="24" text-anchor="middle" font-size="9.5" fill="#a80f38" font-family="var(--font-body)" font-weight="700">linha alta do lábio</text>
      <text id="sr-h" x="210" y="178" text-anchor="middle" font-size="9.5" fill="#6d6a8a" font-family="var(--font-body)"></text>
    </svg>
    <div style="display:flex;gap:8px;margin-top:4px">
      <button class="btn ghost" id="sr-sorrir" style="font-size:12.5px;padding:7px 12px">▸ Sorrir</button>
      <button class="btn ghost" id="sr-medir" style="font-size:12.5px;padding:7px 12px">↕ Medir altura</button>
    </div>`;
  const line = root.querySelector('#sr-line');
  const out = root.querySelector('#sr-h');
  root.querySelector('#sr-sorrir').onclick = () => {
    line.setAttribute('y1', '96'); line.setAttribute('y2', '96');
    tween(line, 'y1', '80', '72'); tween(line, 'y2', '80', '72');
  };
  root.querySelector('#sr-medir').onclick = () => {
    out.textContent = 'altura do central ≈ distância da linha alta até a borda incisal do plano de cera';
    line.setAttribute('y1', '72'); line.setAttribute('y2', '72');
    tween(line, 'y1', '72', '112'); tween(line, 'y2', '72', '112');
  };
}
