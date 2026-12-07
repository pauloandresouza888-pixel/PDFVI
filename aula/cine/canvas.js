/* Renderização em canvas: foto em movimento + tipografia + legenda.
   window.DRAW.render(t) desenha o quadro t e retorna o dataURL JPEG. */
(() => {
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d', { alpha: false });
  const W = 1920, H = 1080;
  const NAMES = { '01': 'consulta', '02': 'mucosa', '03': 'moldagem', '04': 'modelo', '05': 'prova', '06': 'articulador', '07': 'protese', '08': 'sorriso', '09': 'rc' };
  const IMG = {};
  const TOTAL = window.CINE_TOTAL;
  const SHOTS = window.SHOTS;
  const CH = window.CINE_CH;

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  /* carrega as fotos grandes */
  window.DRAW = { ready: false };
  let loaded = 0;
  const keys = Object.keys(NAMES);
  keys.forEach(k => {
    const im = new Image();
    im.onload = () => { loaded++; if (loaded === keys.length) { window.DRAW.ready = true; } };
    im.src = `img/${k}-${NAMES[k]}-big.jpg`;
    IMG[k] = im;
  });

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPhoto(sh, lt, prev) {
    const im = IMG[sh.img] || IMG['01'];
    const p = clamp(lt / sh.d);
    let s = 1.06, dx = 0, dy = 0;
    const e = ease(p);
    switch (sh.move) {
      case 'pushIn': s = lerp(1.02, 1.16, e); dy = lerp(10, -10, e); break;
      case 'pullOut': s = lerp(1.16, 1.02, e); dy = lerp(-10, 10, e); break;
      case 'driftLeft': s = 1.09; dx = lerp(46, -46, p); break;
      case 'driftRight': s = 1.09; dx = lerp(-46, 46, p); break;
      case 'driftUp': s = 1.09; dy = lerp(34, -34, p); break;
    }
    // cobre a tela inteira
    const base = Math.max(W / im.width, H / im.height);
    const dw = im.width * base * s, dh = im.height * base * s;
    const x = (W - dw) / 2 + dx, y = (H - dh) / 2 + dy;
    ctx.filter = 'saturate(1.04) contrast(1.03)';
    ctx.drawImage(im, x, y, dw, dh);
    ctx.filter = 'none';

    /* crossfade suave vindo do plano anterior */
    if (prev && lt < CF) {
      const a = 1 - lt / CF;
      const pim = IMG[prev.img] || im;
      const pp = clamp((lt + prev.t1 - prev.t0) / prev.d);
      let ps = 1.09, pdx = 0, pdy = 0;
      if (prev.move === 'pushIn') ps = lerp(1.02, 1.16, 1);
      else if (prev.move === 'pullOut') ps = 1.02;
      else if (prev.move === 'driftLeft') pdx = -46;
      else if (prev.move === 'driftRight') pdx = 46;
      else if (prev.move === 'driftUp') pdy = -34;
      const pb = Math.max(W / pim.width, H / pim.height);
      const pdw = pim.width * pb * ps, pdh = pim.height * pb * ps;
      ctx.globalAlpha = a;
      ctx.drawImage(pim, (W - pdw) / 2 + pdx, (H - pdh) / 2 + pdy, pdw, pdh);
      ctx.globalAlpha = 1;
    }

    // scrims
    let g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(8,6,20,.93)');
    g.addColorStop(.30, 'rgba(8,6,20,.80)');
    g.addColorStop(.60, 'rgba(8,6,20,.34)');
    g.addColorStop(1, 'rgba(8,6,20,.10)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, H * .58, 0, H);
    g.addColorStop(0, 'rgba(8,6,20,0)');
    g.addColorStop(1, 'rgba(8,6,20,.94)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, 'rgba(8,6,20,.62)'); g.addColorStop(1, 'rgba(8,6,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 300);
  }

  /* quebra de linha por largura */
  function wrap(text, font, maxW) {
    ctx.font = font;
    const words = String(text).split(/\s+/);
    const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawText(sh, lt) {
    const b = sh.beat || {};
    const t = lt; // tempo local do shot
    const capStart = sh.t0;
    const abs = capStart + lt;
    const global = abs / TOTAL;

    /* kicker */
    if (b.kicker) {
      const a = clamp((t - .25) / .7);
      if (a > 0) {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffd7de';
        ctx.font = '600 23px Inter';
        ctx.letterSpacing = '5px';
        let kick = b.kicker.toUpperCase();
        const nCh = CH.indexOf(sh.cap) + 1;
        kick = kick.replace(/CAPÍTULO\s+\d+/i, 'CAPÍTULO ' + nCh);
        ctx.fillText(kick, 104, 122);
        ctx.letterSpacing = '0px';
        ctx.strokeStyle = '#e11d48'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(104, 146); ctx.lineTo(156, 146); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    /* título grande — só no primeiro plano do capítulo */
    if (b.title && sh.firstOfChapter) {
      const a = clamp((t - .45) / .85);
      if (a > 0) {
        const size = b.diagram ? 96 : 112;
        const font = `600 ${size}px Fraunces`;
        const lines = String(b.title).split('\n');
        const maxW = 1120;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40;
        let y = 250 + (1 - a) * 26;
        for (const ln of lines) {
          ctx.font = font;
          ctx.fillText(ln, 104, y);
          y += size * 1.08;
        }
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
    }

    /* subtítulo */
    if (b.sub && !b.diagram) {
      const a = clamp((t - .6) / .8);
      if (a > 0) {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#d9d5ee';
        ctx.font = '400 34px Inter';
        ctx.fillText(b.sub, 104, 470);
        ctx.globalAlpha = 1;
      }
    }

    /* número de impacto */
    if (b.stat) {
      const a = clamp((t - .5) / .7);
      if (a > 0) {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ff8fa3';
        ctx.font = '600 140px Fraunces';
        ctx.fillText(b.stat.n, 104, 760);
        ctx.fillStyle = '#eae7f7';
        const ls = wrap(b.stat.l, '400 34px Inter', 880);
        let y = 820;
        for (const l of ls) { ctx.fillText(l, 104, y); y += 46; }
        ctx.globalAlpha = 1;
      }
    }

    /* marca */
    ctx.globalAlpha = .9 * clamp((t - .2) / .8);
    ctx.font = '500 20px Inter';
    ctx.letterSpacing = '2px';
    const bw = ctx.measureText('PRÓTESE TOTAL · ABENO').width;
    const bx2 = 1816 - bw;
    ctx.fillStyle = 'rgba(255,95,122,1)';
    roundRect(bx2 - 26, 96, 17, 17, 5); ctx.fill();
    ctx.fillStyle = '#cfc8e6';
    ctx.fillText('PRÓTESE TOTAL · ABENO', bx2, 112);
    ctx.letterSpacing = '0px';
    ctx.globalAlpha = 1;

    /* legenda (2 linhas no máximo) */
    const line = sh.lines.find(l => abs >= l.a && abs <= l.b) || sh.lines[sh.lines.length - 1];
    if (line) {
      const fadeCap = clamp((abs - line.a) / .45);
      const fs = 40;
      const maxW = 1400;
      const ls = wrap(line.s, `500 ${fs}px Inter`, maxW).slice(0, 2);
      ctx.font = `500 ${fs}px Inter`;
      let w = 0;
      for (const l of ls) w = Math.max(w, ctx.measureText(l).width);
      const padX = 34, padY = 20, lh = fs * 1.3;
      const boxW = Math.min(maxW + padX * 2, w + padX * 2);
      const boxH = ls.length * lh + padY * 2 - 8;
      const bx = (W - boxW) / 2, by = H - 122 - boxH;
      ctx.globalAlpha = fadeCap;
      const g = ctx.createLinearGradient(0, by, 0, by + boxH);
      g.addColorStop(0, 'rgba(10,8,24,.72)'); g.addColorStop(1, 'rgba(10,8,24,.58)');
      ctx.fillStyle = g;
      roundRect(bx, by, boxW, boxH, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      let y = by + padY + fs * .92;
      for (const l of ls) { ctx.fillText(l, W / 2, y); y += lh; }
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    /* chrome + progresso */
    const cg = ctx.createLinearGradient(0, H - 118, 0, H);
    cg.addColorStop(0, 'rgba(6,5,14,0)'); cg.addColorStop(.45, 'rgba(6,5,14,.78)'); cg.addColorStop(1, 'rgba(6,5,14,.98)');
    ctx.fillStyle = cg; ctx.fillRect(0, H - 118, W, 118);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, H - 4, W, 4);
    const pg = ctx.createLinearGradient(0, 0, W, 0);
    pg.addColorStop(0, '#ff5b7a'); pg.addColorStop(1, '#e11d48');
    ctx.fillStyle = pg; ctx.fillRect(0, H - 4, W * Math.min(1, global), 4);

    ctx.fillStyle = '#cdc8e4'; ctx.font = '400 23px Inter';
    const chapNum = CH.indexOf(sh.cap) + 1;
    ctx.fillText(`Prótese Total — Abeno p. 11–60 · `, 56, H - 32);
    const w1 = ctx.measureText(`Prótese Total — Abeno p. 11–60 · `).width;
    ctx.fillStyle = '#fff'; ctx.font = '600 23px Inter';
    ctx.fillText(`Capítulo ${chapNum} de 13`, 56 + w1, H - 32);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cdc8e4'; ctx.font = '400 23px Inter';
    ctx.fillText(`${mmss(abs)} / ${mmss(TOTAL)}`, W - 56, H - 32);
    ctx.textAlign = 'left';
  }

  const CF = 0.85;
  function draw(t) {
    const i = SHOTS.findIndex(s => t >= s.t0 && t < s.t1);
    const sh = i >= 0 ? SHOTS[i] : SHOTS[SHOTS.length - 1];
    const lt = t - sh.t0;
    drawPhoto(sh, lt, i > 0 ? SHOTS[i - 1] : null);
    drawText(sh, lt);
    return sh;
  }

  window.DRAW.render = (t) => { draw(t); return cv.toDataURL('image/jpeg', 0.94).split(',')[1]; };
  window.DRAW.total = TOTAL;
  window.DRAW.shots = SHOTS.length;
  window.DRAW.one = (t) => { draw(t); };
})();
